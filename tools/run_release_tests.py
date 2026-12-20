"""Run tests for the public, static V0.4.65 product."""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PYTHON_TESTS = ("test_release_snapshot.py", "test_collection_workflow_outputs.py")
JS_TESTS = (
    "release_search.js", "search_result_integrity_v112.js", "snapshot_cache_v113.js", "search_v0419.js",
    "search_threebody_intent_v046.js", "search_intent_extraction_v045.js", "search_order109_tasks_v115.js",
    "search_order109_generalization_v119.js", "search_card_evidence_v060.js", "toolbox_share_v045.js",
    "persistent_translator_v058.js", "batch_diversity_v055.js",
)


def main():
    for filename in PYTHON_TESTS:
        subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "tests", "-p", filename, "-v"], cwd=ROOT, check=True)
    for name in JS_TESTS:
        subprocess.run(["node", f"tests/{name}"], cwd=ROOT, check=True)
    for script in ROOT.glob("*.js"):
        subprocess.run(["node", "--check", str(script)], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
