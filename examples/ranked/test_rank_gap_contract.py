"""Offline CLI contract tests for the standalone example."""
import json, sys, subprocess, tempfile, unittest
import ranked_diff as d
from pathlib import Path
def row(ranked, *, abstain=True):
    return dict(id="q",abstain=abstain,expected=[] if abstain else ["doc"],ranked=ranked,group="test")
cases=[
 ("empty_to_gap",row([]),row([None]),1,0,"stable"),
 ("gap_to_source",row([None]),row(["synthetic-doc"]),1,1,"worse"),
 ("gap_to_gap",row([None]),row([None]),1,0,"stable"),
 ("empty_to_source",row([]),row(["synthetic-doc"]),1,1,"worse"),
 ("source_to_gap",row(["synthetic-doc"]),row([None]),1,0,"better"),
 ("empty_to_gap_then_source",row([]),row([None,"synthetic-doc"]),1,0,"stable"),
 ("empty_to_gap_then_source_k2",row([]),row([None,"synthetic-doc"]),2,1,"worse"),
 ("zero_is_valid_id",row([None]),row([0]),1,1,"worse"),
 ("gap_keeps_rank_loss",row(["doc"],abstain=False),row([None,"doc"],abstain=False),1,1,"worse"),
 ("gap_keeps_lower_rank",row(["doc"],abstain=False),row([None,"doc"],abstain=False),2,0,"lower"),
 ("invalid_false",row([]),row([False]),1,2,"invalid"),
]
def exercise(script):
    failed=0
    with tempfile.TemporaryDirectory() as d:
        for name,old,new,k,expected,kind in cases:
            p,q=Path(d)/"before.jsonl",Path(d)/"after.jsonl"
            p.write_text(json.dumps(old)+"\n");q.write_text(json.dumps(new)+"\n")
            out=subprocess.run([sys.executable,str(script),str(p),str(q),"--k",str(k),"--json"],capture_output=True,text=True)
            got="invalid" if out.returncode==2 else next((x for x in ("worse","better","mixed","lower") if json.loads(out.stdout)[x]),"stable")
            ok=(out.returncode,got)==(expected,kind)
            if name=="gap_keeps_lower_rank":
                ok &= json.loads(out.stdout)["lower"][0]["lower"]==[{"source":"doc","before":1,"after":2}]
            print(json.dumps(dict(case=name,expected_exit=expected,observed_exit=out.returncode,expected_kind=kind,observed_kind=got,pass_=bool(ok))))
            failed+=not ok
    print(f"{len(cases)-failed}/{len(cases)} PASS")
    return int(failed>0)
class RankGapContract(unittest.TestCase):
    def test_cli_contract(self):
        self.assertEqual(exercise(Path(__file__).with_name("ranked_diff.py")), 0)


    def _compare(self, before, after, k=1):
        with tempfile.TemporaryDirectory() as folder:
            a,b=(Path(folder)/name for name in ("before.jsonl","after.jsonl"))
            for path,rows in ((a,before),(b,after)):
                path.write_text("".join(json.dumps(row)+"\n" for row in rows))
            r=subprocess.run([sys.executable,str(Path(__file__).with_name("ranked_diff.py")),str(a),str(b),"--k",str(k),"--json"],capture_output=True,text=True)
            return r.returncode,json.loads(r.stdout)

    def test_new_and_old_schema_same_gap_verdict(self):
        for old,new,expected in (([],[None],0),([None],["doc"],1)):
            outputs=[]
            for source,ranking in (("relevant","retrieved"),("expected","ranked")):
                with self.subTest(schema=ranking,old=old,new=new):
                    def row(items):
                        return {"id":"q","abstain":True,source:[],ranking:items}
                    code,result=self._compare([row(old)],[row(new)])
                    self.assertEqual(code,expected)
                    outputs.append(result)
            self.assertEqual(outputs[0],outputs[1])

    def test_htm_positions_not_compacted(self):
        head={"event":"start"}
        a={"event":"question","id":"q","evidence":["doc"],"ranked":["doc"],"kind":"single_fact"}
        b={**a,"ranked":[None,"doc"]}
        code,result=self._compare([head,a],[head,b],2)
        self.assertEqual(code,0)
        self.assertEqual(result["lower"][0]["lower"],[{"source":"doc","before":1,"after":2}])
        self.assertEqual(result["groups"]["single_fact"]["lower"],1)

    def test_demo_not_a_ci_gate(self):
        script=str(Path(__file__).with_name("ranked_diff.py"))
        demo=subprocess.run([sys.executable,script,"--demo"],capture_output=True,text=True)
        self.assertEqual(demo.returncode,0)
        self.assertIn("1 worse, 1 better",demo.stdout)
        def rows(run):
            return [{"id":key,"relevant":wanted,"retrieved":ranking}
                    for key,(wanted,ranking,abstain,group) in run.items()]
        code,result=self._compare(rows(d.DEMO[0]),rows(d.DEMO[1]),2)
        self.assertEqual(code,1)
        self.assertEqual((result["recall_before"],result["recall_after"]),(0.5,0.5))
        self.assertEqual((len(result["worse"]),len(result["better"])),(1,1))

    def test_unlabeled_recorder_reports_changes_without_gate(self):
        with tempfile.TemporaryDirectory() as folder:
            a,b=(Path(folder)/n for n in ("before.jsonl","after.jsonl"))
            d.record(a, ["q"], lambda _: [None, "old"])
            d.record(b, ["q"], lambda _: ["new", None])
            self.assertEqual(json.loads(a.read_text()), {"id":"q","retrieved":[None,"old"]})
            self.assertEqual(json.loads(b.read_text()), {"id":"q","retrieved":["new",None]})
            code,result=self._compare([json.loads(a.read_text())],[json.loads(b.read_text())],2)
            self.assertEqual(code,0)
            self.assertEqual(result["unlabeled"],1)
            self.assertEqual(result["changed"],[{"id":"q","group":None,"gone":["old"],"new":["new"]}])
            self.assertEqual(result["worse"],[])

if __name__ == "__main__":
    unittest.main()
