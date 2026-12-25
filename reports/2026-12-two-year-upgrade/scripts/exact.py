"""Exact nearest neighbours for the saved Chroma embeddings, to see how many sources the index itself misses. usage: exact.py DATA_DIR EMB_DIR RUNS_DIR..."""
import json, sys, numpy as np
from pathlib import Path
data, emb = Path(sys.argv[1]), Path(sys.argv[2])
load = lambda f: [json.loads(l) for l in open(data / f, encoding="utf-8")]
docs, qs = load("docs.jsonl"), load("questions.jsonl")
D, Q = (np.load(emb / f"{data.name}-{f}.jsonl.npy") for f in ("docs", "questions"))
top = np.argsort(((Q[:, None, :] - D[None]) ** 2).sum(-1) if len(D) < 3000 else (Q**2).sum(1)[:, None] + (D**2).sum(1) - 2 * Q @ D.T, axis=1, kind="stable")[:, :5]
exact = {q["id"]: [docs[i]["id"] for i in t] for q, t in zip(qs, top)}
print(data.name, "exact search:", sum(any(r in exact[q["id"]] for r in q["relevant"]) for q in qs), "of", len(qs))
for d in sys.argv[3:]:
    for f in sorted(Path(d).glob("*.jsonl")):
        rows = [json.loads(l) for l in open(f, encoding="utf-8")]
        same = sum(len(set(r["retrieved"][:5]) & set(exact[r["id"]])) for r in rows)
        print(" ", f, "hits", sum(any(s in r["retrieved"][:5] for s in r["relevant"]) for r in rows), "| share of the true first 5 returned", round(same / (5 * len(rows)), 4))
