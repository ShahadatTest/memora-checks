# Memora Benchmark Lab

**What broke when your AI changed?** We check which sources disappear after a change and what happens when an agent gets the right record but gives the wrong answer. Each study includes the data and code to verify its findings.

| Release question | Evidence | Try offline |
| --- | --- | --- |
| [03 · Same source, wrong answer](03-same-source/) | 24 retail attempts and 26 comparable airline replies | [Cancellation case and checker](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/lab/03-same-source/memora-lab-03.zip) |
| [02 · Will 20 questions catch a regression?](02-smoke-tests/) | 300 LanceDB questions and 3,672 BEIR queries | [Sample size calculator](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/lab/02-smoke-tests/memora-lab-02.zip) |
| [01 · Will a deeper search recover lost hits?](01-retrieval-depth/) | Four changes across five BEIR datasets | [Retrieval explorer](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/lab/01-retrieval-depth/memora-lab-01.zip) |

All three interactive demos run offline in English and Spanish. Unzip one and open the HTML file in a browser.

## 03 · Same source, wrong answer

A booking system recorded a **$414 refund**. Five qualifying replies followed identical lookup and update results in one simulated task. All five earned full reward. Four gave the wrong amount.

[![Five full scores and four incorrect refund amounts in airline task 30.](03-same-source/outcomes.svg)](03-same-source/)

[**Read Study 03**](03-same-source/) · [Try the cancellation case](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/lab/03-same-source/memora-lab-03.zip) · [Check your own records](03-same-source/CHECK.md)

## 02 · Will 20 questions catch a retrieval regression?

A LanceDB upgrade lost eight sources across 300 questions. A random sample of 20 misses all eight **57.19%** of the time. Another **20.17%** of samples include a loss that the average hides.

[![Results for 20 random questions. The share of samples with a loss but no score decline ranges from 12.9% to 49.5% across these three scenarios.](02-smoke-tests/outcomes.svg)](02-smoke-tests/)

[**Read Study 02**](02-smoke-tests/) · [Check the math](02-smoke-tests/study.py) · [Browse the 100 comparisons](02-smoke-tests/results.csv)

## 01 · Does doubling the search depth fix a model switch?

Switching from MiniLM-L6 to MPNet improved the total by 49 hits across 3,672 queries. It also left **318 previously successful queries without a relevant result in the first three**. Looking six results deep recovered 170 of them.

[![Of 318 top-three losses, 170 regain a judged hit at six results, 260 at ten and 305 at twenty.](01-retrieval-depth/recovery.svg)](01-retrieval-depth/)

[**Read Study 01**](01-retrieval-depth/) · [Offline explorer · ZIP · English and Spanish](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/lab/01-retrieval-depth/memora-lab-01.zip) · [Browse the 96 results](01-retrieval-depth/results.csv)

## Check the numbers

With Git and Python 3.10+ installed, clone once. Everything after the clone runs offline.

```sh
git clone --depth 1 https://github.com/danielfullsite/memora-checks.git
cd memora-checks
python3 lab/01-retrieval-depth/run.py --check
python3 lab/02-smoke-tests/study.py --check
python3 lab/03-same-source/study.py --check
```

An [independent implementation in Node.js](01-retrieval-depth/audit.mjs) verifies all 96 rows in Study 01. [Study 02 tests](02-smoke-tests/test_study.py) independently enumerate small samples and check every threshold. [Study 03](03-same-source/#reproduce-the-results) checks the recorded effects of an action against approval and the final answer. No API keys, package install or model downloads required.

## Replicate it on your own search

Use [two saved runs](01-retrieval-depth/#try-your-own-rankings) to see whether your results follow the same pattern. A null result is useful too. The most interesting reports explain whether the comparison changed a release decision.

- **Study 01** — unzip the download, open `explorer.html`, choose a dataset and save a PNG or Markdown summary.
- **Your data** — review the local aggregate summary and share only approved counts. Even small totals can be sensitive. Keep queries, source IDs, customer names and files private.
- **Replication or correction** — [share a result in the community thread](https://github.com/danielfullsite/memora-checks/issues/4). Mention the study number, what changed, the cutoff and the outcome.

## How the Lab works

Each study names the comparison and unit of measurement, freezes its inputs, separates gains from losses, reports limitations and includes an offline verification command. A repeat of an existing analysis is a replication. A new question on old data is a reanalysis. Studies 01 and 02 analyze published rankings. Study 03 replays public simulated conversations.

[Memora Checks](../README.md) · [Contributing](../CONTRIBUTING.md) · [Prior experiments](../research/)
