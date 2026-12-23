import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

import ranked_diff as d


class RankedDiff(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name)

    def write(self, name, *rows):
        path = self.dir / name
        path.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf8")
        return str(path)

    def run_cli(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = d.main(list(args))
        return code, out.getvalue(), err.getvalue()

    def test_same_average_names_the_question_that_broke(self):
        cases = {"refund window?": ["returns-v2"], "invoice?": ["billing"]}
        old = {"refund window?": ["returns-v2", "faq"], "invoice?": ["faq", "home"]}
        new = {"refund window?": ["faq", "home", "returns-v2"], "invoice?": ["billing", "faq"]}
        a, b = self.dir / "a.jsonl", self.dir / "b.jsonl"
        d.record(a, cases, old.get)
        d.record(b, cases, new.get)
        code, out, _ = self.run_cli(str(a), str(b), "--k", "2")
        self.assertEqual(code, 1)
        self.assertIn("recall@2: 0.5 before, 0.5 after", out)
        self.assertIn("WORSE refund window?: lost returns-v2 (rank 1 -> rank 3)", out)

    def test_demo_and_the_two_field_names(self):
        code, out, _ = self.run_cli("--demo")
        self.assertEqual(code, 0)
        self.assertIn("WORSE refund window?: lost returns-v2 (rank 1 -> rank 3)", out)
        old = self.write("old", {"id": "q", "expected": ["a"], "ranked": ["a"]})
        path = self.dir / "new.jsonl"
        d.record(path, {"q": ["a"]}, {"q": ["b"]}.get)
        self.assertEqual(json.loads(path.read_text()), {"id": "q", "relevant": ["a"], "retrieved": ["b"]})
        self.assertEqual(self.run_cli(old, str(path), "--k", "1")[0], 1)
        with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
            d.main([old])

    def test_run_log_with_other_events_gaps_and_unscored(self):
        q = {"event": "question", "at": "t", "kind": "single_fact"}
        a = self.write("a", {"event": "start"}, {**q, "id": "c/q1", "evidence": ["D1:3", "D2:1"], "ranked": ["D1:3", None]},
                       {**q, "id": "c/q2", "evidence": [], "ranked": []})
        b = self.write("b", {**q, "id": "c/q1", "evidence": ["D2:1", "D1:3"], "ranked": [None, "D2:1"]},
                       {**q, "id": "c/q2", "evidence": [], "ranked": ["D9:9"]})
        code, out, _ = self.run_cli(a, b, "--k", "2", "--json")
        result = json.loads(out)
        self.assertEqual((code, result["scored"], result["skipped"], len(result["mixed"])), (1, 1, 1, 1))
        self.assertEqual(result["groups"]["single_fact"]["questions"], 1)
        self.assertEqual(self.run_cli(a, b, "--k", "2", "--max-lost", "1")[0], 0)
        self.assertEqual(self.run_cli(a, a, "--k", "2")[0], 0)

    def test_lower_rank_groups_and_abstention(self):
        rows = [
            {"id": "q1", "group": "policies", "expected": ["a"], "ranked": ["b", "a"]},
            {"id": "q2", "group": "policies", "expected": ["c"], "ranked": ["c"]},
            {"id": "q3", "group": "none", "abstain": True, "ranked": []},
        ]
        moved = [{**rows[0], "ranked": ["b", "x", "y", "a"]}, rows[1], rows[2]]
        a, b = self.write("a", *rows), self.write("b", *moved)
        code, out, _ = self.run_cli(a, b, "--k", "5")
        self.assertEqual(code, 0)
        self.assertIn("0 worse, 0 better, 0 mixed, 1 lower", out)
        self.assertIn("LOWER q1: still found a (rank 2 -> rank 4)", out)
        broken = self.write("c", rows[0], {**rows[1], "ranked": ["z"]}, {**rows[2], "ranked": ["z"]})
        code, out, _ = self.run_cli(a, broken, "--k", "5")
        self.assertEqual(code, 1)
        self.assertIn("2 worse", out)
        self.assertIn("WORSE q2: lost c (rank 1 -> not returned)", out)
        self.assertIn("WORSE q3: should abstain, now returns a source", out)
        self.assertIn("group policies: 1 of 2 got worse", out)
        only = self.write("only", rows[2])
        self.assertEqual(self.run_cli(only, only, "--k", "1")[0], 0)

    def test_without_expected_sources_it_shows_what_changed(self):
        a, b = self.dir / "a.jsonl", self.dir / "b.jsonl"
        d.record(a, ["q1", "q2"], {"q1": ["x", "y", "z"], "q2": ["w"]}.get)
        d.record(b, ["q1", "q2"], {"q1": ["y", "v", "x"], "q2": ["w"]}.get)
        self.assertEqual(json.loads(a.read_text().splitlines()[1]), {"id": "q2", "retrieved": ["w"]})
        code, out, _ = self.run_cli(str(a), str(b), "--k", "2")
        self.assertEqual(code, 0)
        self.assertEqual(out, "1 of 2 questions without expected sources changed their first 2 results\n"
                              "  CHANGED q1: gone x; new v\n")
        labels = self.write("labels", {"id": "q1", "relevant": ["x"], "retrieved": ["x", "y"]},
                            {"id": "q2", "retrieved": ["w"]})
        code, out, _ = self.run_cli(labels, str(b), "--k", "2")
        self.assertEqual(code, 1)
        self.assertIn("WORSE q1: lost x (rank 1 -> rank 3)", out)
        self.assertIn("0 of 1 questions without expected sources", out)

    def test_bad_input_is_exit_2(self):
        row = {"id": "q", "expected": ["a"], "ranked": ["a"]}
        good = self.write("good", row)
        for name, rows in {
            "other": [{**row, "id": "z"}], "labels": [{**row, "expected": ["b"]}], "twice": [row, row],
            "noranked": [{"id": "q", "expected": ["a"]}],
            "bool": [{**row, "ranked": [True]}],
            "abstain": [{**row, "abstain": True}], "group": [{**row, "group": 3}], "empty": [], "list": [[1]],
        }.items():
            with self.subTest(name):
                self.assertEqual(self.run_cli(good, self.write(name, *rows), "--k", "1")[0], 2)
        self.assertEqual(self.run_cli(good, good, "--k", "0")[0], 2)
        self.assertEqual(self.run_cli(good, str(self.dir / "missing"), "--k", "1")[0], 2)


if __name__ == "__main__":
    unittest.main()
