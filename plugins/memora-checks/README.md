# Memora Checks

You change the chunking, the embedding model, the reranker or a document. The average score looks the same, but some questions that worked yesterday now miss their source. This plugin helps you add a check to your own RAG application that names those questions.

## What you can ask

- "Add a retrieval check to this app."
- "Check retrieval on every pull request."
- "Compare these two result files. Which questions broke?"

## What you need

Your application's project, open in Claude, and the open source Python package memora-checks 0.1.6 in that project. The plugin does not contain the package or add it for you. Its page has the instructions: [memora-checks on PyPI](https://pypi.org/project/memora-checks/).

## What it does

| Skill | Result |
| --- | --- |
| `add-retrieval-check` | Finds your search function, agrees on five to ten questions with you, runs them, proves that the check can fail, and writes a GitHub Actions workflow |
| `compare-retrieval-runs` | Compares two files you already have and names each question that lost its source |

It ends with something like this:

```text
1 worse, 0 better, 0 mixed, 0 lower
  WORSE What is the refund window?: lost refunds.md (rank 1 -> not returned)
```

It checks which sources were found, not the wording of the answer. If your sources are whole files, it cannot see that one passage was lost while the rest of the file still ranks.

## What it runs and where data goes

- The plugin holds written instructions only. It has no program of its own.
- `add-retrieval-check` has Claude write three files in your project: a short script that records what your search returns, the list of questions, and the workflow. The script calls your own search function, which may call the services you already use.
- Both skills have Claude run memora-checks on two files on your machine. It makes no network calls.
- Nothing is sent to Memora. There is no account, key or telemetry.
- The workflow runs in your GitHub Actions and sets up your project's dependencies there, memora-checks included. Its log and the files it keeps hold your questions and source names, so anyone can read them in a public repository.

## If something fails

If the files cannot be compared, they usually hold different questions. If nothing looks different after a real change, both versions are probably reading the same index or running the same code.

Questions and problems: [open an issue](https://github.com/danielfullsite/memora-checks/issues). Please leave out private questions and documents.

Apache-2.0.
