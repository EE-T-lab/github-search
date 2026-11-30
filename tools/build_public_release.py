#!/usr/bin/env python3
"""Copy a complete public release from the explicit file allowlist."""

from __future__ import annotations

import argparse
import fnmatch
import json
import shutil
from pathlib import Path
from typing import List

ROOT = Path(__file__).resolve().parents[1]


def collect_whitelisted_files(root: Path, wl: dict) -> List[Path]:
    selected = set()
    for rel in wl.get("exact_files") or []:
        p = root / rel
        if p.is_file():
            selected.add(p)
        else:
            raise FileNotFoundError(f"Whitelisted exact file missing: {rel}")

    for pattern in wl.get("whitelist_globs") or []:
        for p in root.rglob("*"):
            if not p.is_file():
                continue
            rel_posix = p.relative_to(root).as_posix()
            if fnmatch.fnmatch(rel_posix, pattern):
                selected.add(p)

    return sorted(selected)


def verify_no_forbidden_files(release_dir: Path, wl: dict) -> List[str]:
    violations: List[str] = []
    forbidden = wl.get("forbidden_patterns") or []
    for p in release_dir.rglob("*"):
        if not p.is_file():
            continue
        rel = p.relative_to(release_dir).as_posix()
        for pat in forbidden:
            if pat.endswith("/") and (rel.startswith(pat) or f"/{pat}" in rel):
                violations.append(f"{rel} matched {pat}")
            elif fnmatch.fnmatch(rel, pat) or fnmatch.fnmatch(p.name, pat):
                violations.append(f"{rel} matched {pat}")
    return violations


def build_public_release(output_dir: Path) -> dict:
    wl_path = ROOT / "tools" / "public_release_whitelist.json"
    wl = json.loads(wl_path.read_text(encoding="utf-8"))
    files = collect_whitelisted_files(ROOT, wl)

    output_dir = output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    if any(output_dir.iterdir()):
        raise FileExistsError(f"Release output must be empty: {output_dir}")

    for src in files:
        rel = src.relative_to(ROOT)
        dst = output_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)

    violations = verify_no_forbidden_files(output_dir, wl)
    if violations:
        raise RuntimeError("Public release contains forbidden files: " + "; ".join(violations))

    total_files = sum(1 for p in output_dir.rglob("*") if p.is_file())
    return {
        "version": (ROOT / "VERSION.txt").read_text(encoding="utf-8").strip(),
        "output_dir": str(output_dir),
        "files_copied": total_files,
        "forbidden_violations": 0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build standalone public release directory from whitelist.")
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT.parent / "Discovery_Radar_V0.4.65_Public_Release",
    )
    args = parser.parse_args()
    summary = build_public_release(args.output)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
