---
name: add-retrieval-check
description: Add a retrieval regression check to the user's own RAG or search application. Use when the user wants to know if a change to chunking, embeddings, reranking, prompts or documents makes questions lose their source, or wants that checked on every pull request in GitHub Actions. Not for judging the wording of generated answers.
---

# Add a retrieval check

Goal: the user's own search function answers the same questions before and after a change, and the check names each question that lost its source. It compares retrieved sources only, never the final answer. Tell the user this once.

Work in the user's project. Do not change their application code. Ask before you commit or push.

## 1. Look for memora-checks

The comparison uses memora-checks, an open source Python package that the user adds to their own project. This plugin does not contain it. If the project does not have it, tell the user that it is needed, that its page is linked in this plugin's README, and that version 0.1.6 is the one this skill was tested with. It belongs with the project's development dependencies. You can write steps 2 to 4 while they decide.

## 2. Find the search function

Look for the function that takes a question and returns ranked passages, before the model writes the answer. If several exist, ask which one real users reach. Note:

- which field names the source of a result. Choose one that survives rebuilding the index, such as a file path or a page address. A random chunk ID does not work. If a result also carries its section or heading, use the file and the section together: with file names alone, a lost passage goes unnoticed while the rest of its file still ranks.
- how many results reach the model. This number is called k below.
- what the function needs: an index, a database, a paid service. If a run costs money, say so first.

## 3. Write the questions with the user

Create a file named `retrieval_questions.json` in the project. It maps each question to the list of sources that should be found:

```json
{
  "What is the refund window?": ["refunds.md"],
  "Where do I find an invoice?": ["billing.md"]
}
```

- Prefer questions from their tests, support tickets or logs that they already keep in the project. Otherwise propose five to ten that their documents answer.
- Open the document and read the passage before you name it as the expected source. Never take the expected source from what the search returns today, because that would approve its mistakes.
- Show the list and wait for the user to confirm or correct it.

## 4. Record what the search returns

Write a small script in the language of the application. It reads the questions file, calls their search function the way the application does, taking k from the application's own setting where there is one, so that a change to it is noticed too, and writes one JSON object per line to the output file it is given:

```json
{"id": "What is the refund window?", "expected": ["refunds.md"], "retrieved": ["refunds.md", "billing.md"]}
```

`retrieved` holds the source names in rank order. The script needs nothing but the application and the standard library, so it also runs on a version of the project that does not have memora-checks yet.

Run it once. List every question where no expected source is in the first k results, so that nobody blames the next change for it. If the search returns nearly every document, say that the test is weak and suggest a lower k or more documents.

## 5. Compare two versions

Make a separate temporary checkout of the branch they merge into and copy the script and the questions into it. Run the script in both copies, then run memora-checks on the two output files, the earlier version first, with its k option set to k. The options are written with two dashes: k, max-lost and json.

- Each copy must run its own code. If the application is installed as a package, give each copy its own environment and install the application there from that copy. Otherwise both sides run the same code and the check passes for the wrong reason.
- Each copy must build or read its own index. If both read the same hosted index, nothing will look different: say so and agree on a separate index or collection.

The result is 0 when no question got worse, 1 when at least one did, and 2 when the files cannot be compared.

## 6. Prove that it catches something

Make one temporary change that should hurt retrieval: remove from one document the passage that answers a question. Compare again and confirm that the check fails and names the right question. If it passes, look at why before you go on. Often the file still ranks through its other text, which means that this check cannot see a lost passage: use a finer source name if the application has one, or tell the user about this limit and prove the check with a change that removes the whole source. Then undo the change, remove the output files, caches and the temporary checkout, and confirm that only the new files are left. A check that has never failed is not proven.

## 7. Check every pull request

If they use GitHub, write a workflow named `retrieval-check.yml` in the style of their other workflows. It should:

- run on pull requests, with read access to the contents and nothing more;
- check out the pull request with a history of two commits, so that the first parent of the merge commit is the branch they merge into, and make a second checkout of that parent in the runner's temporary folder;
- copy the script and the questions from the pull request into that second checkout, so that both sides answer the same questions. If a pull request renames the search function, the older side cannot run the new script: that failure is not a lost source, and the user checks that change by hand;
- set up each side in its own environment, from inside its own copy, with the project's usual dependencies. The pull request side includes memora-checks at a fixed version;
- run the script on each side, compare the two files, and end with the result of memora-checks. Save the report to a file and pass on the result afterwards, because sending the output through another program can hide a failure;
- show the report in the job summary, also when the check fails, and keep the two files and the report with the run.

Then tell the user:

- The log and the kept files hold their questions and source names. In a public repository, anyone can read them.
- If the search needs a key, they add it as a repository secret themselves. Pull requests from forks do not receive secrets.
- If they make the check required, the workflow must run on every pull request. GitHub keeps a required check pending when a path filter skips it.
- If results vary between two runs with no change, measure how much, and set the max-lost option of memora-checks just above that.

## 8. Report

Give the user: the files added, which questions already fail today, what step 6 caught, and what is left for them, such as adding a secret or making the check required.
