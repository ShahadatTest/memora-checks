---
name: add-retrieval-check
description: Write a retrieval regression check for the user's own RAG or search application. Use when the user wants to know if a change to chunking, embeddings, reranking, prompts or documents makes questions lose their source, or wants that checked on every pull request in GitHub Actions. Not for judging the wording of generated answers.
---

# Write a retrieval check

Goal: the user's own search function answers the same questions before and after a change, and the check names each question that lost its source. It compares retrieved sources only, never the final answer. Tell the user this once.

You read the project and write files. The user runs everything: do not run the script, the application or memora-checks yourself. Do not change the application's code. Do not commit or push.

## 1. Tell the user what the check uses

The comparison is done by memora-checks, an open source Python package from the maker of this plugin. The plugin does not contain it. Ask if the user wants to use it, and stop here if they do not. If they do, they add version 0.1.8 to the project's development dependencies themselves. Its page is linked in this plugin's README.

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

- Propose five to ten questions that their documents answer. Use questions from their tests, support tickets or logs only if the user points you to them, and leave out names and other personal details.
- Open the document and read the passage before you name it as the expected source. Never take the expected source from what the search returns today, because that would approve its mistakes.
- Show the list and wait for the user to confirm or correct it.

## 4. Write the script

Write a small script in the language of the application, in the project's root folder. It reads the questions file, calls their search function the way the application does, and writes one JSON object per line to the output file it is given:

```json
{"id": "What is the refund window?", "expected": ["refunds.md"], "retrieved": ["refunds.md", "billing.md"]}
```

`retrieved` holds the source names in rank order, each one once. Take k from the application's own setting where there is one, so that a change to it is noticed too. Otherwise write the number in the script and tell the user to change it when the application's number changes. The script needs nothing but the application and the standard library, so it also runs on a version of the project that does not have memora-checks yet.

Show the user the script and how to run it, and ask them to run it once and share the output. From that output, list every question where no expected source is in the first k results, so that nobody blames the next change for it. If the search returns nearly every document, say that the test is weak and suggest a lower k or more documents.

## 5. Write the workflow

If they use GitHub, write a workflow named `retrieval-check.yml` in the style of their other workflows. GitHub runs it after the user commits it. It should:

- run on pull requests, with read access to the contents and nothing more;
- check out the pull request with a history of two commits, so that the first parent of the merge commit is the branch they merge into, and make a second checkout of that parent in the runner's temporary folder;
- copy the script and the questions from the pull request into that second checkout, so that both sides answer the same questions;
- set up each side in its own environment, from inside its own copy, with the project's usual dependencies. If the application is itself a package, each side must use its own copy of it: otherwise both sides run the same code and the check passes for the wrong reason. The pull request side includes memora-checks at a fixed version;
- run the script on each side, then memora-checks on the two output files, the earlier version first. Two of its options take a number and are written with two dashes: k and max-lost. Set k to the larger number if the two versions use different ones;
- save the report to a file and pass on the result of memora-checks afterwards, because sending the output through another program can hide a failure. The result is 0 when no question got worse, 1 when at least one did, and 2 when the files cannot be compared;
- show the report in the job summary, also when the check fails, and keep the two output files and the report with the run.

If they do not use GitHub, write down the same steps for them to run with their own tools.

## 6. Prove that it catches something

Ask the user to open a pull request with the new files. The check should pass, unless that pull request also changes the search.

Then suggest a temporary draft pull request that removes one source which a question needs. The check must fail and name that question. If it passes, look at why: often the source is a whole file that still ranks through its other text, which means that this check cannot see a lost passage. Tell the user about that limit. They close the draft afterwards. A check that has never failed is not proven.

## 7. Report

Tell the user which files you wrote, which questions already fail today, and what is left for them. Include what applies:

- The log and the kept files hold their questions and source names. In a public repository, anyone can read them.
- Each side must build or read its own index. If both read the same hosted index, nothing will look different: agree on a separate index or collection.
- If the search needs a key, they add it as a repository secret themselves. Pull requests from forks do not receive secrets.
- If they make the check required, the workflow must run on every pull request. GitHub keeps a required check pending when a path filter skips it.
- If a pull request renames the search function, the older side cannot run the new script. That failure is not a lost source, and they check that change by hand.
- If results vary between two runs with no change, measure how much, and set max-lost just above that.
