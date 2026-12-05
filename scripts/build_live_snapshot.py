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
SCHEMA = "discovery_radar.live_snapshot.v4"
LEGACY_SCHEMAS = {"discovery_radar.live_snapshot.v3"}
LANES = ("A_new", "B_active", "C_mature", "D_niche")
REPO = re.compile(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")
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
    round_started_at = now.isoformat(timespec="seconds")
    snapshot = read_json(snapshot_path)
    state = read_json(state_path)
    old_publication = snapshot.get("publication") if isinstance(snapshot.get("publication"), dict) else {}
    last_any_success_at = (old_publication.get("last_any_success_at")
                           or snapshot.get("last_success_at") or "")
    # A v3 last_success_at may represent only one successful lane. Never promote
    # it to a full-round timestamp during migration.
    last_full_success_at = (state.get("last_full_success_at")
                            or old_publication.get("last_full_success_at") or None)
    prior_schema = snapshot.get("schema_version")
    prior = snapshot.get("items", []) if (prior_schema in ({SCHEMA} | LEGACY_SCHEMAS)
             and snapshot.get("api_source") == API and snapshot.get("collector") == collector) else []
    items = {row["github_id"]: row for row in prior if isinstance(row, dict)
             and type(row.get("github_id")) is int and isinstance(row.get("repo"), str)}
    block = {str(repo).casefold() for repo in blocked}
    permitted_prior = {key: value for key, value in items.items()
                       if value["repo"].casefold() not in block}
    removed = len(items) - len(permitted_prior)
    items = permitted_prior
    old_ids = set(items)

    lane_health = state.get("lane_health")
    if not isinstance(lane_health, dict):
        lane_health = snapshot.get("lane_health") if isinstance(snapshot.get("lane_health"), dict) else {}
    lane_health = json.loads(json.dumps(lane_health))
    for lane in LANES:
        current = lane_health.get(lane)
        if not isinstance(current, dict):
            current = {}
        failures = current.get("consecutive_failures", 0)
        lane_health[lane] = {
            "status": current.get("status") if current.get("status") in
                      {"healthy", "degraded", "failed", "unknown", "cooldown"} else "unknown",
            "last_success_at": current.get("last_success_at"),
            "last_attempt_at": current.get("last_attempt_at"),
            "last_failure_at": current.get("last_failure_at"),
            "consecutive_failures": failures if type(failures) is int and failures >= 0 else 0,
            "last_error_code": current.get("last_error_code")
                               if current.get("last_error_code") in
                               {"rate_limit", "http_4xx", "http_5xx", "network_error",
                                "incomplete_results", "invalid_response"} else None,
        }

    report = {
        "collected_at": round_started_at, "collector": collector, "source": API,
        "requests": [], "status": "unchanged", "count": snapshot.get("count", len(items)),
        "new_count": 0, "any_success": False,
    }
    pages = state.setdefault("pages", {})
    cursors = state.setdefault("lane_cursors", {})
    cooling = int(state.get("hold_until", 0)) > now.timestamp()
    slots = []
    if not cooling and budget > 0:
        # Keep the planner's selected cursor state for this round.
        slots, state = snapshot_planner.select_batch_slots(state, min(budget, 8), now.date())
        pages = state.setdefault("pages", {})
        cursors = state.setdefault("lane_cursors", {})
    if cooling:
        report["hold_until"] = state["hold_until"]

    planned_by_lane = {lane: 0 for lane in LANES}
    attempted_by_lane = {lane: 0 for lane in LANES}
    success_by_lane = {lane: 0 for lane in LANES}
    failure_by_lane = {lane: 0 for lane in LANES}
    unattempted_by_lane = {lane: 0 for lane in LANES}
    last_attempt_by_lane = {}
    last_success_by_lane = {}
    last_failure_by_lane = {}
    error_by_lane = {}
    failed_positions = {}
    for slot in slots:
        planned_by_lane[slot["lane"]] += 1

    observed_count = 0
    any_success = False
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
        lane = slot["lane"]
        attempted_by_lane[lane] += 1
        last_attempt_by_lane[lane] = observed_stamp
        row = {**slot, "http_status": code, "headers": headers}
        report["requests"].append(row)

        valid_response = code == 200 and isinstance(data, dict) and isinstance(data.get("items"), list)
        incomplete = bool(data.get("incomplete_results")) if valid_response else False
        success = valid_response and not incomplete
        if success:
            collected = {}
            for meta in data["items"]:
                repo_id = meta.get("id") if isinstance(meta, dict) else None
                previous = items.get(repo_id) if type(repo_id) is int else None
                repo = normalize(meta, observed_stamp, previous)
                if repo and repo["repo"].casefold() not in block:
                    collected[repo["github_id"]] = repo
            items.update(collected)
            observed_count += len(collected)
            success_by_lane[lane] += 1
            last_success_by_lane[lane] = observed_stamp
            last_any_success_at = observed_stamp
            row["returned"] = len(data["items"])
            row["valid"] = len(collected)
            row["incomplete"] = False
            snapshot_planner.advance_page_cursor(state, slot["page_key"], slot["page"],
                                                 len(data["items"]), data.get("total_count") or 0)
        else:
            failure_by_lane[lane] += 1
            # Keep the first failed slot in this batch's execution order.
            # Numeric min is wrong when a lane cursor wraps (e.g. 6 -> 0).
            failed_positions.setdefault(lane, int(slot["lane_position"]))
            if incomplete:
                error_code = "incomplete_results"
            elif code == 0:
                error_code = "network_error"
            elif code in (403, 429):
                error_code = "rate_limit"
            elif 500 <= code <= 599:
                error_code = "http_5xx"
            elif 400 <= code <= 499:
                error_code = "http_4xx"
            else:
                error_code = "invalid_response"
            error_by_lane[lane] = error_code
            last_failure_by_lane[lane] = observed_stamp
            row["returned"] = len(data.get("items", [])) if valid_response else 0
            row["valid"] = 0
            row["incomplete"] = incomplete
            row["error_code"] = error_code

        if wait_until:
            state["hold_until"] = wait_until
            report["hold_until"] = wait_until
            break

    completed_requests = len(report["requests"])
    for slot in slots[completed_requests:]:
        lane = slot["lane"]
        unattempted_by_lane[lane] += 1
        # If no earlier request failed for this lane, retry the first
        # unattempted slot in execution order.
        failed_positions.setdefault(lane, int(slot["lane_position"]))

    # The planner advances optimistically. Roll back the first failed or
    # unattempted query in each lane so it is retried on the next round.
    for lane, position in failed_positions.items():
        cursors[lane] = position

    successful_lanes = sorted(
        lane for lane in LANES
        if planned_by_lane[lane] > 0 and success_by_lane[lane] == planned_by_lane[lane]
    )
    failed_lanes = sorted(lane for lane in LANES if failure_by_lane[lane] > 0)
    degraded_lanes = sorted(
        lane for lane in LANES
        if success_by_lane[lane] > 0 and success_by_lane[lane] < planned_by_lane[lane]
    )
    unattempted_lanes = sorted(lane for lane in LANES if unattempted_by_lane[lane] > 0)
    all_lanes_succeeded = (
        all(planned_by_lane[lane] > 0 for lane in LANES)
        and all(success_by_lane[lane] == planned_by_lane[lane] for lane in LANES)
        and not failed_lanes and not unattempted_lanes
    )
    any_success = sum(success_by_lane.values()) > 0
    report["any_success"] = any_success

    for lane in LANES:
        health = lane_health[lane]
        if attempted_by_lane[lane] == 0:
            continue
        health["last_attempt_at"] = last_attempt_by_lane[lane]
        if success_by_lane[lane] > 0:
            health["last_success_at"] = last_success_by_lane[lane]
        if failure_by_lane[lane] > 0:
            health["last_failure_at"] = last_failure_by_lane[lane]
            health["consecutive_failures"] += 1
            health["last_error_code"] = error_by_lane[lane]
            if error_by_lane[lane] == "rate_limit" and "hold_until" in report:
                health["status"] = "cooldown"
            else:
                health["status"] = "degraded" if success_by_lane[lane] else "failed"
        elif success_by_lane[lane] == planned_by_lane[lane] and planned_by_lane[lane] > 0:
            health["consecutive_failures"] = 0
            health["last_error_code"] = None
            health["status"] = "healthy"
        elif success_by_lane[lane] > 0:
            health["status"] = "cooldown" if "hold_until" in report else "degraded"

    round_finished_at = (dt.datetime.now(dt.timezone.utc) if real_clock else now).isoformat(timespec="seconds")
    if all_lanes_succeeded:
        # The latest successful request is the end of the complete round and
        # cannot be later than the snapshot-generation timestamp.
        last_full_success_at = last_any_success_at
    state["last_any_success_at"] = last_any_success_at or None
    state["last_full_success_at"] = last_full_success_at
    state["lane_health"] = lane_health

    if slots and "hold_until" not in report:
        state.pop("hold_until", None)

    if any_success:
        round_status = "complete" if all_lanes_succeeded else "partial"
        if all_lanes_succeeded:
            status = "updated" if observed_count else ("moderated" if removed else "refreshed")
        else:
            status = "partial"
    elif "hold_until" in report or cooling:
        round_status = "limited" if completed_requests else "cooldown"
        status = round_status
    elif failed_lanes:
        round_status = "failed"
        status = "failed"
    elif removed:
        round_status = "moderated"
        status = "moderated"
    else:
        round_status = "unchanged"
        status = "unchanged"

    if removed and not any_success and status in {"failed", "limited", "cooldown"}:
        # Takedown moderation may be published even when collection is unavailable.
        status = "moderated"

    snapshot_written = bool(slots or cooling or removed)
    if snapshot_written:
        unique_by_name = {}
        for row in sorted(items.values(),
                          key=lambda row: (row.get("observed_at", ""), row.get("first_seen_at", "")),
                          reverse=True):
            unique_by_name.setdefault(row["repo"].casefold(), row)
        retained = sorted(unique_by_name.values(),
                          key=lambda row: (row.get("first_seen_at", ""), row["repo"]),
                          reverse=True)[:2500]
        publication = {
            "status": round_status,
            "snapshot_generated_at": round_finished_at,
            "round_started_at": round_started_at,
            "round_finished_at": round_finished_at,
            "last_any_success_at": last_any_success_at or None,
            "last_full_success_at": last_full_success_at,
            "successful_lanes": successful_lanes,
            "failed_lanes": failed_lanes,
            "degraded_lanes": degraded_lanes,
            "unattempted_lanes": unattempted_lanes,
            "all_lanes_succeeded": all_lanes_succeeded,
            "planned_requests": len(slots),
            "completed_requests": completed_requests,
            "removed_by_takedowns": removed,
        }
        revision_payload = {"items": retained, "publication": publication, "lane_health": lane_health}
        revision = hashlib.sha256(json.dumps(
            revision_payload, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:20]
        updated = {
            "schema_version": SCHEMA, "collector": collector, "api_source": API,
            "revision": revision, "last_success_at": last_any_success_at or "",
            "count": len(retained), "items": retained,
            "publication": publication, "lane_health": lane_health,
        }
        if removed and not retained:
            updated["emptied_by_takedowns"] = True
        write_changed(snapshot_path, updated)
        snapshot = updated
        report.update(count=len(retained), revision=revision,
                      new_count=len(set(items) - old_ids), observed_count=observed_count)
    else:
        report.update(count=len(items), new_count=0, observed_count=0)

    if slots or cooling or removed or state_path.exists():
        write_changed(state_path, state)

    report.update(
        status=status,
        successful_lanes=successful_lanes,
        failed_lanes=failed_lanes,
        degraded_lanes=degraded_lanes,
        unattempted_lanes=unattempted_lanes,
        all_lanes_succeeded=all_lanes_succeeded,
        planned_requests=len(slots),
        completed_requests=completed_requests,
        removed_by_takedowns=removed,
        snapshot_written=snapshot_written,
        last_any_success_at=last_any_success_at or None,
        last_full_success_at=last_full_success_at,
        snapshot_ready=bool(snapshot.get("count") or snapshot.get("emptied_by_takedowns") is True),
    )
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
    # Collection outcomes are surfaced by the workflow health job. Return zero
    # after a valid report/state write so failed lane health is persisted too.
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
