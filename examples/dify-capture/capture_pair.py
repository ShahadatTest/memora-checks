# SPDX-License-Identifier: Apache-2.0
"""Project two locally captured Dify retrieval results into the existing policy."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "integrations" / "dify"))
from memora_dify.policy import evaluate  # exact existing adapter, no duplicate detector

MAX_BYTES = 2 * 1024 * 1024
class InvalidCapture(ValueError):
    pass

def reject_pairs(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise InvalidCapture("Duplicate JSON field.")
        out[key] = value
    return out

def read(path):
    with open(path, "rb") as handle:
        data = handle.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise InvalidCapture("Input exceeds local capture limit.")
    return json.loads(data, object_pairs_hook=reject_pairs)

def string(value):
    return type(value) is str and bool(value.strip()) and len(value) <= 256

def keyed(rows, keys):
    if type(rows) is not list or not 1 <= len(rows) <= 1000:
        raise InvalidCapture("Expected 1–1000 cases.")
    out = {}
    for row in rows:
        if type(row) is not dict or set(row) != keys or not string(row["id"]) or row["id"] in out:
            raise InvalidCapture("Malformed or duplicate case ID.")
        out[row["id"]] = row
    return out

def make_pair(policy, before, after):
    if type(policy) is not dict or set(policy) != {"k", "revision_ids", "cases"}:
        raise InvalidCapture("Invalid frozen policy.")
    k, revision_ids = policy["k"], policy["revision_ids"]
    if type(k) is not int or not 1 <= k <= 100:
        raise InvalidCapture("Invalid k.")
    if type(revision_ids) is not list or not 1 <= len(revision_ids) <= 10000 or not all(string(x) for x in revision_ids):
        raise InvalidCapture("Invalid approved revision registry.")
    registry = set(revision_ids)
    if len(registry) != len(revision_ids):
        raise InvalidCapture("Duplicate approved revision ID.")
    labels = keyed(policy["cases"], {"id", "relevant", "forbidden", "abstain"})
    for row in labels.values():
        for field in ("relevant", "forbidden"):
            values = row[field]
            if type(values) is not list or not all(string(v) and v in registry for v in values):
                raise InvalidCapture("Policy label lacks approved revision identity.")
    captures = []
    for snapshot in (before, after):
        raw = keyed(snapshot, {"id", "result"})
        if raw.keys() != labels.keys():
            raise InvalidCapture("Captured cases differ from the frozen policy.")
        capture = []
        for key, label in labels.items():
            result = raw[key]["result"]
            if type(result) is not list or len(result) > 100:
                raise InvalidCapture("Expected ranked result array with up to 100 positions.")
            ranked = []
            for passage in result:
                if passage is None:
                    ranked.append(None)  # only explicit null, never unknown revision
                    continue
                metadata = passage.get("metadata") if type(passage) is dict else None
                revision = metadata.get("memora_revision_id") if type(metadata) is dict else None
                if not string(revision) or revision not in registry:
                    raise InvalidCapture("Missing or unapproved revision identity; do not infer or compact ranks.")
                ranked.append(revision)
            capture.append({**label, "retrieved": ranked})
        captures.append(json.dumps(capture, ensure_ascii=False, separators=(",", ":")))
    decision = evaluate(*captures, k)
    if decision["verdict"] == "INVALID":
        raise InvalidCapture("Existing adapter rejected the paired policy or captures.")
    return {"before_json": captures[0], "after_json": captures[1], "k": k, "decision": decision}

def main(argv):
    if len(argv) != 3:
        print("Usage: python3 capture_pair.py policy.json before.json after.json", file=sys.stderr)
        return 2
    try:
        result = make_pair(*(read(x) for x in argv))
    except (InvalidCapture, ValueError, OSError, RecursionError, UnicodeError):
        print("INVALID: input, frozen labels or revision identity cannot be verified. No payload emitted.", file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["decision"]["verdict"] == "PASS" else 1

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
