## Integrity v1

Use one anonymous JSON object for the complete retrieval check. A legacy comparison alone does not certify this contract. Example with a retired source in second place

```json
{"version":1,"k":2,"cases":[{"id":"quote","required":["current"],"forbidden":["retired"],"before":["current","info"],"after":["current","retired"],"anchors_valid":true}]}
```

This must BLOCK even with a first hit at rank 1. Specify all required IDs and an explicit list of forbidden IDs. An empty forbidden list checks no exclusions. Only the first k results are considered. Every required ID must appear, the first hit may not move down, and no forbidden source may appear. For abstention use an empty required list and set abstain to true to require zero results. Omit anchors_valid if inapplicable, supply null for an unverified anchor or false for an invalid one. The caller validates anchors and supplies the catalog. This check does not read document text.

Use unique case IDs. IDs contain 1–64 ASCII letters, digits, underscores or hyphens. Use 1–100 cases, k from 1 to 100 and up to 100 entries per list. Missing or null runs mean unknown, empty arrays mean measured zero results. Only PASS permits release. BLOCK indicates a violation, HOLD incomplete data or invalid contract. A confirmed violation takes precedence over missing evidence in a valid payload. Exit codes are 0, 1 and 2 respectively. Keep inputs anonymous. The same object works in Memora Protection and as memora_check arguments over MCP (64 KiB envelope).

From a checkout, use `python3 examples/reindex/check.py --integrity v1.json` or `node javascript/cli/check.js --integrity v1.json`. The source SDKs export `integrity(input)` in JavaScript and Python. Earlier registry versions do not include this API.
