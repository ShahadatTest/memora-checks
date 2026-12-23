# Memora Checks for Dify — local submission candidate

A deterministic tool node that compares **two labeled retrieval captures**, reports the exact lost or obsolete source revision, and emits a separate candidate policy verdict. It does not score answer quality, run the retriever, authenticate source identities, verify that an update really reached the index, or enforce a production deployment. It calls no LLM or Memora service and requires no credentials. The inputs must come from a reproducible retrieval test at the same query set, top-k, configuration and policy labels. Do not generate labels from the candidate.

## Quickstart in an isolated Dify workspace

1. Follow Dify's official [tool plugin development](https://docs.dify.ai/en/develop-plugin/getting-started/getting-started-dify-plugin) and [publication standards](https://docs.dify.ai/en/develop-plugin/publishing/standards/contributor-covenant-code-of-conduct). Use Python 3.12; the included SDK lock pins 0.11.2.
2. Run local tests below. Follow the official CLI's package/remote debugging flow only in an authorized disposable Dify workspace. The authenticated daemon runtime was exercised on candidate02; full Community Edition visual workflow, Cloud, and Marketplace review remain unverified. See evidence limitations below.
3. Once installed and verified, create a test-only Dify workflow: Start/form variables `before_json`, `after_json`, `k` -> Memora Checks / Compare Retrieval Revisions -> IF `verdict == PASS` AND `allow_release == true` -> human review of receipt; else terminate with finding. Any missing output, tool error or timeout must stop, never fail-open. **No production write or deployment node is part of this scaffold.**
4. Examples are not included in the runtime package. Obtain them separately from the reviewed source checkout (proposed subtree linked below, not yet public). Use the JSON text from `examples/baseline.json` and `examples/regression.json`, k=2. Expected: same aggregated recall 0.6667 each, BLOCK because shipping policy@2 disappeared and obsolete policy@1 entered the top two. Replace candidate with `examples/corrected.json`: PASS (candidate 3/3 required sources, no forbidden source). Truncate candidate cases: INVALID.
5. For your own capture export a stable query ID, authoritative required/forbidden source revision IDs, ranked returned IDs (null gaps retained), and explicit abstention flag. Use revision-specific IDs (e.g. policy@2) rather than only the same URL. Use anonymous identifiers and never submit customer content. The two snapshots must have identical IDs and immutable labels.

Schema is intentionally narrow: every row must have precisely `id`, `relevant`, `forbidden`, `retrieved`, `abstain`; every row must have one or more required sources OR an explicit abstention with no required source. Up to 1000 rows/512KiB per capture, 100 positions per row, and k integer 1–100. FAIL CLOSED on invalid/missing/ambiguous inputs. Required IDs must all appear and forbidden IDs must never appear in candidate top-k; explicit abstention requires no non-null source in candidate top-k. This stricter policy is separate from the upstream paired relative comparison. A PASS is not a guarantee of correctness and does not authorize release.

## Evidence and source provenance

Ranked comparator from Memora Checks [PR #13](https://github.com/danielfullsite/memora-checks/pull/13), commit cd20b8bc99784eca3bdfc8e301d11ac4b7ba5723, Git blob 52fd7c338dacf1dea06a6c152b4af7df9ed9259f. The fix was merged at fc627c55 and the same Git blob was verified at that commit. It is not in the published 0.1.6 tag. The vendored comparator is the exact merged source, not an assertion that the published package contains this fix. The adapter's strict absolute candidate policy is independent of the relative paired result. Review and integrate after the corrected upstream package is released; avoid maintaining an unnecessary fork. Apache-2.0 license and provenance retained. The icon is copied byte-for-byte from the approved public Hugging Face demo.
 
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

## Channel assessment

Dify has native evaluation capabilities and [Dingo](https://marketplace.dify.ai/plugin/langgenius/dingo) (text quality rules), [SentinelProxy](https://marketplace.dify.ai/plugin/tomphillipslabs/sentinelproxy) (external async judge), [TraceRoot](https://marketplace.dify.ai/plugin/traceroot-ai/traceroot) (read traces/evals), [TrustGuard](https://marketplace.dify.ai/plugin/neuraltrust/trustguard) (remote prompt/output security). These specific offerings do not describe the same paired deterministic revision-ID release check with an absolute policy, but public indexed search is not exhaustive. Check the live Marketplace catalog and existing Memora work before submission. No functional duplicate, no commercial claims, free plugin only, support and privacy documentation required. Marketplace metrics are not unique users.

## Before submitting publicly

1. Review the exact merged comparator blob against the vendored one. Migrate to the corrected public package when released rather than maintain a fork; do not claim 0.1.6 carries the fix.
2. Verify exact Dify CLI version and official package validation; instantiate Dify in a disposable local instance with no third-party API calls; import package and wire the workflow; test PASS, BLOCK, INVALID, timeout and error paths, actual structured output branches, retry/replay and isolation. Record Dify version, package hash, captures, logs and results. The isolated authenticated daemon checks for candidate02 passed; full visual Community Edition and Cloud remain NOT_RUN. Disclose these limitations, and never imply a real deployment occurred.
3. Verify publisher identity and required marketplace account, unique name, brand/icon, privacy/support and SDK lock. Review exact submission before authorizing any publish. No account creation or publishing occurred.

## Source and support (provisional until publication)

Upstream comparator: https://github.com/danielfullsite/memora-checks. Proposed adapter source subtree: https://github.com/danielfullsite/memora-checks/tree/main/integrations/dify (not yet published; provisional URL, do not represent as available until the source PR is merged). Proposed support address in the private manifest requires approval before publication. No public source/support claims until confirmed.
