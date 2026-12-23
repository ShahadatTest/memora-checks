---
name: add-retrieval-check
description: Add a retrieval regression check to the user's own RAG or search application. Use when the user wants to know if a change to chunking, embeddings, reranking, prompts or documents makes questions lose their source, or wants that checked on every pull request in GitHub Actions. Not for judging the wording of generated answers.
---

# Add a retrieval check

Goal: the user's own search function answers the same questions before and after a change, and the check names each question that lost its source. It compares retrieved sources only, never the final answer. Tell the user this once.

Work in the user's repository. Do not change their application code. Ask before you commit, push or install anything outside a virtual environment.

## 1. Find the search function

Look for the function that takes a question and returns ranked passages, before the model writes the answer. If several exist, ask which one real users reach. Note:

- what a result looks like, and which field names the source. Choose one that survives rebuilding the index, such as a file path or URL. A random chunk ID does not work.
- how many results reach the model. That number is `--k`.
- what it needs to run: an index, a database, an API key. If it needs a paid API, say so before you run it.

If the function is not Python, use the `compare-retrieval-runs` skill with files written by their own code.

## 2. Write the questions with the user

Create `retrieval_questions.json` in the repository root, in the format of [assets/retrieval_questions.json](assets/retrieval_questions.json): each question with a list of the sources that should be found.

- Prefer questions from their tests, support tickets or logs that they already keep in the repository. Otherwise propose five to ten that their documents answer.
- Open the document and read the passage before you name it as the expected source. Never take the expected source from what the search returns today, because that would approve its mistakes.
- Show the list and wait for the user to confirm or correct it.

## 3. Connect it

Copy [assets/retrieval_check.py](assets/retrieval_check.py) to the repository root. Change the import and the body of `retrieve`, so that it calls their function the way the application does, with the same number of results, and returns the source names in rank order. That number is also `--k`.

## 4. Run it on their machine

In a virtual environment that has the application's dependencies:

```sh
python -m pip install memora-checks==0.1.6
python retrieval_check.py now.jsonl
memora-checks now.jsonl now.jsonl --k 5
```

Use their real `--k`. This compares the run with itself, so nothing changes yet: it proves that the script works and shows today's recall. The report does not name questions that already fail. Find them in `now.jsonl`, where no `expected` source is in the first `--k` of `retrieved`, and list them, so that nobody blames the next change for them. If the search returns nearly every document, say that the test is weak and suggest a lower `--k` or more documents.

To compare a change, run the script once in each version of the code. From the branch with the change:

```sh
git worktree add --detach ../before main
cp retrieval_check.py retrieval_questions.json ../before/
(cd ../before && python retrieval_check.py "$OLDPWD/before.jsonl")
python retrieval_check.py after.jsonl
memora-checks before.jsonl after.jsonl --k 5
git worktree remove --force ../before
```

If the application is installed as a package, use a second virtual environment and install it from inside `../before`. Otherwise both sides run the same code and the check passes for the wrong reason. Each version must also build or read its own index. If both read the same hosted index, nothing will look different: say so and agree on a separate index or collection.

Exit code 0 means no question got worse, 1 means at least one did, and 2 means the files cannot be compared.

## 5. Prove that it catches something

Make one temporary change that should hurt retrieval: remove from one document the passage that answers a question. Run both sides and confirm that the check fails and names the right question. Undo the change, delete the `.jsonl` files, and confirm with `git status` that only the new files are left. A check that has never failed is not proven.

## 6. Check every pull request

If they use GitHub, copy [assets/retrieval-check.yml](assets/retrieval-check.yml) to `.github/workflows/`. Then adjust it:

- the install line, if they do not use `requirements.txt`;
- the Python version and `--k`;
- `paths`, if they want it to run only when retrieval, documents, dependencies or the check's own files change. Leave it off if the check will be required, because GitHub keeps a required check pending when `paths` skips the workflow;
- `env` on the first step for each key they need, read from a repository secret. Pull requests from forks do not receive secrets.

Warn them that the log and the attached files hold their questions and source names. In a public repository, anyone can read them.

If results vary between two runs with no change, measure it and set `--max-lost` just above that.

## 7. Report

Give the user: the files added, today's recall and which questions already fail, what the test in step 5 caught, and the one thing left for them, such as adding a secret or making the check required in the branch rules.
