# Memora Checks

You change the chunking, the embedding model, the reranker or a document. The average score looks the same, but some questions that worked yesterday now miss their source. This plugin adds a check to your own RAG application that names those questions.

## Install

In Claude Code:

```text
/plugin install memora-checks --marketplace danielfullsite/memora-checks
```

## What you can ask

- "Add a retrieval check to this app."
- "Check retrieval on every pull request."
- "Compare these two result files. Which questions broke?"

## What it does

| Skill | Result |
| --- | --- |
| `add-retrieval-check` | Finds your search function, agrees on five to ten questions with you, runs them, proves that the check can fail, and adds a GitHub Actions workflow |
| `compare-retrieval-runs` | Compares two files you already have and names each question that lost its source |

It ends with something like this:

```text
recall@5: 1.0 before, 0.5 after (2 questions)
1 worse, 0 better, 0 mixed, 0 lower
  WORSE What is the refund window?: lost refunds.md (rank 1 -> not returned)
```

It checks which sources were found, not the wording of the answer.

## What it runs and where data goes

- `add-retrieval-check` writes three files in your repository: `retrieval_check.py`, `retrieval_questions.json` and `.github/workflows/retrieval-check.yml`. It installs [memora-checks](https://pypi.org/project/memora-checks/) 0.1.6 from PyPI in your virtual environment and calls your own search function. Your function may call the services you already use.
- `compare-retrieval-runs` runs a bundled Python script with no dependencies and no network calls.
- Nothing is sent to Memora. There is no account, key, telemetry, hook or background process.
- The workflow runs in your GitHub Actions. Its log and attached files hold your questions and source names, so anyone can read them in a public repository.

## If something fails

Exit code 2 means that the two files cannot be compared, usually because they hold different questions. If nothing looks different after a real change, both versions are probably reading the same index.

Questions and problems: [open an issue](https://github.com/danielfullsite/memora-checks/issues). Please leave out private questions and documents.

Python application needed for `add-retrieval-check`. Apache-2.0.
