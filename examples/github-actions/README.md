# Check retrieval on every pull request

Your build tells you when a test breaks. This tells you when a change to the chunking, the embedding model, the reranker or a document makes a question lose its source.

On each pull request, the workflow asks your questions to the target branch and to the change, then names the ones that got worse. You do not need to save a baseline. It runs in your own GitHub Actions, with no Memora account.

## Set it up

1. Copy [retrieval-check.yml](retrieval-check.yml) to `.github/workflows/`.
2. Copy [retrieval_check.py](retrieval_check.py) to the root of your repository and change the import to your own search function.
3. Copy [retrieval_questions.json](retrieval_questions.json) next to it. Write five to ten real questions and the source each one should find.
4. Set `--k` in the workflow to the number of results that reach your model.
5. Open a pull request. The first one also compares both sides, because the workflow copies your questions to the target branch.

Try it on your machine first: `python -m pip install memora-checks`, then `python retrieval_check.py before.jsonl`.

## What you see

```text
recall@5: 1.0 before, 0.5 after (2 questions)
1 worse, 0 better, 0 mixed, 0 lower
  WORSE What is the refund window?: lost refunds.md (rank 1 -> not returned)
```

The check fails when a question loses its source. Both runs and the report stay attached to the workflow run for 30 days, so you can see later what you knew when you merged. To block the merge, make the check required in your branch rules. If you do, leave `paths` off: GitHub keeps a required check pending when `paths` skips the workflow.

## Put the result in your README

Once the workflow runs, this badge shows green while every question keeps its source and red the moment one loses it. Replace `OWNER/REPO`:

```markdown
[![retrieval regressions](https://img.shields.io/github/actions/workflow/status/OWNER/REPO/retrieval-check.yml?label=retrieval%20regressions)](https://github.com/OWNER/REPO/actions/workflows/retrieval-check.yml)
```

It is the standard workflow-status badge with a label, so it needs no service and no token. If you use the [Memora release gate action](https://github.com/danielfullsite/memora-action) instead of the Python step, it prints this snippet in the job summary and can also write a badge with the regression count.

## Before you rely on it

- **Each side needs its own index.** The script runs once in each copy of the code. If both copies read the same hosted index, nothing will look different. Build a small index inside `retrieval_check.py`, or give each run its own collection.
- **Keys:** if your embeddings need an API key, add it as a repository secret and pass it with `env` to the first step. Pull requests from forks do not receive secrets.
- **Not `requirements.txt`?** Change the install line to match your project.
- **Results that vary between runs:** run it twice without a change first. Allow a few with `--max-lost`.
- **Privacy:** the log and the attached files hold your questions and source names. In a public repository, anyone can read them.

It checks which sources were retrieved, not the wording of the answer.

**En español:** en cada pull request hace tus mismas preguntas antes y después del cambio, y te dice cuáles perdieron su fuente. No necesitas guardar una corrida ni tener cuenta.
