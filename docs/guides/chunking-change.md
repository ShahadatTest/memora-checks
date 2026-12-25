# Test retrieval after changing chunking

**Symptom.** You changed chunk size, overlap, or moved from fixed to semantic chunking. Benchmarks you read said it should help. Some questions now retrieve a chunk from the right document that no longer contains the answer, or a chunk from the wrong document.

**Why the average did not warn you.** Chunking changes which text each vector represents, so it changes which questions are answerable at all before retrieval runs. A question that needed a sentence that now sits on a chunk boundary can fail while the rest improve. The average sums both.

**Procedure.** Chunking changes the chunk IDs, so the comparison has to be at the document level:

1. Label each question with the stable ID of the source document (`doc-key:revision`), not a chunk ID.
2. Record the document ID of the first retrieved chunk per question as `baseline.json`, with the current chunking. Map chunk to document in your callback: the adapters' `payload_key` / `metadata_key` take any metadata field you store.
3. Re-chunk and re-embed into a separate collection.
4. Record `candidate.json` against the new collection, same questions, same order.
5. Compare:

   ```sh
   memora-checks baseline.json candidate.json --max-regressions 0
   ```

   For the top-k view, record the ranked lists and use the [ranked comparison](../../examples/ranked/) with `--k`; its `--format csv` gives one row per question with the rank of the first relevant document before and after.

**Reading the result.** A regression where the new first chunk is from the right document but the wrong passage is a chunk-boundary problem: look at the overlap. One where it is from a different document is a ranking problem: the new chunks changed the similarity landscape.

**Scope.** Retrieval only. Whether the retrieved chunk is enough for the model to answer is a separate question, and this check does not answer it.
