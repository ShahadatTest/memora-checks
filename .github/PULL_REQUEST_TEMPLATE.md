## What changes

<!-- One change per pull request. Link the issue if there is one. -->

## Why

## How it was verified

- [ ] `(cd python && python -m unittest discover -s . -p 'test_*.py')`
- [ ] `python test_integrity.py`
- [ ] `node --test 'javascript/test/**/*.test.mjs'`
- [ ] `cmp examples/ranked/ranked_diff.py python/memora_checks/ranked.py`

## Checklist

- [ ] No new runtime dependencies in either package
- [ ] No version bumps, no changes to `release.yml`
- [ ] Only synthetic data in tests, fixtures and this description
