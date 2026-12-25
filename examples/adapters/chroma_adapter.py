# SPDX-License-Identifier: Apache-2.0
"""Chroma adapter: run reviewed questions against a collection and collect the first hit's source ID.

Usage in your code:

    from chroma_adapter import chroma_callback
    baseline = collect(cases, chroma_callback(collection, metadata_key="source_id"))

The collection's own embedding function is used, so the adapter sees exactly what your
application retrieves. It returns the metadata field of the top hit, or None when nothing
comes back. Run this file directly for an offline demo on an ephemeral Chroma client with a
toy embedding function (no model download, no server, no API key).
"""
from memora_checks import check, collect


def chroma_callback(collection, metadata_key="source_id", where=None):
    def first_source(question):
        result = collection.query(query_texts=[question], n_results=1, where=where, include=["metadatas"])
        metadatas = result["metadatas"][0] if result["metadatas"] else []
        return metadatas[0].get(metadata_key) if metadatas else None
    return first_source


def _demo():
    import chromadb
    from chromadb.utils.embedding_functions import EmbeddingFunction

    vocab = ["return", "days", "invoice", "billing", "ship", "canada"]

    class Toy(EmbeddingFunction):
        def __init__(self):
            pass

        def __call__(self, texts):
            out = []
            for t in texts:
                v = [float(w in t.lower()) for w in vocab]
                out.append(v if any(v) else [1e-6] * len(vocab))
            return out

        def name(self):
            return "toy"

    def build(client, name, texts):
        col = client.create_collection(name, embedding_function=Toy(), metadata={"hnsw:space": "cosine"})
        col.add(ids=list(texts), documents=list(texts.values()), metadatas=[{"source_id": sid} for sid in texts])
        return col

    cases = [
        {"question": "How many days do I have to return an order?", "expected": "returns-v2"},
        {"question": "Where can I download an invoice?", "expected": "billing-v1"},
        {"question": "Do you ship to Canada?", "expected": "shipping-v1"},
    ]
    client = chromadb.EphemeralClient()
    base = build(client, "kb-baseline", {"returns-v2": "Returns: you have 30 days after delivery to return an order.",
                                         "billing-v1": "Invoices: download an invoice from the billing page.",
                                         "shipping-v1": "Shipping: we ship to Canada and the United States."})
    cand = build(client, "kb-candidate", {"returns-v2": "Our policy allows sending back purchases within a month of receipt.",
                                          "billing-v1": "Invoices: download an invoice from the billing page.",
                                          "shipping-v1": "Shipping: we ship to Canada in 3 days; return shipping is free."})
    baseline = collect(cases, chroma_callback(base))
    candidate = collect(cases, chroma_callback(cand))
    report = check(baseline, candidate, max_regressions=0)
    print(f"accuracy {report.baseline_correct}/{report.total} before, {report.correct}/{report.total} after; "
          f"{report.losses} worse, {report.wins} better")
    for b, a in zip(baseline, candidate):
        if b["actual"] == b["expected"] and a["actual"] != a["expected"]:
            print(f"  WORSE {a['question']}: expected {a['expected']}, got {a['actual']}")
    return 0 if report.passed else 1


if __name__ == "__main__":
    raise SystemExit(_demo())
