# SPDX-License-Identifier: Apache-2.0
"""Haystack 2: catch the question that lost its source after a document change.

Runs offline with InMemoryDocumentStore and InMemoryBM25Retriever. No model, no API key.
Two indexes are built from the same questions: the reviewed baseline and a candidate
in which one document was rewritten. memora_checks.check names the question that broke.
"""
from importlib.metadata import version

from haystack import Document, Pipeline
from haystack.components.retrievers.in_memory import InMemoryBM25Retriever
from haystack.document_stores.in_memory import InMemoryDocumentStore
from memora_checks import check, collect

# Reviewed questions with the stable source ID each one must retrieve first.
CASES = [
    {"question": "How many days do I have to return an order?", "expected": "returns-v2"},
    {"question": "Where can I download an invoice?", "expected": "billing-v1"},
    {"question": "Do you ship to Canada?", "expected": "shipping-v1"},
]

BASELINE_DOCS = [
    Document(content="Returns: you have 30 days after delivery to return an order.", meta={"source_id": "returns-v2"}),
    Document(content="Invoices: download an invoice from the billing page of your account.", meta={"source_id": "billing-v1"}),
    Document(content="Shipping: we ship to Canada and the United States.", meta={"source_id": "shipping-v1"}),
]

# The candidate rewrote the returns article and dropped the words customers actually use.
CANDIDATE_DOCS = [
    Document(content="Our policy allows sending back purchases within a month of receipt.", meta={"source_id": "returns-v2"}),
    Document(content="Invoices: download an invoice from the billing page of your account.", meta={"source_id": "billing-v1"}),
    Document(content="Shipping: we ship to Canada and the United States.", meta={"source_id": "shipping-v1"}),
]


def build_pipeline(docs):
    store = InMemoryDocumentStore()
    store.write_documents(docs)
    pipeline = Pipeline()
    pipeline.add_component("retriever", InMemoryBM25Retriever(document_store=store, top_k=1))
    return pipeline


def haystack_callback(pipeline):
    """Return the source_id of the first retrieved document, or None when nothing came back."""
    def first_source(question):
        hits = pipeline.run({"retriever": {"query": question}})["retriever"]["documents"]
        return hits[0].meta["source_id"] if hits else None
    return first_source


def main():
    print(f"haystack-ai {version('haystack-ai')} · memora-checks {version('memora-checks')}")
    baseline = collect(CASES, haystack_callback(build_pipeline(BASELINE_DOCS)))
    candidate = collect(CASES, haystack_callback(build_pipeline(CANDIDATE_DOCS)))
    report = check(baseline, candidate, max_regressions=0)
    print(f"accuracy {report.baseline_correct}/{report.total} before, {report.correct}/{report.total} after; "
          f"{report.losses} worse, {report.wins} better")
    for before, after in zip(baseline, candidate):
        if before["actual"] == before["expected"] and after["actual"] != after["expected"]:
            print(f"  WORSE {after['question']}: expected {after['expected']}, got {after['actual']}")
    return 0 if report.passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
