# Memora Checks

You change the chunking, the embedding model, the reranker or a document. The average score looks the same, but some questions that worked yesterday now miss their source. This plugin has Claude write a check for your own RAG application that names those questions.

## Network and installs, in one place

- The plugin is written instructions only: no program, hook, command or MCP server. Claude is told not to run anything, not to install anything and not to commit or push.
- It does not install software. It names memora-checks 0.1.8, an open source Apache-2.0 Python package from the same publisher on PyPI, asks whether you want to use it, and stops if you say no. You add it to your own dependencies.
- It sends nothing to Memora and fetches no instructions from any server. memora-checks compares two local files and makes no network call; its optional metrics module is locked at release (`RELEASE_ENABLED = False`) and no setting can enable it.
- The only files it writes are in your project folder, for you to review: a script, a list of questions and a GitHub Actions workflow that runs only after you commit it, with `contents: read` and nothing more.
- It uses no credential from your machine and changes nothing outside your project.

## What you can ask

- "Add a retrieval check to this app."
- "Check retrieval on every pull request."
- "Compare these two result files. Which questions broke?"

## What you need

Your application's project, open in Claude, and the open source Python package memora-checks 0.1.8, also from Memora, in that project. The plugin does not contain the package or add it for you. Its page has the instructions: [memora-checks on PyPI](https://pypi.org/project/memora-checks/).

## What it does

| Skill | Result |
| --- | --- |
| `add-retrieval-check` | Finds your search function, agrees on five to ten questions with you, and writes the script and a GitHub Actions workflow for you to run |
| `compare-retrieval-runs` | Prepares two files you already have for the comparison and explains the report |

The report from memora-checks looks like this:

```text
1 worse, 0 better, 0 mixed, 0 lower
  WORSE What is the refund window?: lost refunds.md (rank 1 -> not returned)
```

It checks which sources were found, not the wording of the answer. If your sources are whole files, it cannot see that one passage was lost while the rest of the file still ranks.

## What it runs and where data goes

- The plugin holds written instructions only. It has no program of its own, and it asks Claude not to run anything: Claude reads your project and writes files, and you run them.
- `add-retrieval-check` has Claude write three files in your project: a short script that records what your search returns, the list of questions, and the workflow. The script calls your own search function, which may call the services you already use.
- memora-checks compares two files on your machine or in your workflow. It makes no network calls.
- Nothing from your project is sent to Memora, and there is no account or key.
- The workflow runs in your GitHub Actions after you commit it, and sets up your project's dependencies there, memora-checks included. Its log and the files it keeps hold your questions and source names, so anyone can read them in a public repository.

The [privacy policy](https://github.com/danielfullsite/memora-checks/blob/main/plugins/memora-checks/PRIVACY.md) has the details.

## If something fails

If the files cannot be compared, they usually hold different questions. If nothing looks different after a real change, both versions are probably reading the same index or running the same code.

Questions and problems: [open an issue](https://github.com/danielfullsite/memora-checks/issues). Please leave out private questions and documents.

Apache-2.0.
