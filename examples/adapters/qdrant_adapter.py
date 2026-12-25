# SPDX-License-Identifier: Apache-2.0
"""Qdrant adapter: run reviewed questions against a collection and collect the first hit's source ID.

Usage in your code:

    from qdrant_adapter import qdrant_callback
    baseline = collect(cases, qdrant_callback(client, "kb", embed, payload_key="source_id"))

`embed(text) -> list[float]` is whatever produced the vectors in the collection. The adapter
returns the payload field of the top hit, or None when the search returns nothing, which
memora_checks treats as an abstention. Run this file directly for an offline demo on an
in-memory Qdrant with a toy embedding (no model, no server, no API key).
"""
from memora_checks import check, collect


def qdrant_callback(client, collection, embed, payload_key="source_id", query_filter=None):
    def first_source(question):
        points = client.query_points(collection, query=embed(question), limit=1, query_filter=query_filter).points
        return points[0].payload.get(payload_key) if points else None
    return first_source


def _demo():
    from qdrant_client import QdrantClient, models

    vocab = ["return", "days", "invoice", "billing", "ship", "canada"]

    def embed(text):
        words = text.lower()
        v = [float(w in words) for w in vocab]
        return v if any(v) else [1e-6] * len(vocab)

    def build(client, name, texts):
        client.create_collection(name, vectors_config=models.VectorParams(size=len(vocab), distance=models.Distance.COSINE))
        client.upsert(name, points=[models.PointStruct(id=i, vector=embed(t), payload={"source_id": sid})
                                    for i, (sid, t) in enumerate(texts.items(), 1)])

    cases = [
        {"question": "How many days do I have to return an order?", "expected": "returns-v2"},
        {"question": "Where can I download an invoice?", "expected": "billing-v1"},
        {"question": "Do you ship to Canada?", "expected": "shipping-v1"},
    ]
    client = QdrantClient(":memory:")
    build(client, "baseline", {"returns-v2": "Returns: you have 30 days after delivery to return an order.",
                               "billing-v1": "Invoices: download an invoice from the billing page.",
                               "shipping-v1": "Shipping: we ship to Canada and the United States."})
    build(client, "candidate", {"returns-v2": "Our policy allows sending back purchases within a month of receipt.",
                                "billing-v1": "Invoices: download an invoice from the billing page.",
                                "shipping-v1": "Shipping: we ship to Canada in 3 days; return shipping is free."})
    baseline = collect(cases, qdrant_callback(client, "baseline", embed))
    candidate = collect(cases, qdrant_callback(client, "candidate", embed))
    report = check(baseline, candidate, max_regressions=0)
    print(f"accuracy {report.baseline_correct}/{report.total} before, {report.correct}/{report.total} after; "
          f"{report.losses} worse, {report.wins} better")
    for b, a in zip(baseline, candidate):
        if b["actual"] == b["expected"] and a["actual"] != a["expected"]:
            print(f"  WORSE {a['question']}: expected {a['expected']}, got {a['actual']}")
    return 0 if report.passed else 1


if __name__ == "__main__":
    raise SystemExit(_demo())
