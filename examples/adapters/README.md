# Adapters: collect the first hit from your vector store

Each adapter is one function that turns a store into the callback `memora_checks.collect` expects: question in, first hit's source ID out, `None` when nothing is retrieved. Put a stable `source_id` (document key plus revision) in the payload or metadata when you index, and the same reviewed questions work before and after any change.

| Store | File | Demo |
|---|---|---|
| Qdrant | [`qdrant_adapter.py`](qdrant_adapter.py) | `python qdrant_adapter.py` on an in-memory client |
| Chroma | [`chroma_adapter.py`](chroma_adapter.py) | `python chroma_adapter.py` on an ephemeral client |
| Haystack 2 | [`../haystack/`](../haystack/) | BM25 pipeline |
| LangChain, LlamaIndex | [`../framework_retrieval.py`](../framework_retrieval.py) | retriever callbacks |

Demos run offline with a toy embedding (no model download, no server, no API key). The candidate index rewrote the shipping article so that it now mentions returns; the returns question starts hitting the wrong document, accuracy drops from 3/3 to 2/3, and the output names it:

```text
accuracy 3/3 before, 2/3 after; 1 worse, 0 better
  WORSE How many days do I have to return an order?: expected returns-v2, got shipping-v1
```

Verified on 2026-12-25 with qdrant-client 1.21.0, chromadb 1.5.9 and memora-checks 0.1.10 on Python 3.13.

```sh
python -m pip install memora-checks qdrant-client   # or chromadb
python examples/adapters/qdrant_adapter.py          # exit 1: one regression
```

## Use with your own data

```python
from memora_checks import check, collect
from qdrant_adapter import qdrant_callback   # or chroma_callback

cases = [{"question": "...", "expected": "doc-key:rev"}, ...]   # 5 to 10 reviewed questions
baseline = collect(cases, qdrant_callback(client, "kb", embed))  # on the approved index
# ... change the index, embeddings or documents ...
candidate = collect(cases, qdrant_callback(client, "kb", embed))
report = check(baseline, candidate, max_regressions=0)
raise SystemExit(0 if report.passed else 1)
```

Save `baseline` as JSON next to your evaluation data and compare it from the CLI or CI with `memora-checks baseline.json candidate.json --max-regressions 0`.

Want one for pgvector, Weaviate, Pinecone, Milvus or Elasticsearch? Copy either file, change the query call, and open a pull request; the issue list has them tagged `good first issue`.
