"""Index one question set with one project and save the first 10 results per question.
usage: python run.py PROJECT DATASET_DIR OUT.jsonl [--reverse] [--set name=value ...]
Everything not passed here is the project's own default."""
import argparse, json, sys, tempfile, time, importlib.metadata as md
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("project"); p.add_argument("data"); p.add_argument("out")
p.add_argument("--reverse", action="store_true", help="insert the documents in reverse order")
p.add_argument("--set", action="append", default=[], help="override one default, used only to find causes")
p.add_argument("--embeddings", help="chroma only: folder made by chroma_embed.py")
a = p.parse_args()
K = 10
opts = {k: json.loads(v) for k, v in (s.split("=", 1) for s in a.set)}
load = lambda f: [json.loads(l) for l in open(Path(a.data) / f, encoding="utf-8")]
docs, questions = load("docs.jsonl"), load("questions.jsonl")
if a.reverse: docs.reverse()
LONG = Path(a.data).name == "squad-long"
tmp = tempfile.mkdtemp()

def llamaindex():
    from llama_index.core.schema import Document, TextNode
    from llama_index.retrievers.bm25 import BM25Retriever
    if LONG:
        from llama_index.core.node_parser import SentenceSplitter
        nodes = SentenceSplitter()([Document(id_=d["id"], text=d["text"]) for d in docs])
    else:
        nodes = [TextNode(id_=d["id"], text=d["text"]) for d in docs]
    r = BM25Retriever.from_defaults(nodes=nodes, similarity_top_k=K, **opts)
    return lambda q: [(n.node.node_id, n.node.text, n.score) for n in r.retrieve(q)]

def haystack():
    from haystack import Document
    from haystack.document_stores.in_memory import InMemoryDocumentStore
    from haystack.components.retrievers.in_memory import InMemoryBM25Retriever
    ds = [Document(id=d["id"], content=d["text"]) for d in docs]
    if LONG:
        from haystack.components.preprocessors import DocumentSplitter
        s = DocumentSplitter()
        if hasattr(s, "warm_up"): s.warm_up()
        ds = s.run(documents=ds)["documents"]
    store = InMemoryDocumentStore(**opts); store.write_documents(ds)
    r = InMemoryBM25Retriever(document_store=store, top_k=K)
    return lambda q: [(d.id, d.content, d.score) for d in r.run(query=q)["documents"]]

def langchain():
    from langchain_core.documents import Document
    from langchain_community.retrievers import BM25Retriever
    ds = [Document(page_content=d["text"], metadata={"id": d["id"]}) for d in docs]
    if LONG:
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        ds = RecursiveCharacterTextSplitter().split_documents(ds)
        for i, d in enumerate(ds): d.metadata["id"] += f"/{i}"
    r = BM25Retriever.from_documents(ds, **opts); r.k = K
    return lambda q: [(d.metadata["id"], d.page_content, None) for d in r.invoke(q)]

def lancedb():
    import lancedb
    t = lancedb.connect(tmp).create_table("docs", [{"id": d["id"], "text": d["text"]} for d in docs])
    t.create_fts_index("text", **opts)
    return lambda q: [(h["id"], h["text"], h.get("_score", h.get("score"))) for h in t.search(q, query_type="fts").limit(K).to_list()]

def txtai():
    from txtai import Embeddings
    e = Embeddings({"keyword": True, **opts}); e.index([(d["id"], d["text"], None) for d in docs])
    return lambda q: [(i, "", s) for i, s in e.search(q, K)]

def chroma():
    import chromadb
    c = chromadb.PersistentClient(path=tmp).create_collection("docs", **opts)
    E = None
    if a.embeddings:  # made once per version by chroma_embed.py, with that version's default embedding function
        import numpy as np
        E = {f: np.load(Path(a.embeddings) / f"{Path(a.data).name}-{f}.jsonl.npy") for f in ("docs", "questions")}
        if a.reverse: E["docs"] = E["docs"][::-1]
        Q = {q["question"]: i for i, q in enumerate(questions)}
    for i in range(0, len(docs), 500):
        kw = {} if E is None else {"embeddings": E["docs"][i:i+500].tolist()}
        c.add(ids=[d["id"] for d in docs[i:i+500]], documents=[d["text"] for d in docs[i:i+500]], **kw)
    def search(q):
        r = c.query(n_results=K, **({"query_texts": [q]} if E is None else {"query_embeddings": [E["questions"][Q[q]].tolist()]}))
        return list(zip(r["ids"][0], r["documents"][0], r["distances"][0]))
    return search

t0 = time.time()
search = globals()[a.project](); t1 = time.time()
norm = lambda s: " ".join(s.split())
Path(a.out).parent.mkdir(parents=True, exist_ok=True)
errors = 0
with open(a.out, "w", encoding="utf-8") as f:
    for q in questions:
        row = {"id": q["id"], "question": q["question"], "relevant": q["relevant"]}
        try: hits = search(q["question"])
        except Exception as e: hits = []; row["error"] = f"{type(e).__name__}: {e}"[:300]; errors += 1
        if LONG:  # a chunk is the source when it holds the answer with 30 characters on each side
            w = norm(q["window"]); row["relevant"] = ["answer"]; ids = []
            for i, (_, text, _) in enumerate(hits):
                ids.append("answer" if w in norm(text) and "answer" not in ids else f"chunk-{i+1}: {norm(text)[:60]}")
        else: ids = [str(h[0]) for h in hits]
        row["retrieved"] = ids; row["scores"] = [None if h[2] is None else round(float(h[2]), 5) for h in hits]
        f.write(json.dumps(row, ensure_ascii=False) + "\n")
hit = sum(any(r in json.loads(l)["retrieved"][:5] for r in json.loads(l)["relevant"]) for l in open(a.out, encoding="utf-8"))
print(json.dumps({"project": a.project, "data": Path(a.data).name, "out": a.out, "hit@5": hit, "n": len(questions), "errors": errors, "index_s": round(t1-t0, 1), "search_s": round(time.time()-t1, 1), "set": opts, "reverse": a.reverse}))
