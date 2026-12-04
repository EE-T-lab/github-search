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
    "dynamic-media-resolver.js", "snapshot-cache.js", "assets/favicon.svg", "data/live_feed_snapshot.json",
    "data/takedown_blocklist.json",
)


def validate_snapshot(snapshot, require_cloud_data):
    if (snapshot.get("schema_version") != "discovery_radar.live_snapshot.v3"
            or snapshot.get("collector") != "github_actions" or snapshot.get("api_source") != API):
        raise ValueError("Unexpected production snapshot provenance")
    items = snapshot.get("items")
    if not isinstance(items, list) or snapshot.get("count") != len(items):
        raise ValueError("Invalid snapshot count")
    moderated_empty = snapshot.get("emptied_by_takedowns") is True and not items
    if require_cloud_data and not items and not moderated_empty:
        raise ValueError("Pages deployment requires a successful GitHub Actions collection")
    if items or moderated_empty:
        if not re.fullmatch("[0-9a-f]{20}", snapshot.get("revision", "")):
            raise ValueError("Snapshot revision is missing")
        try:
            observed = datetime.fromisoformat(snapshot.get("last_success_at", "").replace("Z", "+00:00"))
            if observed.tzinfo is None:
                raise ValueError("missing timezone")
        except (AttributeError, ValueError) as exc:
            raise ValueError("Snapshot last-success time is invalid") from exc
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
