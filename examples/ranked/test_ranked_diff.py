import contextlib
import io
import json
import tempfile
import unittest
import unittest.mock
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

    def test_a_json_report_with_its_own_names(self):
        def report(name, index, *rows):
            path = self.dir / name
            path.write_text(json.dumps({"index": index, "out": {"rows": list(rows)}}, indent=2), encoding="utf8")
            return str(path)

        a = report("a.json", "v1", {"query_id": 7, "gold": ["x"], "got": {"ids": ["x", "y"]}, "ok": True})
        b = report("b.json", "v1", {"query_id": 7, "gold": ["x"], "got": {"ids": ["y", "z"]}, "ok": False})
        c = report("c.json", "v2", {"query_id": 7, "gold": ["x"], "got": {"ids": ["y", "z"]}, "ok": False})
        names = "rows=out.rows,id=query_id,relevant=gold,retrieved=got.ids"
        code, out, _ = self.run_cli(a, b, "--k", "2", "--fields", names, "--same", "index")
        self.assertEqual(code, 1)
        self.assertIn("WORSE 7: lost x (rank 1 -> not returned)", out)
        code, _, err = self.run_cli(a, c, "--k", "2", "--fields", names, "--same", "index")
        self.assertEqual(code, 2)
        self.assertIn('index is not the same in every run: "v1", "v2"', err)
        code, out, _ = self.run_cli(a, b, "--fields", "rows=out.rows,id=query_id,hit=ok")
        self.assertEqual(code, 1)
        self.assertIn("hit rate: 1.0 before, 0.0 after (1 questions)", out)
        self.assertIn("WORSE 7: a hit before, a miss now", out)
        for wrong, reason in (
            ("rows=out", "no list of questions"), ("rows=out.rows,id=nope,hit=ok", "has no nope"),
            ("rows=out.rows,id=query_id,hit=gold", "must be true or false"), ("id", "write --fields as"),
            ("rows=out.rows,id=query_id,relevant=gold,hit=ok", "not both"), ("names=x", "fields are rows"),
        ):
            code, _, err = self.run_cli(a, b, "--k", "2", "--fields", wrong)
            self.assertEqual(code, 2, wrong)
            self.assertIn(reason, err)

    def test_hit_can_be_one_or_zero(self):
        a = self.write("a", {"id": "q1", "hit5": 1}, {"id": "q2", "hit5": 0})
        b = self.write("b", {"id": "q1", "hit5": 0}, {"id": "q2", "hit5": 1})
        code, out, _ = self.run_cli(a, b, "--fields", "id=id,hit=hit5")
        self.assertEqual(code, 1)
        self.assertIn("WORSE q1: a hit before, a miss now", out)
        c = self.write("c", {"id": "q1", "hit5": 0.5}, {"id": "q2", "hit5": 1})
        code, _, err = self.run_cli(a, c, "--fields", "id=id,hit=hit5")
        self.assertEqual(code, 2)
        self.assertIn("must be true or false, or 1 or 0", err)

    def test_same_reads_the_run_line_of_json_lines(self):
        row = {"id": "q", "relevant": ["x"], "retrieved": ["x"]}
        a = self.write("a", {"event": "run", "model": "m1"}, row)
        b = self.write("b", {"event": "run", "model": "m2"}, row)
        self.assertEqual(self.run_cli(a, b, "--k", "1")[0], 0)
        self.assertEqual(self.run_cli(a, b, "--k", "1", "--same", "model")[0], 2)
        self.assertIn("does not say its model", self.run_cli(self.write("c", row), b, "--k", "1", "--same", "model")[2])

    def test_a_folder_holds_several_runs_of_one_version(self):
        def folder(name, *runs):
            (self.dir / name).mkdir()
            for i, run in enumerate(runs):
                self.write(f"{name}/{i}.jsonl", *({"id": q, "relevant": ["x"], "retrieved": got} for q, got in run.items()))
            return str(self.dir / name)

        yes, no = ["x", "y"], ["y", "z"]
        a = folder("a", {"steady": yes, "noisy": yes, "gained": no}, {"steady": yes, "noisy": no, "gained": no})
        b = folder("b", {"steady": no, "noisy": no, "gained": yes}, {"steady": no, "noisy": no, "gained": yes})
        code, out, _ = self.run_cli(a, b, "--k", "2")
        self.assertEqual(code, 1)
        self.assertIn("2 runs before, 2 after", out)
        self.assertIn("recall@2: 0.5 before, 0.3333 after (3 questions)\n1 worse, 1 better, 0 mixed, 0 lower", out)
        self.assertIn("WORSE steady: lost x (rank 1 -> not returned)", out)
        self.assertIn("1 differ between runs of the same version, not counted as worse: noisy", out)
        one = str(self.dir / "a" / "0.jsonl")
        self.assertEqual(self.run_cli(one, str(self.dir / "b" / "0.jsonl"), "--k", "2", "--json")[1].count('"id"'), 3)
        self.assertEqual(self.run_cli(folder("empty"), one, "--k", "2")[0], 2)
        self.assertEqual(self.run_cli(a, self.write("other", {"id": "z", "retrieved": []}), "--k", "2")[0], 2)

    def test_common_compares_what_both_hold_and_lists_the_rest(self):
        a = self.write("a", {"id": "q", "relevant": "x", "retrieved": ["x"]}, {"id": "old", "relevant": ["x"], "retrieved": ["x"]})
        b = self.write("b", {"id": "q", "relevant": ["x"], "retrieved": ["y"]}, {"id": "added", "relevant": ["x"], "retrieved": ["x"]})
        self.assertEqual(self.run_cli(a, b, "--k", "1")[0], 2)
        code, out, _ = self.run_cli(a, b, "--k", "1", "--common")
        self.assertEqual(code, 1)
        self.assertIn("(1 questions)", out)
        self.assertIn("WORSE q: lost x", out)
        self.assertIn("1 only after, not compared: added\n1 only before, not compared: old", out)
        self.assertEqual(self.run_cli(a, self.write("c", {"id": "z", "retrieved": []}), "--k", "1", "--common")[0], 2)

    def test_report_only_and_the_job_summary(self):
        a = self.write("a", {"id": "q", "relevant": ["x"], "retrieved": ["x"]})
        b = self.write("b", {"id": "q", "relevant": ["x"], "retrieved": ["y"]})
        summary = self.dir / "summary.md"
        with unittest.mock.patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": str(summary)}):
            self.assertEqual(self.run_cli(a, b, "--k", "1", "--report-only", "--github-summary")[0], 0)
        self.assertIn("WORSE q: lost x", summary.read_text(encoding="utf8"))
        self.assertEqual(self.run_cli(a, str(self.dir / "missing"), "--k", "1", "--report-only")[0], 2)
        with unittest.mock.patch.dict("os.environ", clear=True):
            self.assertEqual(self.run_cli(a, b, "--k", "1", "--github-summary")[0], 2)


if __name__ == "__main__":
    unittest.main()
