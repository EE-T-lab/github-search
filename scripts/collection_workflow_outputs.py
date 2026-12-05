"""Translate collector reports into safe GitHub Actions outputs."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

VALID_STATUSES = {
    "updated", "moderated", "unchanged", "limited", "cooldown",
    "partial", "failed", "invalid_or_unwritten", "collector_error",
}
LANE_NAME = re.compile(r"^[A-Za-z0-9_-]{1,48}$")


def derive_outputs(report, event_name, collector_exit):
    """Return publish/status/failed_lanes from an untrusted report payload."""
    if not isinstance(report, dict):
        report = {}

    status = report.get("status")
    if not isinstance(status, str) or status not in VALID_STATUSES:
        status = "invalid_or_unwritten"

    raw_failed = report.get("failed_lanes", [])
    if not isinstance(raw_failed, list):
        raw_failed = []
    failed_lanes = sorted({
        lane for lane in raw_failed
        if isinstance(lane, str) and LANE_NAME.fullmatch(lane)
    })

    if collector_exit != 0 and status not in {"failed", "invalid_or_unwritten"}:
        status = "collector_error"

    # Any failed lane makes this a partial round. Keep the previous published
    # snapshot intact and persist only retry-safe collection state.
    if failed_lanes and status not in {"failed", "invalid_or_unwritten", "collector_error"}:
        status = "partial"
    snapshot_ready = report.get("snapshot_ready") is True
    changed = status in {"updated", "moderated"}
    publish = (collector_exit == 0 and not failed_lanes and status != "partial"
               and snapshot_ready and (changed or event_name in {"push", "workflow_dispatch"}))

    return {
        "publish": publish,
        "status": status,
        "failed_lanes": ",".join(failed_lanes),
    }


def write_outputs(report_path, output_path, event_name, collector_exit):
    try:
        report = json.loads(Path(report_path).read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValueError):
        report = {}

    result = derive_outputs(report, event_name, collector_exit)
    target = Path(output_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("a", encoding="utf-8") as output:
        output.write(f"publish={str(result['publish']).lower()}\n")
        output.write(f"status={result['status']}\n")
        output.write(f"failed_lanes={result['failed_lanes']}\n")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("github_output", type=Path)
    parser.add_argument("event_name")
    parser.add_argument("collector_exit", type=int)
    args = parser.parse_args()
    write_outputs(args.report, args.github_output, args.event_name, args.collector_exit)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
