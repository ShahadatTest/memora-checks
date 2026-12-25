"""Extra: a collection written by the old Chroma, opened by the new one. usage: extra_chroma.py build|query STORE EMB OUT [limit]"""
import json, sys, numpy as np, chromadb
mode, store, emb, out = sys.argv[1:5]; D = "data/built/squad-en/"
load = lambda f: [json.loads(l) for l in open(D + f)]
c = chromadb.PersistentClient(path=store)
if mode == "build":
    docs = load("docs.jsonl"); E = np.load(f"{emb}/squad-en-docs.jsonl.npy"); col = c.create_collection("docs")
    for i in range(0, len(docs), 500): col.add(ids=[d["id"] for d in docs[i:i+500]], documents=[d["text"] for d in docs[i:i+500]], embeddings=E[i:i+500].tolist())
col = c.get_collection("docs"); Q = np.load(f"{emb}/squad-en-questions.jsonl.npy")
print(chromadb.__version__, getattr(col, "configuration", None) or getattr(col, "configuration_json", None))
with open(out, "w") as f:
    for q, e in zip(load("questions.jsonl"), Q):
        f.write(json.dumps({"id": q["id"], "question": q["question"], "relevant": q["relevant"], "retrieved": col.query(query_embeddings=[e.tolist()], n_results=10)["ids"][0]}) + "\n")
