# Memora Benchmark Lab

**What broke when your AI changed?** We replay the same questions before and after a change, count which ones lost their evidence, and publish enough data to check our work.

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
```

An [independent implementation in Node.js](01-retrieval-depth/audit.mjs) verifies every row from the original rankings. No API keys, package install or model downloads required.

## Replicate it on your own search

Use [two saved runs](01-retrieval-depth/#try-your-own-rankings) to see whether your results follow the same pattern. A null result is useful too. The most interesting reports explain whether the comparison changed a release decision.

- **Public study** — unzip the download, open §explorer.html§, choose a dataset and save a PNG or Markdown summary.
- **Your data** — review the local aggregate summary and share only approved counts. Even small totals can be sensitive. Keep queries, source IDs, customer names and files private.
- **Replication or correction** — [share a result in the community thread](https://github.com/danielfullsite/memora-checks/issues/4). Mention the study number, what changed, the cutoff and the outcome.

## How the Lab works

Each study names the comparison and unit of measurement, freezes its inputs, separates gains from losses, reports limitations and includes an offline verification command. A repeat of an existing analysis is a replication. A new question on old data is a reanalysis. Study 01 is a reanalysis of published rankings.

[Memora Checks](../README.md) · [Contributing](../CONTRIBUTING.md) · [Prior experiments](../research/)
