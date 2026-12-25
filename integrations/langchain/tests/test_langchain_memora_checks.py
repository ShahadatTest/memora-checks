"""langchain-memora-checks against real langchain-core retrievers. No network, no model."""
import json
import tempfile
import unittest
from pathlib import Path

from langchain_core.documents import Document
from langchain_core.embeddings import DeterministicFakeEmbedding
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import RunnableLambda, RunnablePassthrough
from langchain_core.vectorstores import InMemoryVectorStore

from langchain_memora_checks import RetrievalRecorder, compare_retrievers, record, report


class Fixed(BaseRetriever):
    answers: dict

    def _get_relevant_documents(self, query, *, run_manager):
        return [Document(page_content="text", metadata={"source": s}) for s in self.answers[query]]


QUESTIONS = {"refund?": ["returns.md"], "invoice?": ["billing.md"]}
BEFORE = Fixed(answers={"refund?": ["returns.md", "faq.md"], "invoice?": ["faq.md", "home.md"]})
AFTER = Fixed(answers={"refund?": ["old.md", "faq.md"], "invoice?": ["billing.md", "faq.md"]})


class PackageTest(unittest.TestCase):
    def test_record_writes_the_ranked_format(self):
        with tempfile.TemporaryDirectory() as folder:
            path = record(BEFORE, QUESTIONS, Path(folder) / "before.jsonl")
            rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(rows[0], {"id": "refund?", "relevant": ["returns.md"], "retrieved": ["returns.md", "faq.md"]})
        self.assertEqual(len(rows), 2)

    def test_record_without_expected_sources_and_through_a_chain(self):
        chain = {"docs": BEFORE, "q": RunnablePassthrough()} | RunnableLambda(lambda x: len(x["docs"]))
        with tempfile.TemporaryDirectory() as folder:
            path = record(chain, ["refund?", "invoice?"], Path(folder) / "run.jsonl", config={"tags": ["t"]})
            rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
        self.assertEqual(rows[1], {"id": "invoice?", "retrieved": ["faq.md", "home.md"]})

    def test_compare_names_the_question_that_lost_its_source(self):
        result = compare_retrievers(BEFORE, AFTER, QUESTIONS, k=2)
        self.assertEqual([case["id"] for case in result["worse"]], ["refund?"])
        self.assertEqual(result["worse"][0]["lost"], [{"source": "returns.md", "before": 1, "after": None}])
        self.assertEqual([case["id"] for case in result["better"]], ["invoice?"])
        self.assertEqual((result["recall_before"], result["recall_after"]), (0.5, 0.5))
        self.assertIn("refund?", report(result))
        self.assertIn("returns.md", report(result))

    def test_same_recall_is_not_a_pass_when_the_first_hit_moves(self):
        before = Fixed(answers={"q": ["a", "b"]})
        after = Fixed(answers={"q": ["b", "a"]})
        result = compare_retrievers(before, after, ["q"], k=1)
        self.assertEqual(result["changed"], [{"id": "q", "group": None, "gone": ["a"], "new": ["b"]}])
        self.assertEqual(result["unlabeled"], 1)

    def test_vector_store_and_custom_source_id(self):
        store = InMemoryVectorStore(DeterministicFakeEmbedding(size=8))
        store.add_documents([Document(page_content="x", metadata={"source": "a.md"})])
        retriever = store.as_retriever()
        result = compare_retrievers(retriever, retriever, {"q": ["a.md"]}, k=1)
        self.assertEqual((result["worse"], result["recall_after"]), ([], 1.0))
        by_text = compare_retrievers(retriever, retriever, {"q": ["x"]}, k=1, source_id=lambda d: d.page_content)
        self.assertEqual(by_text["recall_after"], 1.0)

    def test_recorder_is_the_one_from_memora_checks(self):
        from memora_checks.langchain import RetrievalRecorder as Original
        self.assertIs(RetrievalRecorder, Original)


if __name__ == "__main__":
    unittest.main()
