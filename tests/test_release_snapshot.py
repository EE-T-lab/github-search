import datetime as dt
import json
from pathlib import Path
import sys
from contextlib import contextmanager
from uuid import uuid4
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "scripts"), str(ROOT / "tools")]
import build_live_snapshot as collector
import build_public_site as site


def repo(index):
    return {"id": index, "full_name": f"sample/project-{index}", "html_url": f"https://github.com/sample/project-{index}",
            "stargazers_count": index + 100, "forks_count": 3, "description": "Example fixture for a test.",
            "pushed_at": "2026-11-27T00:00:00Z", "updated_at": "2026-11-27T00:00:00Z"}


@contextmanager
def working_directory():
    directory = ROOT / ("_test-" + uuid4().hex)
    directory.mkdir()
    try:
        yield directory
    finally:
        for entry in directory.iterdir():
            entry.unlink()
        directory.rmdir()


class SnapshotTests(unittest.TestCase):
    def test_rotate_advance_page_and_deduplicate(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)
            rows = [repo(i) for i in range(100)]
            def mock(slot, token):
                self.assertEqual(token, "fixture")
                return 200, {"items": rows, "total_count": 200}, {"x-ratelimit-remaining": "20"}
            first = collector.run_snapshot_round(snapshot, cursor, now=when, request=mock, token="fixture", budget=99)
            self.assertEqual(len(first["requests"]), 8)
            self.assertEqual(first["count"], 100)
            self.assertEqual(len({r["lane"] for r in first["requests"]}), 4)
            verified = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(site.validate_snapshot(verified, True), 100)
            self.assertEqual(verified["last_success_at"], when.isoformat())
            state = json.loads(cursor.read_text(encoding="utf-8"))
            self.assertTrue(all(n == 2 for n in state["pages"].values()))
            seen = []
            for i in range(1, 9):
                later = collector.run_snapshot_round(snapshot, cursor, now=when+dt.timedelta(minutes=15*i), request=mock, token="fixture")
                seen.extend(slot["page"] for slot in later["requests"])
            self.assertIn(2, seen)

    def test_failed_empty_and_rate_limited_keep_last_success(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)
            collector.run_snapshot_round(snapshot, cursor, now=when, budget=1,
                                         request=lambda *_: (200, {"items": [repo(1)], "total_count": 1}, {}))
            old = snapshot.read_bytes()
            latest = when + dt.timedelta(minutes=15)
            report = collector.run_snapshot_round(snapshot, cursor, now=latest, request=lambda *_: (503, {}, {}))
            self.assertEqual(report["status"], "failed")
            self.assertIn("B_active", report["failed_lanes"])
            self.assertEqual(snapshot.read_bytes(), old)
            report = collector.run_snapshot_round(snapshot, cursor, now=latest,
                                                  request=lambda *_: (200, {"items": [], "total_count": 0}, {}))
            self.assertEqual(report["status"], "unchanged")
            self.assertEqual(snapshot.read_bytes(), old)
            report = collector.run_snapshot_round(snapshot, cursor, now=latest,
                                                  request=lambda *_: (429, {}, {"retry-after": "900"}))
            self.assertEqual(len(report["requests"]), 1)
            self.assertEqual(report["hold_until"], int(latest.timestamp())+900)
            self.assertIn("B_active", report["failed_lanes"])
            later = collector.run_snapshot_round(snapshot, cursor, now=latest+dt.timedelta(seconds=10),
                                                 request=lambda *_: self.fail("called during cooldown"))
            self.assertEqual(later["status"], "cooldown")
            self.assertEqual(snapshot.read_bytes(), old)

    def test_partial_lane_failure_is_reported_without_discarding_successful_data(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)

            def mock(slot, token):
                if slot["lane"] == "A_new":
                    return 200, {"items": [repo(2)], "total_count": 1, "incomplete_results": False}, {}
                return 503, {}, {}

            report = collector.run_snapshot_round(snapshot, cursor, now=when, request=mock, budget=2)
            self.assertEqual(report["status"], "updated")
            self.assertEqual(report["successful_lanes"], ["A_new"])
            self.assertEqual(report["failed_lanes"], ["B_active"])
            saved = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(site.validate_snapshot(saved, True), 1)

    def test_takedown_during_cooldown_can_publish_an_empty_snapshot(self):
        with working_directory() as directory:
            snapshot, cursor = directory / "snapshot.json", directory / "state.json"
            now = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)
            collector.run_snapshot_round(snapshot, cursor, budget=1, now=now,
                                         request=lambda *_: (200, {"items": [repo(1)], "total_count": 1}, {}))
            later = now + dt.timedelta(minutes=10)
            collector.run_snapshot_round(snapshot, cursor, now=later,
                                         request=lambda *_: (429, {}, {"retry-after": "900"}))
            checkpoint = cursor.read_bytes()
            result = collector.run_snapshot_round(snapshot, cursor, now=later, blocked=["SAMPLE/PROJECT-1"],
                                                  request=lambda *_: self.fail("called during cooldown"))
            moderated = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(result["status"], "moderated")
            self.assertEqual(result["requests"], [])
            self.assertEqual(result["removed_by_takedowns"], 1)
            self.assertEqual(moderated["last_success_at"], now.isoformat())
            self.assertEqual(site.validate_snapshot(moderated, True), 0)
            self.assertEqual(cursor.read_bytes(), checkpoint)

    def test_empty_production_snapshot_rejected_for_deployment(self):
        state = {"schema_version": collector.SCHEMA, "collector": "github_actions",
                 "api_source": collector.API, "count": 0, "items": []}
        self.assertEqual(site.validate_snapshot(state, False), 0)
        with self.assertRaisesRegex(ValueError, "successful"):
            site.validate_snapshot(state, True)


if __name__ == "__main__":
    unittest.main()


class CategoryClassificationTests(unittest.TestCase):
    def test_user_facing_apps_are_not_misclassified_as_developer_resources(self):
        self.assertEqual(collector.category_for("Subsonic Android music player client"), "software")
        self.assertEqual(collector.category_for("ytmdl YouTube audio downloader"), "software")
        self.assertEqual(collector.category_for("A desktop GUI application"), "software")

    def test_explicit_developer_artifacts_remain_developer_resources(self):
        self.assertEqual(collector.category_for("Create React App starter template"), "dev")
        self.assertEqual(collector.category_for("API client SDK library"), "dev")
        self.assertEqual(collector.category_for("Web app framework"), "dev")

    def test_unknown_projects_are_not_forced_into_developer_resources(self):
        self.assertEqual(collector.category_for("A small collection of useful notes"), "other")
