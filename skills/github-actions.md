# Run an approved test in GitHub Actions

Add the following step **after** a trusted job has produced new observations on a GitHub-hosted Linux runner with Node.js 22+. The job must run on the exact revision it reports. Use trusted, reviewed copies of the script and approved expectations independent of the change you are testing. No Memora account or API key is needed.

- Put `memora-protect/scripts/protect.mjs` at `$RUNNER_TEMP/memora/protect.mjs` and your approved test at `$RUNNER_TEMP/memora/test.json`.
- Your own adapter writes `$RUNNER_TEMP/memora/current.json`. It must measure the revision in `GITHUB_SHA`. For a pull request this can be a merge commit. Generate a new observation for each approved case and include the actual tested Git SHA as `commit`. Do not copy a release label onto an older file.
- A matching SHA label cannot by itself verify who ran the test or when. Keep the adapter and trusted test separate from untrusted code and do not give pull request code deployment credentials.

```yaml
- name: Memora source checks
  shell: bash
  run: |
    set -euo pipefail
    d="$RUNNER_TEMP/memora"
    node "$d/protect.mjs" --check "$d/test.json" "$d/current.json" --commit "$GITHUB_SHA"
```

Example result file with a synthetic revision and source ID.

```json
{"commit":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","observations":[{"id":"returns","actual":"policy-v2"}]}
```

PASS exits 0. A mismatch exits 1. Invalid data, an incomplete set or a stale commit returns HOLD and exits 2. The runner fails the step on either nonzero exit. Repository rules determine whether passing it is required to merge.

This snippet runs locally in your CI job. It does not register a GitHub App, upload results, change repository settings or subscribe you to notifications. GitHub usage limits and costs apply. Test with synthetic data before using private information.
