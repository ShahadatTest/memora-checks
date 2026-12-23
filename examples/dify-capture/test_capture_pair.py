# SPDX-License-Identifier: Apache-2.0
import copy,json,subprocess,sys,tempfile,unittest
from pathlib import Path
from capture_pair import make_pair, InvalidCapture

HERE=Path(__file__).parent

def read(name):
    return json.loads((HERE/(name+".json")).read_text())

class CaptureTest(unittest.TestCase):
    def setUp(self):
        self.policy=read("policy")
        self.before=read("before")
        self.good=read("corrected")
        self.stale=read("stale")
    def check(self,b,a):
        return make_pair(self.policy,b,a)
    def test_perfect_recall_stale(self):
        d=self.check(self.good,self.stale)
        self.assertEqual(d["decision"]["verdict"],"BLOCK")
        self.assertEqual(d["decision"]["comparison"]["recall_before"],1)
        self.assertEqual(d["decision"]["comparison"]["recall_after"],1)
        self.assertEqual(d["decision"]["findings"][0]["missing"],[])
        self.assertEqual(d["decision"]["findings"][0]["forbidden_retrieved"],["policy@1"])
    def test_same_perfect_recall_pass(self):
        self.assertEqual(self.check(self.good,self.good)["decision"]["verdict"],"PASS")
    def test_regression_equal_aggregate(self):
        d=self.check(self.before,read("regression"))["decision"]
        self.assertEqual([d["comparison"][k] for k in ("recall_before","recall_after")],[.6667,.6667])
        self.assertEqual(d["verdict"],"BLOCK")
    def test_text_removed(self):
        d=self.check(self.before,self.good)
        self.assertNotIn("Synthetic text",json.dumps(d))
        self.assertNotIn("metadata",d["after_json"])
    def test_preserves_null_and_repetitions(self):
        a=copy.deepcopy(self.good); first=a[0]["result"][0]
        a[0]["result"]=[None,first,first,None]
        self.assertEqual(json.loads(self.check(self.good,a)["after_json"])[0]["retrieved"],[None,"policy@2","policy@2",None])
    def test_missing_revision_not_null(self):
        a=copy.deepcopy(self.good);a[0]["result"][0]={"metadata":{"document_id":"stable","url":"https://example.invalid/policy"}}
        with self.assertRaises(InvalidCapture): self.check(self.good,a)
    def test_unapproved_revision(self):
        a=copy.deepcopy(self.good);a[0]["result"][0]["metadata"]["memora_revision_id"]="policy@unknown"
        with self.assertRaises(InvalidCapture): self.check(self.good,a)
    def test_case_mismatch(self):
        with self.assertRaises(InvalidCapture): self.check(self.good,self.good[1:])
    def test_case_duplicate(self):
        with self.assertRaises(InvalidCapture): self.check(self.good,self.good+[self.good[0]])
    def test_candidate_cannot_change_labels(self):
        a=copy.deepcopy(self.good);a[0]["relevant"]=["policy@1"]
        with self.assertRaises(InvalidCapture): self.check(self.good,a)
    def test_invalid_frozen_policy(self):
        self.policy["cases"][0]["forbidden"].append("policy@2")
        with self.assertRaises(InvalidCapture): self.check(self.good,self.good)
    def test_cli_codes_and_invalid_no_output(self):
        call=[sys.executable,str(HERE/"capture_pair.py"),str(HERE/"policy.json"),str(HERE/"corrected.json")]
        for name,code in [("stale",1),("corrected",0)]:
            r=subprocess.run(call+[str(HERE/(name+".json"))],capture_output=True,text=True)
            self.assertEqual(r.returncode,code);self.assertIn("decision",json.loads(r.stdout))
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"bad.json";p.write_text('[{"id":"secret","id":"duplicate"}]')
            r=subprocess.run(call+[str(p)],capture_output=True,text=True)
            self.assertEqual(r.returncode,2);self.assertEqual(r.stdout,"");self.assertNotIn("secret",r.stderr)

if __name__=="__main__": unittest.main()
