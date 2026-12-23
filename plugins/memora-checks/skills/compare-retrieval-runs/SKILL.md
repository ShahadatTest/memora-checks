---
name: compare-retrieval-runs
description: Compare two saved retrieval runs question by question and name the ones that lost their source. Use when the user has result files or benchmark logs from two versions of a RAG or search system, or asks which questions broke although the average score looks the same.
---

# Compare two retrieval runs

The script runs on the user's machine with Python 3.10 or later. It has no dependencies and makes no network calls.

1. Find the two files the user means. Do not choose files with customer data without asking.
2. Look at their format. The script reads one JSON object per line:

   ```json
   {"id": "What is the refund window?", "expected": ["refunds.md"], "retrieved": ["refunds.md", "billing.md"]}
   ```

   `retrieved` is in rank order. If their files are different, write a small converter to new files and leave the originals alone. Leave out `expected` when nobody knows the right source: the script then lists the questions whose results changed, and does not call them worse.
3. Set `--k` to the number of results that reach the model, and run:

   ```sh
   python3 scripts/ranked_diff.py before.jsonl after.jsonl --k 5
   ```

   Run it from this skill's folder, or use the full path to the script.
4. Explain the result: which questions got worse and which source each one lost, which got better, and whether the average hid it. Open the documents involved if they are in the repository, and suggest a likely cause as a guess, not a fact.

Exit code 0 means no question got worse, 1 means at least one did, and 2 means the files cannot be compared. `--max-lost N` allows a few, and `--json` prints data for other tools.

This compares sources. It does not judge the wording of answers, and a different source is not always a worse one. The user decides whether to ship.
