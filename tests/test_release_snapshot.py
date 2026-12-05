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
            first = collector.run_snapshot_round(
                snapshot, cursor, now=when, budget=8,
                request=lambda *_: (200, {"items": [repo(1)], "total_count": 1}, {}))
            self.assertEqual(first["status"], "updated")
            original = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(original["last_success_at"], when.isoformat())
            self.assertEqual(original["publication"]["last_full_success_at"], when.isoformat())

            latest = when + dt.timedelta(minutes=15)
            report = collector.run_snapshot_round(
                snapshot, cursor, now=latest, budget=8,
                request=lambda *_: (503, {}, {}))
            self.assertEqual(report["status"], "failed")
            self.assertEqual(report["failed_lanes"], ["A_new", "B_active", "C_mature", "D_niche"])
            failed_snapshot = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(failed_snapshot["last_success_at"], when.isoformat())
            self.assertEqual(failed_snapshot["publication"]["last_full_success_at"], when.isoformat())
            self.assertEqual(failed_snapshot["publication"]["status"], "failed")
            failed_state = json.loads(cursor.read_text(encoding="utf-8"))
            self.assertTrue(all(failed_state["lane_health"][lane]["consecutive_failures"] == 1
                                for lane in collector.LANES))

            report = collector.run_snapshot_round(
                snapshot, cursor, now=latest,
                request=lambda *_: (200, {"items": [], "total_count": 0}, {}))
            self.assertEqual(report["status"], "refreshed")
            refreshed = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(refreshed["last_success_at"], latest.isoformat())
            self.assertEqual(refreshed["publication"]["last_full_success_at"], latest.isoformat())
            self.assertTrue(refreshed["publication"]["all_lanes_succeeded"])

            reset = int((latest + dt.timedelta(minutes=15)).timestamp()) + 900
            limited_at = latest + dt.timedelta(minutes=15)
            report = collector.run_snapshot_round(
                snapshot, cursor, now=limited_at, budget=8,
                request=lambda *_: (429, {}, {"retry-after": "900"}))
            self.assertEqual(len(report["requests"]), 1)
            self.assertEqual(report["status"], "limited")
            self.assertEqual(report["hold_until"], int(limited_at.timestamp()) + 900)
            # The planner rotates the first lane on every round: after the
            # three preceding rounds, this request starts at D_niche.
            self.assertEqual(report["failed_lanes"], ["D_niche"])
            limited_snapshot = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(limited_snapshot["last_success_at"], latest.isoformat())
            self.assertEqual(limited_snapshot["publication"]["last_full_success_at"], latest.isoformat())
            later = collector.run_snapshot_round(
                snapshot, cursor, now=limited_at + dt.timedelta(seconds=10),
                request=lambda *_: self.fail("called during cooldown"))
            self.assertEqual(later["status"], "cooldown")
            self.assertEqual(later["requests"], [])
            cooled = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(cooled["last_success_at"], latest.isoformat())
            self.assertEqual(cooled["publication"]["status"], "cooldown")


    def test_partial_lane_failure_is_reported_without_discarding_successful_data(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)

            def mock(slot, token):
                if slot["lane"] in {"A_new", "B_active"}:
                    return 200, {"items": [repo(2 if slot["lane"] == "A_new" else 3)],
                                 "total_count": 1, "incomplete_results": False}, {}
                return 503, {}, {}

            report = collector.run_snapshot_round(snapshot, cursor, now=when, request=mock, budget=8)
            self.assertEqual(report["status"], "partial")
            self.assertEqual(report["successful_lanes"], ["A_new", "B_active"])
            self.assertEqual(report["failed_lanes"], ["C_mature", "D_niche"])
            saved = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(site.validate_snapshot(saved, True), 2)
            self.assertEqual(saved["publication"]["status"], "partial")
            self.assertEqual(saved["publication"]["last_full_success_at"], None)
            self.assertEqual(saved["lane_health"]["A_new"]["status"], "healthy")
            self.assertEqual(saved["lane_health"]["B_active"]["status"], "healthy")
            self.assertEqual(saved["lane_health"]["C_mature"]["status"], "failed")
            self.assertEqual(saved["lane_health"]["D_niche"]["status"], "failed")

    def test_http_200_rate_limit_header_keeps_partial_success_but_records_unattempted_lanes(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)
            collector.run_snapshot_round(
                snapshot, cursor, now=when, budget=8,
                request=lambda *_: (200, {"items": [repo(1)], "total_count": 1}, {}))
            later = when + dt.timedelta(minutes=15)
            reset = int(later.timestamp()) + 900

            def mock(slot, token):
                return 200, {"items": [repo(2)], "total_count": 1}, {
                    "x-ratelimit-remaining": "0", "x-ratelimit-reset": str(reset),
                }

            report = collector.run_snapshot_round(snapshot, cursor, now=later, request=mock, budget=8)
            self.assertEqual(len(report["requests"]), 1)
            self.assertEqual(report["status"], "partial")
            self.assertEqual(report["successful_lanes"], [])
            # The first lane rotates to B_active after the initial full round.
            self.assertEqual(report["degraded_lanes"], ["B_active"])
            self.assertEqual(report["failed_lanes"], [])
            self.assertEqual(report["unattempted_lanes"], ["A_new", "B_active", "C_mature", "D_niche"])
            saved = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(saved["last_success_at"], later.isoformat())
            self.assertEqual(saved["publication"]["last_full_success_at"], when.isoformat())
            self.assertEqual(saved["lane_health"]["B_active"]["status"], "degraded")

    def test_failed_lane_cursor_keeps_first_failed_query_across_wraparound(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)
            pool = collector.snapshot_planner.build_four_lane_queries(today=when.date())
            a_count = sum(item["lane"] == "A_new" for item in pool)
            state = {
                "lane_cursors": {"A_new": a_count - 1, "B_active": 0, "C_mature": 0, "D_niche": 0},
                "pages": {},
            }
            cursor.write_text(json.dumps(state), encoding="utf-8")

            def mock(slot, token):
                if slot["lane"] == "A_new":
                    return 503, {}, {}
                return 200, {"items": [repo(7)], "total_count": 1}, {}

            report = collector.run_snapshot_round(snapshot, cursor, now=when, request=mock, budget=8)
            self.assertEqual(report["status"], "partial")
            saved_state = json.loads(cursor.read_text(encoding="utf-8"))
            self.assertEqual(saved_state["lane_cursors"]["A_new"], a_count - 1)

    def test_v3_migration_never_backfills_full_success_from_legacy_timestamp(self):
        with working_directory() as directory:
            snapshot, cursor = (Path(directory) / name for name in ("snapshot.json", "cursor.json"))
            when = dt.datetime(2026, 11, 30, tzinfo=dt.timezone.utc)
            legacy = {
                "schema_version": "discovery_radar.live_snapshot.v3",
                "collector": "github_actions", "api_source": collector.API,
                "revision": "a" * 20, "last_success_at": when.isoformat(),
                "count": 1, "items": [collector.normalize(repo(1), when.isoformat(), None)],
            }
            snapshot.write_text(json.dumps(legacy), encoding="utf-8")
            later = when + dt.timedelta(minutes=15)
            report = collector.run_snapshot_round(
                snapshot, cursor, now=later, budget=8,
                request=lambda slot, token: (503, {}, {}) if slot["lane"] == "A_new"
                else (200, {"items": [], "total_count": 0}, {}))
            migrated = json.loads(snapshot.read_text(encoding="utf-8"))
            self.assertEqual(report["status"], "partial")
            self.assertEqual(migrated["schema_version"], collector.SCHEMA)
            self.assertIsNone(migrated["publication"]["last_full_success_at"])
            self.assertEqual(migrated["last_success_at"], later.isoformat())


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
                 "api_source": collector.API, "revision": "a" * 20, "last_success_at": "",
                 "count": 0, "items": [],
                 "publication": {"status": "failed", "snapshot_generated_at": "2026-11-30T00:00:00+00:00",
                                 "last_any_success_at": None, "last_full_success_at": None,
                                 "successful_lanes": [], "failed_lanes": [], "degraded_lanes": [],
                                 "unattempted_lanes": [], "all_lanes_succeeded": False},
                 "lane_health": {lane: {"status": "unknown", "last_success_at": None,
                                        "last_attempt_at": None, "last_failure_at": None,
                                        "consecutive_failures": 0, "last_error_code": None}
                                 for lane in collector.LANES}}
        self.assertEqual(site.validate_snapshot(state, False), 0)
        with self.assertRaisesRegex(ValueError, "successful"):
            site.validate_snapshot(state, True)

    def test_v4_validator_rejects_full_success_with_missing_lane(self):
        state = {"schema_version": collector.SCHEMA, "collector": "github_actions",
                 "api_source": collector.API, "revision": "a" * 20,
                 "last_success_at": "2026-11-30T00:00:00+00:00", "count": 1,
                 "items": [collector.normalize(repo(1), "2026-11-30T00:00:00+00:00", None)],
                 "publication": {"status": "complete", "snapshot_generated_at": "2026-11-30T00:00:00+00:00",
                                 "last_any_success_at": "2026-11-30T00:00:00+00:00",
                                 "last_full_success_at": "2026-11-30T00:00:00+00:00",
                                 "successful_lanes": ["A_new"], "failed_lanes": [],
                                 "degraded_lanes": [], "unattempted_lanes": [],
                                 "all_lanes_succeeded": True},
                 "lane_health": {lane: {"status": "healthy", "last_success_at": "2026-11-30T00:00:00+00:00",
                                        "last_attempt_at": "2026-11-30T00:00:00+00:00",
                                        "last_failure_at": None, "consecutive_failures": 0,
                                        "last_error_code": None} for lane in collector.LANES}}
        with self.assertRaisesRegex(ValueError, "complete-round"):
            site.validate_snapshot(state, True)


if __name__ == "__main__":
    unittest.main()
