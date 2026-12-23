---
name: compare-retrieval-runs
description: Compare two saved retrieval runs question by question and name the ones that lost their source. Use when the user has result files or benchmark logs from two versions of a RAG or search system, or asks which questions broke although the average score looks the same.
---

# Compare two retrieval runs

The comparison uses memora-checks, an open source Python package that the user adds to their own project. This plugin does not contain it. If they do not have it, tell them that it is needed, that its page is linked in this plugin's README, and that version 0.1.6 is the one this skill was tested with. It runs on their machine and makes no network calls.

1. Find the two files the user means. Do not choose files with customer data without asking.
2. Look at their format. memora-checks reads one JSON object per line:

   ```json
   {"id": "What is the refund window?", "expected": ["refunds.md"], "retrieved": ["refunds.md", "billing.md"]}
   ```

   `retrieved` is in rank order. If their files are different, write converted copies and leave the originals alone. Leave out `expected` when nobody knows the right source: the report then lists the questions whose results changed, and does not call them worse.
3. Run memora-checks on the two files, the earlier version first. Set its k option to the number of results that reach the model. Its max-lost option allows a few lost questions, and its json option gives data for other tools.
4. Explain the report: which questions got worse and which source each one lost, which got better, and whether the average hid it. Open the documents involved if they are in the project, and suggest a likely cause as a guess, not a fact.

The result is 0 when no question got worse, 1 when at least one did, and 2 when the files cannot be compared.

This compares sources. It does not judge the wording of answers, and a different source is not always a worse one. The user decides whether to ship.
