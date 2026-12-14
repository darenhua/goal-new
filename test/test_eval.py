"""Offline tests of the interface between the agent and veil's strict public view."""

import copy
import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "eval"))
import report
import run_veil as api
from veil.claude import instruction
from veil.runner import AgentSession, Episode
from viewer import split_payload


def fixture():
    task = api.generate()
    return Episode(
        task, "unit", "claude-code", 42, mode="paired", meter="tokens", credits=6
    )


class TestEval(unittest.TestCase):
    def test_paired_local_lesson_preserves_actual_alternative_switches(self):
        from local_lab import collect

        data = api.Store(report.EVIDENCE).read(report.ALTERNATIVES)
        run = next(
            r for r in data["runs"] if r["agent"] == "realizing-intent-alternatives"
        )
        task = data["tasks"][run["task"]]
        with TemporaryDirectory() as temp:
            store = api.Store(Path(temp) / "episodes.sqlite3")
            batch = store.start(
                api.LABEL,
                kind="live",
                planned=2,
                settings=dict(data["batches"][0]["settings"], indices=[task["index"]]),
            )
            for r in data["runs"]:
                if r["task"] == task["hash"]:
                    store.commit(
                        task,
                        dict(r, batch=batch),
                        {s["file"]: data["files"][s["file"]] for s in r["submissions"]},
                    )
            result = collect(temp)
            details = json.loads(Path(temp, "details.json").read_text())
        self.assertEqual(
            (
                result["episodes"],
                result["expected"],
                result["incomplete"],
                result["noSubmission"],
            ),
            (2, 2, 0, 0),
        )
        self.assertTrue(all(details["lessons"].values()))
        lesson = details["lessons"][run["id"]]
        self.assertIn("alternatives", lesson["name"])
        self.assertIn("INTENT_ALT", json.dumps(lesson))
        commands = [c["command"] for c in lesson["commands"]]
        self.assertFalse(any(c["op"] == "decompose" for c in commands))
        outcomes = [c for c in commands if c["op"] == "recordOutcome"]
        self.assertEqual(len(outcomes), 2)
        switches = [
            json.loads(c["evidence"][0]["content"]["text"])["alternatives"]
            for c in outcomes
        ]
        self.assertEqual(
            switches, [s["alternatives"] for s in run["steps"] if s.get("alternatives")]
        )
        self.assertTrue(switches[-1]["changed"])

    def test_viewer_normalizes_prediction_order_and_isolates_submitted_text(self):
        source = "const names = { </script> <script>"

        def render(choices):
            data = {
                "runs": [{"prediction": {"samples": choices}}],
                "files": {"one": source},
            }
            return split_payload(
                "<script>window.VEIL="
                + json.dumps(data)
                + ";</script><script>const names = {"
            )

        prefix, suffix = render({"C": 4, "B": 7})
        self.assertEqual(render({"B": 7, "C": 4}), (prefix, suffix))
        self.assertNotIn("</script>", prefix)
        self.assertEqual(
            json.loads(prefix.partition("window.VEIL=")[2])["files"]["one"], source
        )
        self.assertEqual(suffix.count("const names = {"), 1)

    def test_public_view_and_common_prompt_facts(self):
        ep = fixture()
        session = AgentSession(ep)
        direct = instruction(session)
        session.data["target"] = "SENTINEL"
        session.data["seed"] = "SENTINEL"
        session.data["caps"]["other"] = "SENTINEL"
        for choice in session.task["choices"]:
            choice["values"] = ["SENTINEL"]
        task = api.safe_task(session)
        self.assertNotIn("SENTINEL", json.dumps(task))
        self.assertEqual(task["prompt"], session.data["prompt"])
        self.assertIn(task["prompt"], direct)
        for c in task["choices"]:
            self.assertIn(c["id"] + " = " + c["label"], direct)
        self.assertIn(task["protocol"], direct)
        self.assertIn(str(task["caps"]["reviews"]) + " reviews", direct)
        r = api.public_reply(
            dict(group=1, confirmed=False, errors=["A"], wrong="SENTINEL")
        )
        self.assertNotIn("SENTINEL", json.dumps(r))

    def test_incomplete_meter(self):
        ep = fixture()
        session = AgentSession(ep)
        roles = [
            dict(
                role="worker", usage=dict(input=100, output=35), usd=0.01, model="haiku"
            ),
            dict(role="reviewer", usage={}, usd=None, model="haiku"),
        ]
        turn = api.interrupted(
            "broken\n" + json.dumps(dict(usage={}, roles=roles)) + "\ntruncated",
            "timeout",
        )
        self.assertFalse(api.charge_turn(session, turn))
        self.assertEqual(ep.data["tokens"], 135)
        self.assertEqual(ep.data["exit"], "crash")
        self.assertEqual(ep.data["submissions"], [])
        self.assertTrue(any(s.get("incomplete") for s in ep.data["steps"]))
        self.assertIsNone(session.data.get("usd"))

    def test_incomplete_or_duplicate_batches_never_publish(self):
        path = report.EVIDENCE
        if not path.exists():
            self.skipTest("Optional recorded database unavailable")
        data = api.Store(path).read()
        report.validate_calibration(data, report.CALIBRATION)
        report.validate_batch(data, report.PILOT, list(range(8)), 42)
        report.validate_batch(data, report.VALIDATION, list(range(8, 16)), 42)
        report.validate_batch(
            data, report.ALTERNATIVES, list(range(16, 24)), 42, "alternatives"
        )
        incomplete = copy.deepcopy(data)
        incomplete["runs"].remove(
            next(
                r
                for r in incomplete["runs"]
                if r["agent"] == "claude-code" and r["batch"] == report.PILOT
            )
        )
        with self.assertRaises(ValueError):
            report.validate_batch(incomplete, report.PILOT, list(range(8)), 42)
        data["runs"].append(next(r for r in data["runs"] if r["agent"] == "synthetic"))
        with self.assertRaises(ValueError):
            report.validate_calibration(data, report.CALIBRATION)

    def test_alternatives_match_only_disclosed_choices(self):
        data = api.Store(report.EVIDENCE).read()
        run = next(
            r for r in data["runs"] if r["agent"] == "realizing-intent-alternatives"
        )
        task = data["tasks"][run["task"]]
        report.verify_alternatives(data, run, task)
        changed = copy.deepcopy(run)
        second = next(
            s["alternatives"]
            for s in changed["steps"]
            if s.get("alternatives", {}).get("changed")
        )
        second["flags"][second["changed"][0]] = False
        with self.assertRaisesRegex(ValueError, "Unreported"):
            report.verify_alternatives(data, changed, task)
        modified = copy.deepcopy(data)
        modified["files"][run["submissions"][1]["file"]] += "\n# unexpected edit"
        with self.assertRaisesRegex(ValueError, "Code changed"):
            report.verify_alternatives(modified, run, task)

    def test_frozen_evidence_detects_missing_settings_mismatch_and_modified_context(
        self,
    ):
        data = api.Store(report.EVIDENCE).read()
        run = next(
            r
            for r in data["runs"]
            if r["agent"] == "realizing-intent" and r["batch"] == report.VALIDATION
        )
        batch = next(b for b in data["batches"] if b["id"] == report.VALIDATION)
        settings = batch.pop("settings")
        validate = lambda: report.validate_batch(
            data, report.VALIDATION, list(range(8, 16)), 42
        )
        with self.assertRaisesRegex(ValueError, "digest"):
            validate()
        batch["settings"] = settings
        run["model"] = "claude-haiku-other"
        with self.assertRaisesRegex(ValueError, "resolved model"):
            validate()
        run["model"] = "claude-haiku-5-5"
        validate()
        task = data["tasks"][run["task"]]
        view = api.safe_task(type("Public", (), dict(task=task, data=run)))
        view["prompt"] += " modified"
        with self.assertRaisesRegex(ValueError, "Archive replay failed"):
            report.replay_context(data, run, view, "frozen")

    def test_real_graded_example_feedback_is_filtered(self):
        from practice import review

        doc = json.loads((root / "examples" / "practice-live.json").read_text())
        expected = [["B"], ["B"], ["B"], ["C"], []]
        observed = []
        for cmd in doc["commands"]:
            c = cmd["command"]
            if c["op"] == "recordOutcome" and c.get("candidate"):
                src = json.loads(c["candidate"]["content"]["text"])["files"][
                    "service.py"
                ]
                reply = review(doc["exercise"], src)
                self.assertEqual(set(reply["reply"]), {"confirmed", "group", "errors"})
                self.assertNotIn("wrong", reply)
                observed.append(reply["reply"]["errors"])
        self.assertEqual(observed, expected)


if __name__ == "__main__":
    unittest.main()
