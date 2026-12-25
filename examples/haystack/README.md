# Haystack 2: find the question your last document change broke

A Haystack pipeline with `InMemoryDocumentStore` and `InMemoryBM25Retriever` answers three reviewed questions. The candidate index rewrote one article in words customers do not use; the average still looks fine at two out of three, and Memora Checks names the question that lost its source. Offline, no model, no API key.

## Run

Tested on 2026-12-25 with haystack-ai 3.6.0 and memora-checks 0.1.10 on Python 3.13.

```sh
python3 -m venv .venv && . .venv/bin/activate
python -m pip install --only-binary=:all: haystack-ai memora-checks
python examples/haystack/retrieval_regression.py
```

Expected output and exit code 1:

```text
accuracy 3/3 before, 2/3 after; 1 worse, 0 better
  WORSE How many days do I have to return an order?: expected returns-v2, got shipping-v1
```

Restore the original wording of the returns article in `CANDIDATE_DOCS` and the script exits 0.

## Use it on your own pipeline

1. Put a stable `source_id` in each document's `meta` that survives reindexing (a document key plus a revision, not a chunk hash).
2. Keep a reviewed list of questions with the `source_id` each must retrieve first. Five to ten questions are enough to start.
3. `haystack_callback(pipeline)` runs the real pipeline and returns the first hit's `source_id`, or `None` when nothing is retrieved. Point it at your pipeline instead of the synthetic one.
4. Run `collect` on the approved index and save the result as the baseline. After each reindex, embedding or chunking change, run `collect` again and `check(baseline, candidate, max_regressions=0)`.

The comparison looks only at retrieved IDs. It does not judge the generated answer, and BM25 here stands in for whatever retriever you run in production.
