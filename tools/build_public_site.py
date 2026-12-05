"""Build the static GitHub Pages site from explicitly allowed runtime assets."""
from __future__ import annotations

import argparse
from datetime import datetime
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.github.com"
SITE_FILES = (
    "index.html", "styles.css", "app.js", "gemini-taxonomy.js", "search-index.js",
    "discovery.js", "search-coordinator.js", "usage-modes.js", "toolbox-share.js",
    "public-discovery-config.js", "public-api.js", "persistent-translator.js",
    "dynamic-media-resolver.js", "assets/favicon.svg", "data/live_feed_snapshot.json",
    "data/takedown_blocklist.json",
)


def validate_snapshot(snapshot, require_cloud_data):
    schema = snapshot.get("schema_version")
    if (schema not in {"discovery_radar.live_snapshot.v3", "discovery_radar.live_snapshot.v4"}
            or snapshot.get("collector") != "github_actions" or snapshot.get("api_source") != API):
        raise ValueError("Unexpected production snapshot provenance")
    items = snapshot.get("items")
    if not isinstance(items, list) or snapshot.get("count") != len(items):
        raise ValueError("Invalid snapshot count")
    moderated_empty = snapshot.get("emptied_by_takedowns") is True and not items
    if require_cloud_data and not items and not moderated_empty:
        raise ValueError("Pages deployment requires a successful GitHub Actions collection")

    def parse_timestamp(value, label, required=False):
        if value in (None, ""):
            if required:
                raise ValueError(f"Snapshot {label} is missing")
            return None
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                raise ValueError("missing timezone")
            return parsed
        except (AttributeError, TypeError, ValueError) as exc:
            raise ValueError(f"Snapshot {label} is invalid") from exc

    if schema == "discovery_radar.live_snapshot.v3":
        if items or moderated_empty:
            if not re.fullmatch("[0-9a-f]{20}", snapshot.get("revision", "")):
                raise ValueError("Snapshot revision is missing")
            parse_timestamp(snapshot.get("last_success_at"), "last-success time", required=True)
    else:
        publication = snapshot.get("publication")
        if not isinstance(publication, dict):
            raise ValueError("Snapshot v4 publication metadata is missing")
        allowed_statuses = {"complete", "partial", "failed", "limited", "cooldown", "moderated", "unchanged"}
        if publication.get("status") not in allowed_statuses:
            raise ValueError("Snapshot v4 publication status is invalid")
        if not re.fullmatch("[0-9a-f]{20}", snapshot.get("revision", "")):
            raise ValueError("Snapshot revision is missing")
        last_any = publication.get("last_any_success_at") or snapshot.get("last_success_at")
        any_dt = parse_timestamp(last_any, "last-any-success time", required=bool(items))
        full_dt = parse_timestamp(publication.get("last_full_success_at"), "last-full-success time")
        parse_timestamp(publication.get("snapshot_generated_at"), "generation time", required=True)
        if full_dt and any_dt and full_dt > any_dt:
            raise ValueError("Snapshot full-success time is later than last-any-success time")
        if snapshot.get("last_success_at", "") != (last_any or ""):
            raise ValueError("Snapshot legacy last_success_at alias does not match last_any_success_at")

        lanes = {"A_new", "B_active", "C_mature", "D_niche"}
        for key in ("successful_lanes", "failed_lanes", "degraded_lanes", "unattempted_lanes"):
            values = publication.get(key)
            if not isinstance(values, list) or any(value not in lanes for value in values) or len(values) != len(set(values)):
                raise ValueError(f"Snapshot v4 {key} is invalid")
        all_succeeded = publication.get("all_lanes_succeeded") is True
        if all_succeeded and (
            set(publication["successful_lanes"]) != lanes
            or publication["failed_lanes"] or publication["degraded_lanes"]
            or publication["unattempted_lanes"] or publication.get("status") != "complete"
        ):
            raise ValueError("Snapshot v4 complete-round state is inconsistent")
        if publication.get("status") == "complete" and not all_succeeded:
            raise ValueError("Snapshot v4 complete status lacks four-lane success")
        if publication.get("status") == "partial" and not (
            publication["successful_lanes"] or publication["degraded_lanes"]
        ):
            raise ValueError("Snapshot v4 partial status has no successful collection")
        health = snapshot.get("lane_health")
        if not isinstance(health, dict) or set(health) != lanes:
            raise ValueError("Snapshot v4 lane health is incomplete")
        health_statuses = {"healthy", "degraded", "failed", "unknown", "cooldown"}
        for lane, record in health.items():
            if (not isinstance(record, dict) or record.get("status") not in health_statuses
                    or type(record.get("consecutive_failures")) is not int
                    or record["consecutive_failures"] < 0):
                raise ValueError(f"Snapshot v4 lane health is invalid: {lane}")
            parse_timestamp(record.get("last_success_at"), f"{lane} last-success time")
            parse_timestamp(record.get("last_attempt_at"), f"{lane} last-attempt time")
            parse_timestamp(record.get("last_failure_at"), f"{lane} last-failure time")

    names = set()
    for row in items:
        name = row.get("repo", "")
        if (not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", name)
                or row.get("html_url") != f"https://github.com/{name}"
                or row.get("api_url") != f"{API}/repos/{name}" or row.get("api_source") != API
                or name.casefold() in names):
            raise ValueError(f"Invalid or duplicated GitHub repository: {name}")
        names.add(name.casefold())
    return len(items)


def build(output, require_cloud_data=False):
    version = (ROOT / "VERSION.txt").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("VERSION.txt must contain a semantic version")
    source = ROOT / "data/live_feed_snapshot.json"
    count = validate_snapshot(json.loads(source.read_text(encoding="utf-8")), require_cloud_data)
    missing = [rel for rel in SITE_FILES if not (ROOT / rel).is_file()]
    if missing:
        raise FileNotFoundError("Public site files missing: " + ", ".join(missing))
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    placeholder = '<meta name="app-version" content="__APP_VERSION__">'
    if placeholder not in html:
        raise ValueError("index.html must use the VERSION.txt placeholder")
    refs = re.findall(r'(?:src|href)="([^"]+)"', html)
    unresolved = [ref for ref in refs if not ref.startswith(("#", "https://", "mailto:"))
                  and ref.split("?", 1)[0] not in SITE_FILES]
    if unresolved:
        raise FileNotFoundError("Broken site references: " + ", ".join(unresolved))

    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    if any(output.iterdir()):
        raise FileExistsError(f"Build output must be empty: {output}")
    for rel in SITE_FILES:
        target = output / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, target)
    (output / "index.html").write_text(
        html.replace(placeholder, f'<meta name="app-version" content="{version}">'), encoding="utf-8")
    return {"version": version, "files": len(SITE_FILES), "snapshot_items": count, "output": str(output)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "_site")
    parser.add_argument("--require-cloud-data", action="store_true")
    args = parser.parse_args()
    print(build(args.output, args.require_cloud_data))
