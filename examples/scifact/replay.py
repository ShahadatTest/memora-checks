"""Replay public rankings through framework retrievers, without network or a model."""
import json
from fractions import Fraction
from pathlib import Path
from importlib.metadata import version
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever as LCRetriever
from llama_index.core.retrievers import BaseRetriever as LIRetriever
from llama_index.core.schema import NodeWithScore, TextNode

root = Path(__file__).parent
data = json.loads((root / "ranks.json").read_text())


class LangChainReplay(LCRetriever):
    phase: str

    def _get_relevant_documents(self, query, *, run_manager):
        return [Document(page_content="", metadata={"knowledge_id": key})
                for key in data[query][self.phase]]


class LlamaIndexReplay(LIRetriever):
    def __init__(self, phase):
        super().__init__()
        self.phase = phase

    def _retrieve(self, query_bundle):
        return [NodeWithScore(node=TextNode(id_=key, text=key, metadata={"knowledge_id": key}))
                for key in data[query_bundle.query_str][self.phase]]


def audit(fetch):
    """fetch(phase, query_id) returns ranked stable source IDs."""
    totals = [Fraction(), Fraction()]
    lost, gained = {}, {}
    for q, row in data.items():
        relevant = set(row["relevant"])
        hits = []
        for i, phase in enumerate(("before", "after")):
            ids = fetch(phase, q)
            assert ids == row[phase], (q, phase)
            hits.append(relevant.intersection(ids[:5]))
            totals[i] += Fraction(len(hits[i]), len(relevant))
        a, b = hits
        if a - b:
            lost[q] = sorted(a - b)
        if b - a:
            gained[q] = sorted(b - a)
    assert len(data) == 300
    assert lost == {"768": ["6421792"], "830": ["1897324"]}
    assert gained == {"598": ["25742130"], "1395": ["17717391"]}
    assert all(t / len(data) == Fraction(13067, 18000) for t in totals)
    print([str(t / len(data)) for t in totals], lost, gained)


if __name__ == "__main__":
    lc = {p: LangChainReplay(phase=p) for p in ("before", "after")}
    li = {p: LlamaIndexReplay(p) for p in lc}
    print("langchain-core", version("langchain-core"))
    audit(lambda p, q: [d.metadata["knowledge_id"] for d in lc[p].invoke(q)])
    print("llama-index-core", version("llama-index-core"))
    audit(lambda p, q: [n.node.metadata["knowledge_id"] for n in li[p].retrieve(q)])
