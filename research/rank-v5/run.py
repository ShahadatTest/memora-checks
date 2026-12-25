"""Swap the embedding model, keep everything else. Run from research/rank-v5.

    python run.py <data_dir> [corpus ...]

Reads <corpus>.bm25.json from ../rank-v4 (query ids, judged documents) and the BEIR zip in <data_dir>.
Downloads four pinned ONNX models with SHA-256 validation and writes <corpus>.json with, per query,
the dense top 20 of each: all-MiniLM-L6-v2 in fp32 (the rank-v4 baseline is the same model in quint8),
all-MiniLM-L12-v2, all-mpnet-base-v2 and bge-small-en-v1.5. Same pooling the model cards prescribe
(masked mean; CLS for bge), L2 normalization, exact cosine in float64, 128 tokens, title + space + body.
"""
import hashlib, json, sys, time, urllib.request, zipfile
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

L6 = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/"
L12 = "https://huggingface.co/sentence-transformers/all-MiniLM-L12-v2/resolve/a50ef00143b4d5391434df20ae11632588ac25be/"
MPNET = "https://huggingface.co/sentence-transformers/all-mpnet-base-v2/resolve/e8c3b32edf5434bc2275fc9bab85f82640a19130/"
BGE = "https://huggingface.co/Xenova/bge-small-en-v1.5/resolve/ea104dacec62c0de699686887e3f920caeb4f3e3/"
ARMS = {  # name: (model url, model sha, tokenizer url, tokenizer sha, pooling)
    "l6_fp32": (L6 + "onnx/model.onnx", "6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452",
                L6 + "tokenizer.json", "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037", "mean"),
    "l12": (L12 + "onnx/model_quint8_avx2.onnx", "3c5e33c478496a43413086336955119154d56f3c3d0dccadb484041dc1ce762d",
            L12 + "tokenizer.json", "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037", "mean"),
    "mpnet": (MPNET + "onnx/model_quint8_avx2.onnx", "aa5c27172d77bbd1cbae3628cbac4b26d7c12adabff25d2d4285d0f29159b237",
              MPNET + "tokenizer.json", "b8be2c30ba5dd723a6d5ee26d013da103d5408d92ddcb23747622f9e48f1d842", "mean"),
    "bge": (BGE + "onnx/model_quantized.onnx", "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4",
            BGE + "tokenizer.json", "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66", "cls"),
}
opts = ort.SessionOptions(); opts.intra_op_num_threads = 4
nets = {}
for arm, (murl, msha, turl, tsha, pooling) in ARMS.items():
    net = ort.InferenceSession(fetch(MODELS / f"{arm}.onnx", murl, msha), opts, providers=["CPUExecutionProvider"])
    tok = Tokenizer.from_file(fetch(MODELS / f"{arm}_tokenizer.json", turl, tsha))
    tok.enable_truncation(max_length=128); tok.enable_padding()
    nets[arm] = (net, tok, pooling, {i.name for i in net.get_inputs()})

def encode(arm, texts):
    net, tok, pooling, inputs = nets[arm]
    out = []
    for start in range(0, len(texts), 32):
        batch = tok.encode_batch(texts[start:start + 32])
        mask = np.array([x.attention_mask for x in batch], dtype=np.int64)
        feed = {"input_ids": np.array([x.ids for x in batch], dtype=np.int64), "attention_mask": mask}
        if "token_type_ids" in inputs:
            feed["token_type_ids"] = np.zeros_like(mask)
        hidden = net.run(None, feed)[0].astype(np.float64)
        if pooling == "mean":
            vectors = (hidden * mask[:, :, None]).sum(1) / mask.sum(1)[:, None]
        else:
            vectors = hidden[:, 0]
        out.extend(vectors / np.linalg.norm(vectors, axis=1, keepdims=True))
        if start % 8192 == 0: print(f"  {arm} encode {start}/{len(texts)}", flush=True)
    return np.array(out)

for name in sys.argv[2:] or ("scifact", "nfcorpus", "arguana", "scidocs", "fiqa"):
    t0 = time.time(); print(name, flush=True)
    with zipfile.ZipFile(DATA / (name + ".zip")) as z:
        docs = {r["_id"]: r["title"] + " " + r["text"] for r in map(json.loads, z.open(name + "/corpus.jsonl"))}
        qs = {r["_id"]: r["text"] for r in map(json.loads, z.open(name + "/queries.jsonl"))}
    rows = json.loads(Path("../rank-v4", name + ".bm25.json").read_text())
    ids = sorted(docs)
    output = {r["id"]: {} for r in rows}
    for arm in ARMS:
        doc_vec = encode(arm, [docs[x] for x in ids])
        q_vec = encode(arm, [qs[r["id"]] for r in rows])
        for k, r in enumerate(rows):
            sim = q_vec[k] @ doc_vec.T
            top = np.argpartition(-sim, 20)[:20]
            top = sorted(top, key=lambda i: (-sim[i], ids[i]))
            output[r["id"]][arm] = [ids[i] for i in top]
        print(f"  {arm} done {time.time() - t0:.0f}s", flush=True)
    Path(name + ".json").write_text(json.dumps(output, separators=(",", ":")) + "\n")
