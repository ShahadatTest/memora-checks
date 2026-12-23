# SPDX-License-Identifier: Apache-2.0
import json
import unittest
from memora_dify.policy import evaluate

def row(id, wanted, got, forbidden=None, abstain=False):
    return {"id":id,"relevant":wanted,"retrieved":got,"forbidden":forbidden or [],"abstain":abstain}
def run(old, new, k=2):
    return evaluate(json.dumps(old), json.dumps(new), k)

class PolicyTest(unittest.TestCase):
    def setUp(self):
        self.old = [row("shipping",["policy@2"],["policy@2","faq@1"],["policy@1"]),
                    row("invoice",["billing@1"],["faq@1","terms@1","billing@1"]),
                    row("hours",["hours@1"],["hours@1"])]
        self.bad = [row("shipping",["policy@2"],["policy@1","faq@1","policy@2"],["policy@1"]),
                    row("invoice",["billing@1"],["billing@1","faq@1"]),self.old[2]]
        self.good = [self.old[0],self.bad[1],self.old[2]]
    def test_tied_aggregate_blocks(self):
        value=run(self.old,self.bad)
        self.assertEqual(value["verdict"],"BLOCK")
        self.assertEqual(value["comparison"]["recall_before"],0.6667)
        self.assertEqual(value["comparison"]["recall_after"],0.6667)
        self.assertEqual(value["findings"][0]["missing"],["policy@2"])
        self.assertEqual(value["findings"][0]["forbidden_retrieved"],["policy@1"])
    def test_corrected_pass(self):
        self.assertEqual(run(self.old,self.good)["verdict"],"PASS")
    def test_stale_but_required_found(self):
        newer=[row("shipping",["policy@2"],["policy@2","policy@1"],["policy@1"])]
        self.assertEqual(run(self.old[:1],newer)["verdict"],"BLOCK")
    def test_existing_missing_blocks(self):
        self.assertEqual(run(self.old,self.old)["verdict"],"BLOCK")
    def test_null_only_abstain(self):
        old=[row("unknown",[],[],abstain=True)]
        new=[row("unknown",[],[None,None,"outside"],abstain=True)]
        val=run(old,new)
        self.assertEqual(val["verdict"],"PASS")
        self.assertEqual(val["comparison"]["worse"],[])
    def test_nonnull_abstain(self):
        old=[row("unknown",[],[None],abstain=True)]
        new=[row("unknown",[],[None,"bad@1"],abstain=True)]
        val=run(old,new)
        self.assertEqual(val["verdict"],"BLOCK")
        self.assertEqual(len(val["comparison"]["worse"]),1)
    def test_no_rank_compaction(self):
        old=[row("x",["ok@1"],["ok@1"])]
        new=[row("x",["ok@1"],[None,None,"ok@1"])]
        self.assertEqual(run(old,new)["verdict"],"BLOCK")
    def test_label_changes_invalid(self):
        self.assertEqual(run(self.old[:1],[row("shipping",["policy@1"],["policy@1"])])["verdict"],"INVALID")
    def test_duplicate_id_invalid(self):
        self.assertEqual(run(self.old+self.old[:1], self.old)["verdict"],"INVALID")
    def test_dropped_case_invalid(self):
        self.assertEqual(run(self.old,self.good[:2])["verdict"],"INVALID")
    def test_unlabeled_invalid(self):
        self.assertEqual(run([row("x",[],[])],[row("x",[],[])])["verdict"],"INVALID")
    def test_invalid_json_never_releases(self):
        for bad in ["{", '[{"id":"a","id":"b"}]',"[]", "[NaN]","null"]:
            self.assertFalse(evaluate(bad,bad,2)["allow_release"])
    def test_bad_k(self):
        for k in [True,0,-1,2.1,"2",101]:
            self.assertEqual(run(self.old,self.good,k)["verdict"],"INVALID")
    def test_conflicting_policy(self):
        both=[row("x",["s"],["s"],["s"])]
        self.assertEqual(run(both,both)["verdict"],"INVALID")

if __name__ == "__main__":
    unittest.main()
