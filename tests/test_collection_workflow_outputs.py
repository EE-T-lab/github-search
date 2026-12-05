import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import collection_workflow_outputs as workflow


class CollectionWorkflowOutputTests(unittest.TestCase):
    def evaluate(self, report_text, *, event="schedule", collector_exit=0):
        with TemporaryDirectory() as directory:
            report_path = Path(directory) / "report.json"
            output_path = Path(directory) / "github-output.txt"
            report_path.write_text(report_text, encoding="utf-8")
            result = workflow.write_outputs(report_path, output_path, event, collector_exit)
            lines = output_path.read_text(encoding="utf-8").splitlines()
            return result, dict(line.split("=", 1) for line in lines)

    def test_partial_lane_failure_publishes_successful_routes_and_reports_failed_lane(self):
        report = json.dumps({
            "status": "partial", "snapshot_ready": True, "snapshot_written": True,
            "any_success": True, "successful_lanes": ["A_new"],
            "failed_lanes": ["B_active", "bad\\n::error::injected", "B_active", 7],
        })
        result, output = self.evaluate(report)
        self.assertEqual(result, {
            "publish": True, "status": "partial", "failed_lanes": "B_active",
        })
        self.assertEqual(output, {
            "publish": "true", "status": "partial", "failed_lanes": "B_active",
        })

    def test_all_route_failure_publishes_status_envelope_but_retains_old_records(self):
        report = json.dumps({
            "status": "failed", "snapshot_ready": True, "snapshot_written": True,
            "any_success": False,
            "failed_lanes": ["A_new", "B_active", "C_mature", "D_niche"],
        })
        result, output = self.evaluate(report)
        self.assertTrue(result["publish"])
        self.assertEqual(result["status"], "failed")
        self.assertEqual(output["failed_lanes"], "A_new,B_active,C_mature,D_niche")

    def test_all_route_failure_without_any_valid_snapshot_does_not_publish(self):
        report = json.dumps({
            "status": "failed", "snapshot_ready": False, "snapshot_written": True,
            "any_success": False,
            "failed_lanes": ["A_new", "B_active", "C_mature", "D_niche"],
        })
        result, output = self.evaluate(report)
        self.assertFalse(result["publish"])
        self.assertEqual(result["status"], "failed")
        self.assertEqual(output["publish"], "false")

    def test_unexpected_collector_exit_overrides_success_report(self):
        report = json.dumps({"status": "updated", "snapshot_ready": True})
        result, output = self.evaluate(report, collector_exit=2)
        self.assertFalse(result["publish"])
        self.assertEqual(result["status"], "collector_error")
        self.assertEqual(output["status"], "collector_error")

    def test_invalid_or_missing_report_never_publishes(self):
        result, output = self.evaluate("{not-json")
        self.assertFalse(result["publish"])
        self.assertEqual(result["status"], "invalid_or_unwritten")
        self.assertEqual(output["publish"], "false")

    def test_push_can_publish_an_unchanged_valid_snapshot(self):
        report = json.dumps({"status": "unchanged", "snapshot_ready": True})
        result, output = self.evaluate(report, event="push")
        self.assertTrue(result["publish"])
        self.assertEqual(output["publish"], "true")

    def test_manual_dispatch_can_redeploy_an_unchanged_valid_snapshot(self):
        report = json.dumps({"status": "unchanged", "snapshot_ready": True})
        result, output = self.evaluate(report, event="workflow_dispatch")
        self.assertTrue(result["publish"])
        self.assertEqual(output["publish"], "true")

    def test_manual_dispatch_never_publishes_without_a_valid_snapshot(self):
        report = json.dumps({"status": "unchanged", "snapshot_ready": False})
        result, output = self.evaluate(report, event="workflow_dispatch")
        self.assertFalse(result["publish"])
        self.assertEqual(output["publish"], "false")

    def test_rate_limit_publishes_status_only_snapshot_when_old_data_exists(self):
        report = json.dumps({
            "status": "limited", "snapshot_ready": True, "snapshot_written": True,
            "any_success": False, "failed_lanes": ["C_mature"],
        })
        result, output = self.evaluate(report)
        self.assertTrue(result["publish"])
        self.assertEqual(result["status"], "limited")
        self.assertEqual(output["failed_lanes"], "C_mature")

    def test_refresh_workflow_commits_snapshot_only_after_successful_build(self):
        workflow_text = (ROOT / ".github" / "workflows" / "refresh.yml").read_text(encoding="utf-8")
        self.assertIn(
            'python3 scripts/collection_workflow_outputs.py "$report" "$GITHUB_OUTPUT" "$GITHUB_EVENT_NAME" "$collector_exit"',
            workflow_text,
        )
        self.assertIn(
            "if: steps.collect.outcome == 'success' && steps.collect.outputs.publish == 'true' && steps.build.outcome == 'success'",
            workflow_text,
        )
        self.assertIn("git add -- data/live_feed_snapshot.json data/snapshot_state.json", workflow_text)

    def test_non_publish_runs_can_commit_cursor_without_snapshot(self):
        workflow_text = (ROOT / ".github" / "workflows" / "refresh.yml").read_text(encoding="utf-8")
        self.assertIn("Commit cursor and cooldown state without snapshot", workflow_text)
        self.assertIn(
            "steps.collect.outputs.status == 'unchanged' || steps.collect.outputs.status == 'limited' || steps.collect.outputs.status == 'cooldown' || steps.collect.outputs.status == 'failed' || steps.collect.outputs.status == 'partial'",
            workflow_text,
        )
        cursor_step = workflow_text.split("Commit cursor and cooldown state without snapshot", 1)[1].split(
            "- uses: actions/upload-pages-artifact", 1
        )[0]
        self.assertIn("git add -- data/snapshot_state.json", cursor_step)
        self.assertNotIn("git add -- data/live_feed_snapshot.json", cursor_step)

    def test_partial_lane_failures_fail_health_after_preserving_successful_routes(self):
        workflow_text = (ROOT / ".github" / "workflows" / "refresh.yml").read_text(encoding="utf-8")
        self.assertIn(
            'echo "::error::Collection was partial. Successful route data and explicit lane-health metadata were deployed; failed routes will retry: $FAILED_LANES"',
            workflow_text,
        )
        health_step = workflow_text.split("Surface collection health", 1)[1]
        partial_health = health_step.split("partial)", 1)[1].split(";;", 1)[0]
        self.assertIn("exit 1", partial_health)

    def test_failed_or_unvalidated_collection_never_uses_old_broad_commit_condition(self):
        workflow_text = (ROOT / ".github" / "workflows" / "refresh.yml").read_text(encoding="utf-8")
        self.assertNotIn(
            "steps.collect.outcome == 'success' && steps.build.outcome != 'failure'",
            workflow_text,
        )


if __name__ == "__main__":
    unittest.main()
