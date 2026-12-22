# Which questions did my last change break?

You changed the embedding model, the chunking, the reranker or a document. The average looks the same. This script tells you which questions lost their source. One Python 3.10+ file, no install, no account, no network calls.

## Try it on your own retriever

Download [ranked_diff.py](ranked_diff.py) next to your code. Write down a few questions and the source each one should find, and pass a function that returns ranked source IDs.

```python
from ranked_diff import record

cases = {
    "What is the refund window?": ["returns-v2"],
    "Where do I download an invoice?": ["billing"],
}

def retrieve(question):
    return [hit.id for hit in my_index.search(question, limit=10)]  # your code

record("before.jsonl", cases, retrieve)
```

Make your change, save the run again as `after.jsonl`, and compare. Set `--k` to the number of results that reach your model.

```sh
python ranked_diff.py before.jsonl after.jsonl --k 5
```

This is the output for a synthetic case with `--k 2`. The average did not move, and one question broke:

```text
recall@2: 0.5 before, 0.5 after (2 questions)
1 worse, 1 better, 0 mixed, 0 lower
  WORSE refund window?: lost returns-v2 (rank 1 -> rank 3)
```

Exit code 0 means no question got worse, 1 means at least one did, 2 means the files cannot be compared. `lower` lists sources that are still inside `--k` but fell in the ranking. They are shown, and they do not fail the check. Allow a few losses with `--max-lost`, or add `--json` for CI.

## Already have a benchmark log?

Any language works. Write one JSON object per line:

```json
{"id": "q1", "expected": ["returns-v2"], "ranked": ["returns-v2", "faq"]}
```

`evidence` is accepted in place of `expected`, and `kind` in place of `group`. If a line has an `event` field, only `"event": "question"` lines are read. Questions without an expected source are counted as skipped.

Two fields are optional. `"group": "policies"` adds a count per group, so you can see whether one part of your documents was hit. `"abstain": true` marks a question that should return nothing, and it gets worse if a source comes back.

## Limits

It checks source IDs, not the wording of an answer. Keep the questions, the expected sources and `--k` the same in both runs, and use IDs that stay stable when you rebuild the index. The output prints question IDs and source IDs, so keep it private if they are sensitive.

Run the tests with `python -m unittest` in this folder.

---

**En español:** guarda una corrida antes y otra después de tu cambio, y el script te dice qué preguntas perdieron su fuente. No sube nada ni pide cuenta.
