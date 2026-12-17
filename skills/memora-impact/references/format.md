# Memora Impact · Evidence format

Use Node.js 22 or later from the skill directory. All bundled observations are synthetic. They are designed to show that two agents can cite the correct document and still give the same outdated answer.

```sh
node scripts/report.mjs assets/scope.json assets/stale.json
node scripts/report.mjs assets/scope.json assets/partial.json
node scripts/report.mjs assets/scope.json assets/aligned.json
```

| Fixture | Correct return windows | All checks | Result |
|---|---|---|---|
| stale | 0/2 | 2/4 | FAIL |
| partial | 1/2 | 3/4 | FAIL |
| aligned | 2/2 | 4/4 | PASS |

The return policy changed from 14 to 30 days. Both agents cited the new source while reporting 14 days. Shipping stayed at 48 hours. The CLI prints the affected case IDs, source and value aliases. Keep the report in an authorized context.

## Your application

1. Use a stable ID per question. Prepare each reference as a list of objects with exactly `id`, `source` and `value`. Aliases must be 1–64 ASCII letters, digits, dots, underscores or hyphens. Use no personal data or free text. The `version(revision,parent,entries)` helper exported by `scripts/format.mjs` sorts by ID and computes the SHA-256 digest over canonical compact JSON. For revision one use a null parent. For the next revision use the prior digest.
2. Independently review the references and pin both digests plus the entire expected set of agent aliases in a trusted scope file like `assets/scope.json`. The same digest is allowed for both releases. A changed reference must be the immediate successor. A hash alone proves neither authorization nor freshness.
3. Collect fresh results from each agent independently with your adapter. Keep the expected answers out of the question. Use the structure of `assets/stale.json`, including reference objects in `from` and `to`, and one observation per agent in each of `before` and `after`. A missing source or value may be explicit JSON null in observed results. This format requires a known answer for each reference. Use memora-check for expected abstentions.
4. Run the script with your own two file paths. Use 1–25 agents, 1–100 cases and a maximum of 2 MiB per file. Comparisons use exact aliases. Replacing the meaning of a case or agent ID invalidates the comparison. Verify the commit, source and timing of the observations separately.

On a changed rule, `old_value` means an agent gave the earlier value, even if it named the current source. On a stable rule, `regressed` means a previously correct observation failed. Removed rules require review. Unrelated versions and incomplete input produce HOLD with no score. No model calls, uploads, account changes or release decisions occur.
