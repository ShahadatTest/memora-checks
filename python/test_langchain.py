"""RetrievalRecorder against real LangChain retrievers and chains. No network, no model."""
import asyncio
import json
import tempfile
import unittest
from pathlib import Path

try:
    from langchain_core.documents import Document
    from langchain_core.embeddings import DeterministicFakeEmbedding
    from langchain_core.retrievers import BaseRetriever
    from langchain_core.runnables import RunnableLambda, RunnablePassthrough
    from langchain_core.vectorstores import InMemoryVectorStore
except ImportError as exc:
    raise unittest.SkipTest("langchain-core is not installed") from exc

from memora_checks.__main__ import main
from memora_checks.langchain import RetrievalRecorder


class Fixed(BaseRetriever):
    answers: dict

    def _get_relevant_documents(self, query, *, run_manager):
        return [Document(page_content="text", metadata={"source": s}) for s in self.answers[query]]


class Outer(BaseRetriever):
    inner: BaseRetriever

    def _get_relevant_documents(self, query, *, run_manager):
        step = RunnableLambda(lambda q: q) | self.inner
        return step.invoke(query, config={"callbacks": run_manager.get_child()})[::-1]


class RecorderTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name)

    def rows(self, name="run.jsonl"):
        return [json.loads(line) for line in (self.dir / name).read_text(encoding="utf-8").splitlines()]

    def test_chain_two_versions_and_the_command(self):
        questions = {"refund?": ["returns.md"], "invoice?": ["billing.md"]}
        for name, answers in {
            "before": {"refund?": ["returns.md", "faq.md"], "invoice?": ["faq.md", "home.md"]},
            "after": {"refund?": ["old.md", "faq.md"], "invoice?": ["billing.md", "faq.md"]},
        }.items():
            recorder = RetrievalRecorder(self.dir / f"{name}.jsonl", relevant=questions)
            chain = {"docs": Fixed(answers=answers), "q": RunnablePassthrough()} | RunnableLambda(lambda x: len(x["docs"]))
            for question in questions:
                chain.invoke(question, config={"callbacks": [recorder]})
        self.assertEqual(self.rows("before.jsonl")[0],
                         {"id": "refund?", "relevant": ["returns.md"], "retrieved": ["returns.md", "faq.md"]})
        files = [str(self.dir / "before.jsonl"), str(self.dir / "after.jsonl")]
        self.assertEqual(main([*files, "--k", "2", "--no-telemetry"]), 1)

    def test_only_the_outer_retriever_is_saved(self):
        recorder = RetrievalRecorder(self.dir / "run.jsonl")
        Outer(inner=Fixed(answers={"q": ["a", "b"]})).invoke("q", config={"callbacks": [recorder]})
        self.assertEqual(self.rows(), [{"id": "q", "retrieved": ["b", "a"]}])
        self.assertEqual((recorder._parents, recorder._questions), ({}, {}))

    def test_question_id_batch_async_and_repeats(self):
        recorder = RetrievalRecorder(self.dir / "run.jsonl")
        retriever = Fixed(answers={"rewritten": ["a"], **{str(i): [f"s{i}"] for i in range(40)}})
        retriever.invoke("rewritten", config={"callbacks": [recorder], "metadata": {"question_id": "q1"}})
        retriever.batch([str(i) for i in range(20)], config={"callbacks": [recorder]})

        async def later():
            await asyncio.gather(*(retriever.ainvoke(str(i), config={"callbacks": [recorder]}) for i in range(20, 40)))

        asyncio.run(later())
        rows = {row["id"]: row["retrieved"] for row in self.rows()}
        self.assertEqual(rows, {"q1": ["a"], **{str(i): [f"s{i}"] for i in range(40)}})
        with self.assertRaisesRegex(ValueError, "question_id"):
            retriever.invoke("0", config={"callbacks": [recorder]})
        self.assertEqual(len(self.rows()), 41)

    def test_vector_store_names_the_file_not_the_random_chunk_id(self):
        store = InMemoryVectorStore(DeterministicFakeEmbedding(size=8))
        store.add_documents([Document(page_content="x", metadata={"source": "a.md"})])
        store.as_retriever().invoke("q", config={"callbacks": [RetrievalRecorder(self.dir / "run.jsonl")]})
        self.assertEqual(self.rows()[0]["retrieved"], ["a.md"])
        by_text = RetrievalRecorder(self.dir / "run.jsonl", source_id=lambda d: d.page_content)
        store.as_retriever().invoke("q", config={"callbacks": [by_text]})
        self.assertEqual(self.rows()[0]["retrieved"], ["x"])

    def test_a_document_without_a_name_and_a_failing_retriever(self):
        class Bare(BaseRetriever):
            def _get_relevant_documents(self, query, *, run_manager):
                if query == "down":
                    raise RuntimeError("index is down")
                return [Document(page_content="text")]

        recorder = RetrievalRecorder(self.dir / "run.jsonl")
        with self.assertRaisesRegex(ValueError, "source_id"):
            Bare().invoke("q", config={"callbacks": [recorder]})
        with self.assertRaisesRegex(RuntimeError, "down"):
            Bare().invoke("down", config={"callbacks": [recorder]})
        self.assertEqual((self.rows(), recorder._questions), ([], {}))


if __name__ == "__main__":
    unittest.main()
