"""Dense, hybrid, bi-encoder rerank and cross-encoder rerank over BM25 top lists. Run from research/rank-v4.

    python run.py <data_dir> [corpus ...]

Reads <corpus>.bm25.json (from bm25.py) and the BEIR zip in <data_dir>. Downloads two pinned
quantized ONNX models with SHA-256 validation. Writes <corpus>.json with, per query,
dense (top 20), hybrid (top 10), rerank (BM25 top 10 reordered by bi-encoder cosine) and
cross (BM25 top 10 reordered by cross-encoder logit).
"""
import hashlib, json, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

DATA = Path(sys.argv[1])
MODELS = Path("models"); MODELS.mkdir(exist_ok=True)

def fetch(path, url, sha):
    if not path.exists():
        urllib.request.urlretrieve(url, path)
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha, path
    return str(path)

BI = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/"
CROSS = "https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2/resolve/233902d25c440f23af6f7d6e94d2946bac0bee0a/"
bi_model = fetch(MODELS / "mini.onnx", BI + "onnx/model_quint8_avx2.onnx", "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21")
bi_tok = Tokenizer.from_file(fetch(MODELS / "tokenizer.json", BI + "tokenizer.json", "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037"))
cross_model = fetch(MODELS / "cross.onnx", CROSS + "onnx/model_quint8_avx2.onnx", "c80a8b34256ea453093d612e3ac48d3d965a0c0a48c7906709af8b8e28461bf9")
cross_tok = Tokenizer.from_file(fetch(MODELS / "cross_tokenizer.json", CROSS + "tokenizer.json", "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66"))
bi_tok.enable_truncation(max_length=128); bi_tok.enable_padding()
cross_tok.enable_truncation(max_length=256); cross_tok.enable_padding()

opts = ort.SessionOptions(); opts.intra_op_num_threads = 4
bi_net = ort.InferenceSession(bi_model, opts, providers=["CPUExecutionProvider"])
cross_net = ort.InferenceSession(cross_model, opts, providers=["CPUExecutionProvider"])

def encode(texts):
    out = []
    for start in range(0, len(texts), 32):
        batch = bi_tok.encode_batch(texts[start:start + 32])
        mask = np.array([x.attention_mask for x in batch], dtype=np.int64)
        hidden = bi_net.run(None, {"input_ids": np.array([x.ids for x in batch], dtype=np.int64),
                                   "attention_mask": mask, "token_type_ids": np.zeros_like(mask)})[0]
        vectors = (hidden.astype(np.float64) * mask[:, :, None]).sum(1) / mask.sum(1)[:, None]
        out.extend(vectors / np.linalg.norm(vectors, axis=1, keepdims=True))
        if start % 4096 == 0: print("  encode", start, len(texts), flush=True)
    return np.array(out)

def cross_scores(query, texts):
    batch = cross_tok.encode_batch([(query, t) for t in texts])
    mask = np.array([x.attention_mask for x in batch], dtype=np.int64)
    logits = cross_net.run(None, {"input_ids": np.array([x.ids for x in batch], dtype=np.int64),
                                  "attention_mask": mask,
                                  "token_type_ids": np.array([x.type_ids for x in batch], dtype=np.int64)})[0]
    return [float(v) for v in logits[:, 0]]

for name in sys.argv[2:] or ("scifact", "nfcorpus", "arguana", "scidocs", "fiqa"):
    print(name, flush=True)
    with zipfile.ZipFile(DATA / (name + ".zip")) as z:
        docs = {r["_id"]: r["title"] + " " + r["text"] for r in map(json.loads, z.open(name + "/corpus.jsonl"))}
        qs = {r["_id"]: r["text"] for r in map(json.loads, z.open(name + "/queries.jsonl"))}
    rows = json.loads(Path(name + ".bm25.json").read_text())
    ids = sorted(docs)
    doc_vec = encode([docs[x] for x in ids])  # float64, as in rank-v3
    q_vec = encode([qs[r["id"]] for r in rows])
    output = {}
    for k, r in enumerate(rows):
        sim = q_vec[k] @ doc_vec.T
        cosine = dict(zip(ids, sim.tolist()))
        dense = sorted(ids, key=lambda x: -cosine[x])[:20]
        lex = r["before"]
        fusion = {}
        for ranking in (lex, dense):
            for i, d in enumerate(ranking, 1):
                fusion[d] = fusion.get(d, 0) + 1 / (60 + i)
        hybrid = sorted(fusion, key=lambda x: (-fusion[x], x))[:10]
        rerank = sorted(lex[:10], key=lambda x: (-cosine[x], x))
        cs = dict(zip(lex[:10], cross_scores(qs[r["id"]], [docs[d] for d in lex[:10]]))) if lex else {}
        cross = sorted(lex[:10], key=lambda x: (-cs[x], x))
        output[r["id"]] = dict(dense=dense, hybrid=hybrid, rerank=rerank, cross=cross)
        if k % 200 == 0: print("  query", k, len(rows), flush=True)
    Path(name + ".json").write_text(json.dumps(output, separators=(",", ":")) + "\n")
