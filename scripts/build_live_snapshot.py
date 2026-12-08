"""Collect public repositories from GitHub Search and publish a durable snapshot."""
from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import hashlib
import json
import os
import re
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import snapshot_planner

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.github.com"
SCHEMA = "discovery_radar.live_snapshot.v3"
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")
EXPECTED_LANES = {"A_new", "B_active", "C_mature", "D_niche"}
HEADERS = ("date", "x-github-request-id", "x-ratelimit-resource", "x-ratelimit-limit",
           "x-ratelimit-remaining", "x-ratelimit-used", "x-ratelimit-reset", "retry-after")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_search(slot, token):
    params = urllib.parse.urlencode({"q": slot["q"], "sort": slot["sort"],
                                     "per_page": 100, "page": slot["page"]})
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "Discovery-Radar",
               "X-GitHub-Api-Version": "2022-11-28"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(f"{API}/search/repositories?{params}", headers=headers)
    try:
        response = urllib.request.build_opener(NoRedirect()).open(request, timeout=25)
    except urllib.error.HTTPError as exc:
        with exc:
            return exc.code, {}, {key: exc.headers[key] for key in HEADERS if key in exc.headers}
    except (OSError, ValueError):
        return 0, {}, {}
    with response:
        observed = {key: response.headers[key] for key in HEADERS if key in response.headers}
        try:
            return response.status, json.load(response), observed
        except (OSError, ValueError):
            return 0, {}, observed


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def write_changed(path, value):
    encoded = (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if path.exists() and path.read_bytes() == encoded:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as target:
        temp_path = Path(target.name)
        try:
            target.write(encoded)
            target.close()
            os.replace(temp_path, path)
        finally:
            temp_path.unlink(missing_ok=True)


def rate_delay(headers, now, status):
    if status not in (403, 429) and headers.get("x-ratelimit-remaining") != "0":
        return 0
    retry = headers.get("retry-after", "")
    try:
        retry_at = now + max(0, int(retry))
    except ValueError:
        try:
            retry_at = email.utils.parsedate_to_datetime(retry).timestamp()
        except (ValueError, TypeError, OverflowError):
            retry_at = 0
    reset = headers.get("x-ratelimit-reset", "")
    reset_at = int(reset) if headers.get("x-ratelimit-remaining") == "0" and reset.isdecimal() else 0
    return int(max(retry_at, reset_at, now + 60 if status in (403, 429) else now + 1))


def category_for(text):
    for category, pattern in (("skills", r"skills?|mcp|agents?"),
                              ("data", r"datasets?|model weights|llm|machine.learning|models?"),
                              ("dev", r"library|framework|sdk|developer.tools|api"),
                              ("software", r"app|application|desktop|editor|game|gui|software|gis")):
        if re.search(r"\b(?:" + pattern + r")\b", text, re.I):
            return category
    return "dev"


def normalize(meta, stamp, previous):
    if not isinstance(meta, dict):
        return None
    repo = meta.get("full_name")
    if not isinstance(repo, str) or not REPO.fullmatch(repo) or meta.get("html_url") != f"https://github.com/{repo}":
        return None
    if meta.get("private") or type(meta.get("id")) is not int:
        return None
    if any(type(meta.get(key)) is not int or meta[key] < 0 for key in ("stargazers_count", "forks_count")):
        return None
    description = str(meta.get("description") or "")[:2000]
    topics = [topic for topic in (meta.get("topics") or []) if isinstance(topic, str)][:30]
    text = " ".join([repo, description, *topics])
    observations = (previous or {}).get("history", [])
    history = [row for row in observations if row[0][:10] != stamp[:10]][-9:]
    history.append([stamp, meta["stargazers_count"]])
    return {
        "id": repo, "repo": repo, "full_name": repo, "name": repo.split("/")[1], "github_id": meta["id"],
        "html_url": meta["html_url"], "source": f"https://github.com/{repo}#readme", "api_source": API,
        "api_url": f"{API}/repos/{repo}", "origin": "live_metadata", "description": description,
        "raw_intro": description, "features": [], "raw_features": [], "topics": topics,
        "category": category_for(text), "is_skill": False,
        "zh": bool(re.search(r"[\u3400-\u9fff]", description)),
        "funny": bool(re.search(r"\b(game|creative|funny|joke|sandbox|generative.art|visualization|simulation)\b", text, re.I)),
        "archived": bool(meta.get("archived")), "disabled": bool(meta.get("disabled")),
        "stargazers_count": meta["stargazers_count"], "forks_count": meta["forks_count"],
        "default_branch": meta.get("default_branch") or "HEAD", "created_at": meta.get("created_at"),
        "updated_at": meta.get("updated_at"), "pushed_at": meta.get("pushed_at"),
        "observed_at": stamp, "metrics_observed_at": stamp, "forks_observed_at": stamp,
        "first_seen_at": (previous or {}).get("first_seen_at") or stamp, "history": history,
    }


def run_snapshot_round(snapshot_path, state_path, *, token="", budget=8,
                       collector="github_actions", request=request_search, now=None, blocked=()):
    real_clock = now is None
    now = now or dt.datetime.now(dt.timezone.utc)
    stamp = now.isoformat(timespec="seconds")
    snapshot = read_json(snapshot_path)
    state = read_json(state_path)
    report = {"collected_at": stamp, "collector": collector, "source": API, "requests": [],
              "status": "unchanged", "count": snapshot.get("count", 0), "new_count": 0}
    prior = snapshot.get("items", []) if (snapshot.get("schema_version") == SCHEMA and
             snapshot.get("api_source") == API and snapshot.get("collector") == collector) else []
    items = {row["github_id"]: row for row in prior}
    block = {str(repo).casefold() for repo in blocked}
    permitted_prior = {key: value for key, value in items.items() if value["repo"].casefold() not in block}
    removed = len(items) - len(permitted_prior)
    items = permitted_prior
    old_ids = set(items)
    slots = []
    cooling = int(state.get("hold_until", 0)) > now.timestamp()
    if cooling:
        report.update(status="cooldown", hold_until=state["hold_until"])
    elif budget > 0:
        slots, _ = snapshot_planner.select_batch_slots(json.loads(json.dumps(state)), min(budget, 8), now.date())
    pages = state.setdefault("pages", {})
    cursors = state.setdefault("lane_cursors", {})
    successful_lanes = set()
    failed_lanes = set()
    observed_count = 0
    last_success = snapshot.get("last_success_at", "")
    for slot in slots:
        code, data, headers = request(slot, token)
        observed = dt.datetime.now(dt.timezone.utc) if real_clock else now
        observed_stamp = observed.isoformat(timespec="seconds")
        checked_at = observed.timestamp()
        if headers.get("date"):
            try:
                checked_at = max(checked_at, email.utils.parsedate_to_datetime(headers["date"]).timestamp())
            except (ValueError, TypeError, OverflowError):
                pass
        wait_until = rate_delay(headers, checked_at, code)
        row = {**slot, "http_status": code, "headers": headers}
        report["requests"].append(row)
        if code == 200 and isinstance(data, dict) and isinstance(data.get("items"), list):
            collected = {}
            for meta in data["items"]:
                repo_id = meta.get("id") if isinstance(meta, dict) else None
                previous = items.get(repo_id) if type(repo_id) is int else None
                repo = normalize(meta, observed_stamp, previous)
                if repo and repo["repo"].casefold() not in block:
                    collected[repo["github_id"]] = repo
            items.update(collected)
            observed_count += len(collected)
            row["returned"] = len(data["items"])
            row["valid"] = len(collected)
            row["incomplete"] = bool(data.get("incomplete_results"))
            if not row["incomplete"] and slot["lane"] not in failed_lanes:
                snapshot_planner.advance_page_cursor(state, slot["page_key"], slot["page"],
                                                     len(data["items"]), data.get("total_count") or 0)
                successful_lanes.add(slot["lane"])
                # Slots are processed in execution order. Assign rather than
                # taking max(): lane positions wrap, so max(7, 1) would
                # incorrectly repeat position 0 after a successful wrap.
                cursors[slot["lane"]] = int(slot["lane_position"]) + 1
            elif row["incomplete"]:
                failed_lanes.add(slot["lane"])
        else:
            failed_lanes.add(slot["lane"])
        if wait_until:
            state["hold_until"] = wait_until
            report["hold_until"] = wait_until
            break

    # Every planned slot must be attempted, and all four lanes must have a
    # successful response. A 200 response that exhausts the rate limit can still
    # stop the batch, so unattempted slots are incomplete too.
    attempted_count = len(report["requests"])
    for slot in slots[attempted_count:]:
        failed_lanes.add(slot["lane"])
    if slots:
        failed_lanes.update(EXPECTED_LANES - successful_lanes)

    full_round = (bool(slots) and len(report["requests"]) == len(slots)
                  and not failed_lanes and successful_lanes == EXPECTED_LANES)
    if full_round:
        last_success = stamp
        state["last_full_success_at"] = stamp
    elif successful_lanes:
        state["last_partial_success_at"] = stamp

    if successful_lanes:
        state["round_index"] = int(state.get("round_index", 0)) + len(report["requests"])
        # Keep bounded insertion-order checkpoints. Date-scoped queries retain separate cursors.
        for slot in slots:
            key = slot["page_key"]
            if key in pages:
                pages[key] = pages.pop(key)
        state["pages"] = dict(list(pages.items())[-500:])
    if slots and "hold_until" not in report:
        state.pop("hold_until", None)

    if observed_count or removed or full_round:
        unique_by_name = {}
        for row in sorted(items.values(), key=lambda row: (row["observed_at"], row["first_seen_at"]), reverse=True):
            unique_by_name.setdefault(row["repo"].casefold(), row)
        retained = sorted(unique_by_name.values(), key=lambda row: (row["first_seen_at"], row["repo"]), reverse=True)[:2500]
        revision = hashlib.sha256(json.dumps(
            {"items": retained, "last_success_at": last_success},
            ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:20]
        updated = {"schema_version": SCHEMA, "collector": collector, "api_source": API,
                   "revision": revision, "last_success_at": last_success,
                   "count": len(retained), "items": retained}
        if removed and not retained:
            updated["emptied_by_takedowns"] = True
        write_changed(snapshot_path, updated)
        report.update(status=("partial" if failed_lanes else
                               "updated" if observed_count else
                               "moderated" if removed else
                               "refreshed" if full_round else "unchanged"),
                      count=len(retained), revision=revision,
                      new_count=len(set(items) - old_ids), observed_count=observed_count)
        snapshot = updated
    elif slots and successful_lanes and failed_lanes:
        report["status"] = "partial"
    elif slots and not successful_lanes:
        report["status"] = "limited" if "hold_until" in report else "failed"
    if slots and (state or state_path.exists()):
        write_changed(state_path, state)
    report["successful_lanes"] = sorted(successful_lanes)
    report["failed_lanes"] = sorted(failed_lanes)
    report["planned_requests"] = len(slots)
    report["completed_requests"] = len(report["requests"])
    report["removed_by_takedowns"] = removed
    report["snapshot_ready"] = bool(snapshot.get("last_success_at") and
                                    (snapshot.get("count") or snapshot.get("emptied_by_takedowns") is True))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify-live", type=Path, help="Run an anonymous real-API check in a scratch directory")
    parser.add_argument("--budget", type=int, default=8)
    args = parser.parse_args()
    budget = args.budget
    if args.verify_live:
        directory = args.verify_live
        collector, token, blocked = "local_live_verification", "", []
    else:
        directory = ROOT / "data"
        token = os.environ.get("GITHUB_TOKEN", "")
        repository = os.environ.get("GITHUB_REPOSITORY", "")
        event = os.environ.get("GITHUB_EVENT_NAME")
        if (os.environ.get("GITHUB_ACTIONS") != "true" or not token or not REPO.fullmatch(repository)
                or event not in ("schedule", "workflow_dispatch", "push")):
            parser.error("Production collection requires the GitHub Actions refresh workflow.")
        collector = "github_actions"
        if event == "push":
            budget = 0
        blocked = read_json(directory / "takedown_blocklist.json").get("blocked_repos", [])
    report = run_snapshot_round(directory / "live_feed_snapshot.json", directory / "snapshot_state.json",
                                budget=budget, collector=collector, token=token, blocked=blocked)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if args.verify_live:
        write_changed(directory / "requests.json", report)
    return 1 if report["status"] == "failed" and (args.verify_live or not report["snapshot_ready"]) else 0


if __name__ == "__main__":
    raise SystemExit(main())
