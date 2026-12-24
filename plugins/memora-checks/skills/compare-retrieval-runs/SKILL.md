---
name: compare-retrieval-runs
description: Prepare two saved retrieval runs for a comparison and explain which questions lost their source. Use when the user has result files or benchmark logs from two versions of a RAG or search system, or asks which questions broke although the average score looks the same.
---

# Compare two retrieval runs

You read files, write converted copies and explain the report. The user runs the comparison: do not run memora-checks yourself.

The comparison is done by memora-checks, an open source Python package from the maker of this plugin. The plugin does not contain it. Ask if the user wants to use it, and stop here if they do not. If they do, they add version 0.1.8 to the project themselves. Its page is linked in this plugin's README. It runs on their machine and makes no network calls.

1. Ask which two files to compare, if the user has not said. If they may hold customer data, say so before you open them.
2. Look at the first lines of each file. memora-checks reads one JSON object per line:

   ```json
   {"id": "What is the refund window?", "expected": ["refunds.md"], "retrieved": ["refunds.md", "billing.md"]}
   ```

   `retrieved` is in rank order. If their files are different, write converted copies and leave the originals alone. For long files, write a small converter for the user to run. Leave out `expected` when nobody knows the right source: the report then lists the questions whose results changed, and does not call them worse.
3. Give the user the command: memora-checks, the earlier file, the later file, and the option k, written with two dashes, set to the number of results that reach the model. Ask for that number if you do not know it. The option max-lost, also with a number, allows a few lost questions. Ask them to share the report.
4. Explain the report: which questions got worse and which source each one lost, and whether the average hid it. The report only counts the questions that got better: find them in the two files. Open the documents involved if they are in the project, and suggest a likely cause as a guess, not a fact.

The result is 0 when no question got worse, 1 when at least one did, and 2 when the files cannot be compared.

This compares sources. It does not judge the wording of answers, and a different source is not always a worse one. The user decides whether to ship.
