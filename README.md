# Memora Checks

Detect retrieval regressions before releasing an AI application. This repository
contains only the standalone, local SDKs and CLI licensed under Apache-2.0.
Memora Core and Cloud are not included. No customer data, keys or hosted backend
are required for a local check.

- [Try the free demo](https://memora.services/start)
- [JavaScript SDK](javascript/README.md)
- [Python SDK](python/README.md)
- [Memora Cloud / pilot](https://memora.services/pilot)

After the package has been published and verified:
```sh
npm install memora-checks
pip install memora-checks
```

The local check detects regressions in retrieved IDs or abstention, not all kinds
of generated-answer quality or security failures.
