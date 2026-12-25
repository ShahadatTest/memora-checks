"""Embed every document and question once with this Chroma version's own default embedding function. usage: chroma_embed.py DATA_DIR OUT_DIR"""
import json, sys, time
from pathlib import Path
import numpy as np
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction
data, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
ef = DefaultEmbeddingFunction(); t = time.time()
for f, key in (("questions.jsonl", "question"), ("docs.jsonl", "text")):
    o = out / f"{data.name}-{f}.npy"
    if o.exists(): continue
    texts = [json.loads(l)[key] for l in open(data / f, encoding="utf-8")]
    e = np.array(ef(texts), dtype=np.float32); np.save(o, e); print(o.name, e.shape, round(time.time() - t), "s", flush=True)
