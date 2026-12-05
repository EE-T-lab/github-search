"""Translate collector reports into safe GitHub Actions outputs."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

VALID_STATUSES = {
    "updated", "moderated", "unchanged", "refreshed", "limited", "cooldown",
    "partial", "failed", "invalid_or_unwritten", "collector_error",
}
LANE_NAME = re.compile(r"^[A-Za-z0-9_-]{1,48}$")


def derive_outputs(report, event_name, collector_exit):
    """Return safe publication and health outputs from the collector report."""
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

    if collector_exit != 0:
        status = "collector_error"

    snapshot_ready = report.get("snapshot_ready") is True
    snapshot_written = report.get("snapshot_written") is True
    any_success = report.get("any_success") is True
    if status == "partial" and not any_success:
        status = "invalid_or_unwritten"

    # Partial, failed and rate-limited rounds may publish the v4 status
    # envelope while retaining all previously collected repository records.
    # The envelope carries last-any / last-full timestamps and lane health,
    # so a status-only deployment is not presented as fresh repository data.
    redeploy_event = event_name in {"push", "workflow_dispatch"}
    publish = (
        collector_exit == 0 and snapshot_ready
        and (snapshot_written or redeploy_event)
        and status not in {"invalid_or_unwritten", "collector_error"}
    )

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
