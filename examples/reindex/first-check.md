# Check whether reindexing lost RAG evidence

Start with one authorized query and the source it should retrieve. If you already have the ranked IDs, saving a baseline can take about five minutes; obtaining them depends on your application. No account is required for the checker.

## 1. See what a loss looks like

[Open the public SciFact example](https://memora.services/benchmarks/recall-at-k.html?method=rerank&corpus=scifact&k=3&q=scifact-1363#explore). The first judged relevant source moves from rank 1 to rank 4 after reranking: it remains in the same ten candidates, but falls outside a three-result context. This is an illustration, not a measurement of your application. Judgments may be incomplete and answer quality was not measured. [Method and full results](https://github.com/danielfullsite/memora-checks/tree/c72bec7824c80ec981a060772556fe2c32eb6417/research/rank-v3).

## 2. Save your own baseline

1. Choose an authorized query, review at least one relevant source, and run your current retriever. Record its ranked source IDs and the actual number of results sent to the model. Use stable, non-sensitive aliases consistently if IDs expose information.
2. Open the [RAG Regression Checker](https://memora.services/rag-regression-checker#first-run). Expand **Only one run? Check your first query without JSON**. Enter a query alias, the context cutoff `k`, reviewed expected IDs and retrieved IDs in their original order, one per line.
3. Select **Check coverage**, then **Save baseline.json**. Store it privately alongside the index version; do not overwrite it when the index changes. A missing source in the first run is already useful: investigate it before treating that baseline as healthy.

## 3. Return after a real index change

Reindex or change the retrieval pipeline in a test environment. Run the same query again, with the same reviewed labels, ID mapping and `k`. On the checker, use **Returning after a change? Load your baseline**, enter the freshly retrieved IDs in **New results**, then select **Detect regressions**. The new-results field accepts a JSON object like this synthetic example:

```json
{"id":"q1","retrieved":["faq","policy"]}
```

Use the query alias and ranked IDs from your own run. A regression can mean a previously retrieved relevant ID disappeared from the top `k` or the first relevant hit moved down. Inspect the result and your index before a release decision. A pass may still include existing misses; the check does not evaluate generated answers or prove a rebuild happened. If the correct labels changed intentionally, review them and create a new baseline rather than silently changing the paired test.

## Privacy and optional help

The checker processes entered results in the browser. Its page also sends usage events when measurement is enabled; use non-sensitive aliases and keep baseline files and downloaded CI tests private. The independent [Python reindex example](README.md) performs its file comparison locally without uploads or telemetry. Your own retriever or infrastructure may still make network requests.

If you want help, [post only your framework and where you are blocked](https://github.com/danielfullsite/memora-checks/issues/4). Sharing is optional and public: never post queries, IDs, documents, credentials or raw exports. After a later real change, you may return to the same thread with sanitized aggregate counts and the type of change. You can use the tool without reporting anything.
