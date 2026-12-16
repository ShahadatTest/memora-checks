# Memora Checks for Python

Catch newly incorrect memory lookups after changing an agent, even when overall accuracy improves. Python 3.10 or newer, no runtime dependencies. The check runs locally and requires no account.

[Try the interactive example](https://memora.services/start?lang=en) · [Guía en español](https://memora.services/start?lang=es) · [GitHub Actions](https://memora.services/github)

## Install

Install version 0.1.2 directly from Memora. Use a Python virtual environment.

```sh
python -m pip install https://memora.services/memora_checks-0.1.2-py3-none-any.whl
```

For an offline installation, save the file first and run `python -m pip install --no-index ./memora_checks-0.1.2-py3-none-any.whl` in the download folder. The [0.1.1 archive](https://memora.services/memora_checks-0.1.1-py3-none-any.whl) remains available for existing projects.

## Check your retriever

```python
from memora_checks import check, collect

baseline = [
    {"question": "Where do I live?", "expected": "home", "actual": "home"},
    {"question": "What is my pet's name?", "expected": None, "actual": "guess"},
]

# Replace the dictionary lookup with your synchronous retrieval function.
first_notes = {"Where do I live?": "home"}
candidate = collect(baseline, first_notes.get)
report = check(baseline, candidate, max_regressions=0, min_accuracy=75)
print(report.passed, report.wins, report.losses)  # True 1 0
```

`collect(cases, callback)` validates every label before starting. It calls `callback(question)` once per row, in order, passing only the trimmed question. Return the first note ID or `None` for abstention. A callback exception propagates to the caller. The callback may contact your provider if you configure it to do so. Each returned row includes the question, optional category, expected ID and new actual ID. Treat this data as sensitive.

## Input format

Pass a JSON array or an object containing a `cases` array. Use the corresponding parsed Python values in the SDK. Both runs must contain 1–100,000 cases in the same order.

```json
[
  {"question": "Where do I live?", "category": "profile", "expected": "home", "actual": "home"},
  {"question": "Who is my manager?", "category": "work", "expected": null, "actual": null}
]
```

- Every question must be nonempty and unique within its optional category. The two runs must match on question, category and expected ID. Surrounding whitespace is trimmed and case is preserved.
- `expected` is the correct note ID. `actual` is the first returned ID. Each can be a nonempty string, a safe integer from −(2⁵³−1) through 2⁵³−1, or JSON `null`. Integer 7 matches string `"7"`. String `"07"` remains distinct.
- Both ID fields are required by `check`. For `collect`, `actual` is optional and ignored. Use stable IDs across providers or map them to shared labels before running the comparison.

## Command line and CI

```sh
python -m memora_checks baseline.json candidate.json --max-regressions 0 --min-accuracy 75 --json
```

Use regular UTF-8 JSON files up to 64 MiB each. Supply each threshold at most once. For GitHub summaries, use a writable file separate from both inputs.

Exit status **0** means both thresholds passed, **1** means at least one failed, and **2** indicates invalid input, arguments or file access. The CLI prints an aggregate summary on pass or failure. `--json` writes machine-readable counts and metrics. `--github-summary` also appends Markdown to the path in `GITHUB_STEP_SUMMARY`, which GitHub Actions supplies.

The GitHub summary includes a **Review counts in Memora** link. Its URL fragment contains only the total, baseline and candidate correct counts, wins, losses and both thresholds. Anyone can edit these numbers, so use the CI job result to verify the outcome. The CLI makes no network requests. Opening the link loads the web app in your browser.

After checkout, Python setup and generation of your retrieval logs, install the same direct download and compare both versions.

```yaml
- name: Install Memora Checks
  run: python -m pip install https://memora.services/memora_checks-0.1.2-py3-none-any.whl
- name: Compare retrieval runs
  run: >
    python -m memora_checks baseline.json candidate.json
    --max-regressions 0 --min-accuracy 75 --json --github-summary
```

## Interpret the result

`report.passed` requires both inclusive integer limits. `max_regressions` ranges from 0 to 100,000 and defaults to 0. `min_accuracy` ranges from 0 to 100 percent and defaults to 0. Tests compare exact counts before rounding.

- `wins` counts newly correct rows. `losses` counts newly incorrect rows. `unchanged` includes cases where both runs returned different wrong IDs.
- `hits` counts correctly retrieved notes, `rejected` counts correct abstentions, and `correct` sums the two. The same counts for the earlier run use a `baseline_` prefix. Denominators are `answerable` and `total - answerable`.
- `accuracy`, `baseline_accuracy` and `delta` are fractions. Multiply `delta` by 100 for the change in percentage points.
- `p_value` is the two-sided exact McNemar probability computed over discordant pairs. It is 1 without changes. Extreme tails can underflow to zero. Interpret it cautiously for related cases. It does not affect the thresholds.

`report.to_dict()`, stdout and the GitHub summary omit questions, categories and note IDs. A correct ID tests retrieval only. Evaluating the text of a generated answer requires a separate check.

## Develop

From `sdk/python`, use `python -m unittest discover -s tests -v`. The optional reference test compares the bundled browser fixtures when present. Build the wheel with `python -m pip wheel . --no-deps --wheel-dir dist`.

## License

This standalone distribution is licensed under Apache-2.0; see LICENSE and NOTICE. Hosted Memora services and proprietary modules are not included. Version 0.1.3 is the Apache-2.0 distribution. The existing public 0.1.2 download instructions above refer to the previous distribution.
