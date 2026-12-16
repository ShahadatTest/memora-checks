# Memora Checks — retrieval regression testing for AI applications

**Catch retrieval regressions that averages hide.**

Test your AI agent's memory and retrieval behavior before you ship changes.

Memora Checks is a standalone, local evaluation SDK and CLI for developers building RAG systems, AI assistants, support agents and knowledge-base search. It compares retrieval behavior on the same labeled questions across releases.

Why compare pairs? An aggregate accuracy score can stay unchanged even while a previously correct result becomes wrong.

## Memora AI Knowledge Challenge

**Can your AI knowledge survive an update?**

Take the free challenge with your own RAG application, knowledge assistant, or support agent. The goal is not a higher average score: it is to verify that a previously correct retrieval still works after a knowledge change.

1. Reproduce the synthetic example below locally (no account or model API required for the file comparison).
2. Select a handful of authorized, representative questions from your application and record the expected stable document IDs or abstention.
3. Compare a reviewed baseline with a candidate after a document, policy, retriever, or index update. Keep labels and question order fixed.
4. Investigate any new misses, fix the candidate, and rerun the same cases. Repeat on your next knowledge update.
5. Optionally [share your sanitized aggregate results in the Challenge support thread](https://github.com/danielfullsite/memora-checks/issues/4): framework, number of labeled cases, baseline/candidate totals, new regressions, fixes, and whether you reran. Do not include questions, documents, credentials, user information, private repository links, or raw outputs. Feedback is voluntary and public.

A result of zero regressions is equally useful; there is no prize, leaderboard, or requirement to find a failure. This challenge is about paired retrieval checks, not evaluating generated answers, guaranteeing production reliability, or comparing different teams' accuracy. The synthetic example is reproducible, but is not an independent benchmark. The standalone SDK and CLI are Apache-2.0; proprietary Memora Core and Cloud are not included.

**Update knowledge. Detect regressions. Ship with confidence.**

## Reproduce a regression in minutes (free, local)

No Memora account, hosted backend, model API or runtime dependency is required for local checks. Choose Node.js 20+ or Python 3.10+ in a fresh project or environment.

```sh
npm install --save-dev --ignore-scripts memora-checks@0.1.3
```

Or, in an active Python virtual environment:

```sh
python -m pip install memora-checks==0.1.3
```

Registry pages: [npm](https://www.npmjs.com/package/memora-checks) · [PyPI](https://pypi.org/project/memora-checks/).

Save these three synthetic cases as `baseline.json`:

```json
[
  {"question":"What is the return window?","expected":"returns-v2","actual":"returns-v2"},
  {"question":"How do I download an invoice?","expected":"billing-v1","actual":"billing-v1"},
  {"question":"Is there a holiday exception?","expected":null,"actual":"returns-v1"}
]
```

Save the candidate as `candidate.json`:

```json
[
  {"question":"What is the return window?","expected":"returns-v2","actual":"returns-v1"},
  {"question":"How do I download an invoice?","expected":"billing-v1","actual":"billing-v1"},
  {"question":"Is there a holiday exception?","expected":null,"actual":null}
]
```

Run the installed CLI in the directory containing both files:

```sh
./node_modules/.bin/memora-check baseline.json candidate.json --max-regressions 0 --json
```

```sh
python -m memora_checks baseline.json candidate.json --max-regressions 0 --json
```

Expected result: baseline 2/3, candidate 2/3, one fix, one regression, exit code 1. Now correct the candidate's first actual ID to `returns-v2`. The same check returns 3/3, zero regressions, exit code 0. Both CLI behaviors were reproduced locally with these synthetic inputs. This is an illustrative regression test, not a production accuracy benchmark.

## Try your own application

1. Choose a handful of representative, authorized questions and expected stable document IDs.
2. Capture outputs from a reviewed baseline and the proposed version, keeping question order and expectations fixed.
3. Compare locally. Investigate new misses and regenerate the candidate after fixing the retriever.

Do not commit actual customer data or evaluation records to this public repository. Your own retrieval callback may make external requests; the local file comparison does not require any.

- [JavaScript SDK and CLI](javascript/README.md)
- [Python SDK and CLI](python/README.md)
- [Standalone GitHub Action](https://github.com/danielfullsite/memora-action)

**Release 0.1.3:** npm and PyPI list the standalone packages. GitHub Marketplace listing is not confirmed. The published release supports local paired retrieval evaluation; this does not certify agent performance in production.

Memora Checks is licensed under Apache-2.0. Memora Core and Cloud are proprietary and are not part of this public distribution. The local check tests retrieved IDs and abstention, not generated-answer quality, general AI safety or policy correctness.

## Feedback

If you try this on your own application, [open an issue](https://github.com/danielfullsite/memora-checks/issues/new) with your framework, whether the first check ran, and what could be easier. Please share only sanitized aggregate results; never include questions, source documents or credentials.
