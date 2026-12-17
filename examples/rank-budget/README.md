# Why does retrieval look good when useful evidence arrives too late?

Run three independent synthetic controls with Python 3.10+ from the repository root.

```sh
python examples/rank-budget/test_budget.py -v
```

No network, dependencies or model calls. These are metric examples, not measurements of another project's performance.

## Document cutoff

A retriever emits chunks from X, X, Y, A. Only A is relevant. The first three distinct documents include A, but the first three chunks do not. Report document Recall@3 = 1 and chunk-budget Recall@3 = 0. Apply the cutoff at the stage where the actual context limit is enforced. If the prompt builder removes duplicates and refills slots, inspect its final output too.

## Context versus citations

With judged articles A and B and context X, X, A, B, the first relevant article ranks second among unique articles and third among chunks. Reciprocal ranks are 1/2 and 1/3. If only A is cited, context recall is 1 and citation recall is 1/2. Investigate where B was dropped. This does not establish whether the answer needed B.

## Overlapping segments

Gold video segments are 7 and 9. Compare chunks [6,7], [7,8], [9,10] against the same chunks with the last two swapped. All three chunks overlap gold. Binary chunk nDCG@5 is 1 for both rankings. Unique gold coverage after two chunks increases from 1/2 to 1. Add a small-budget control alongside the existing larger cutoffs.

## Run on your own index

[Try the calculator](https://memora.services/rag-retrieval-metrics?utm_source=github&utm_medium=referral&utm_campaign=rank_budget#rank-form) with one parent ID per chunk. Keep duplicates in order. For chunks covering multiple segments, use the Python coverage function directly. Flattening segment lists before slicing changes the budget.

[Save an initial check and rerun after a real change](../reindex/). Keep the same question, labels and cutoff. [Optional field reports](https://github.com/danielfullsite/memora-checks/issues/4) can include just the framework, number of cases, change and aggregate outcome. Keep private inputs local.
