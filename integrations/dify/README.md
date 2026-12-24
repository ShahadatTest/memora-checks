# Memora Checks for Dify

**Catch a stale source before your RAG update reaches users.** Memora Checks is a free, deterministic tool on the [Dify Marketplace](https://marketplace.dify.ai/plugin/danielfullsite/memora_checks) (v0.0.1). Compare two labeled retrieval snapshots and receive PASS, BLOCK or INVALID. A rising average recall cannot hide a required source loss or an obsolete revision in the candidate.

No Memora account, API key or LLM call is needed by this tool. Dify hosting and retrieval/embedding usage are separate and may have costs. Use anonymous case and revision IDs only.

## First check in an isolated Dify workspace

1. Open [Memora Checks](https://marketplace.dify.ai/plugin/danielfullsite/memora_checks), sign in with your authorized Dify workspace, and select Install if enabled. Use a test app before linking it to a release process.
2. Select the tool **Compare Retrieval Revisions**. Set **Baseline JSON** to the contents of [baseline.json](https://github.com/danielfullsite/memora-checks/blob/main/integrations/dify/examples/baseline.json), **Candidate JSON** to [regression.json](https://github.com/danielfullsite/memora-checks/blob/main/integrations/dify/examples/regression.json), and **Top K** to 2. No model or retrieval is needed for these synthetic captures.
3. Expected **BLOCK**, `allow_release: false`: recall@2 stays 2/3, but shipping loses policy@2 and receives forbidden policy@1. Replace only Candidate JSON with [corrected.json](https://github.com/danielfullsite/memora-checks/blob/main/integrations/dify/examples/corrected.json). Expected **PASS**, `allow_release: true` (3/3 required sources). These verdicts are verified at the adapter policy layer; the end-to-end Marketplace visual workflow is not yet independently tested.
4. Try one actual authorized retrieval change using the [capture guide](https://github.com/danielfullsite/memora-checks/tree/main/examples/dify-capture). Freeze the questions, revision-specific labels and k before testing; record before/after provenance independently. Submit only anonymous IDs, preserve rank order and null positions. Do not derive labels from the candidate or treat a stable URL as a verified revision.
5. For a test-only workflow: Start with Baseline JSON, Candidate JSON and Top K → Compare Retrieval Revisions → IF `verdict == PASS` AND `allow_release == true` → human review; else stop. BLOCK, INVALID, missing result, error and timeout must fail closed. The tool emits evidence; it does not execute deployments or authorize publishing.

**Scope:** This adapter compares labeled retrieval results; it does not run the retriever, verify document provenance, score final-answer quality, or prove index refresh. Each case must contain precisely `id`, `relevant`, `forbidden`, `retrieved`, `abstain`. Up to 1000 rows/512 KiB per capture, 100 source positions per row and integer k 1–100. A PASS requires every required ID in candidate top-k, no forbidden ID, and no non-null source for an explicit abstention case. Absolute candidate policy is distinct from the paired relative comparison.

## Evidence and source provenance

The Marketplace published v0.0.1 after [PR #4458](https://github.com/langgenius/dify-plugins/pull/4458) merged on December 24, 2026. [Pre Check Plugin](https://github.com/langgenius/dify-plugins/actions/runs/51491329162) passed both jobs, including package install and validation checks. Marketplace publication is not a certification of your app or production workflow.

Ranked comparator from Memora Checks [PR #13](https://github.com/danielfullsite/memora-checks/pull/13), commit cd20b8bc99784eca3bdfc8e301d11ac4b7ba5723, Git blob 52fd7c338dacf1dea06a6c152b4af7df9ed9259f. The fix was merged at fc627c55 and the same Git blob was verified at that commit. It is not in the published 0.1.6 tag. The vendored comparator is the exact merged source, not an assertion that the published package contains this fix. The adapter's strict absolute candidate policy is independent of the relative paired result. The adapter retains the reviewed vendored blob. Memora Checks 0.1.8 is now published separately; migration of the adapter is not part of this documentation change. Apache-2.0 license and provenance retained. The icon is copied byte-for-byte from the approved public Hugging Face demo.
 
Test locally without Dify:
```sh
python3 -m unittest discover -s tests -p test_policy.py -v
```
Full local SDK tests (public dependencies only, no service credentials):
```sh
uv sync --frozen --python 3.12
uv run --frozen --python 3.12 python -m unittest discover -s tests -v
```
The actual SDK schema and invoke method are tested, including real structured JSON plus variable messages and three verdicts with socket connect blocked during invocation. The SDK harness is not a live Dify daemon or UI test. Separately, candidate02 (SHA-256 cc4c8bcb96de4662381a91de1e9b185547f3f6437950a4b3f5a067194b3a6fb8) passed 12/12 checks through an authenticated isolated Dify daemon 0.6.17-local, including tenant/auth isolation, with synthetic identifiers. Candidate03 changes only documentation/packaging metadata and preserves runtime code; the historical daemon evidence applies to candidate02, not the newly packaged hash. Full Community Edition visual workflow, Dify Cloud, and actual deployment enforcement remain NOT_RUN.

## Source and support

Upstream comparator: https://github.com/danielfullsite/memora-checks. Adapter source and examples: https://github.com/danielfullsite/memora-checks/tree/main/integrations/dify. Support: daniel@fullsite.mx.
