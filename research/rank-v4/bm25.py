"""BM25 rankings for additional BEIR corpora. Python 3.11+ standard library. Run from research/rank-v4.

Same scoring as research/rank-v2/benchmark.py (k1=1.2, b=0.75, IDF ln((N+1)/(df+0.5)),
lowercase ASCII alphanumeric tokens, title then text, no stemming), computed through an
inverted index so larger corpora finish in minutes. Output rows: id, gold, before (top 20).
"""
import collections, hashlib, json, math, re, sys, zipfile
from pathlib import Path

DATA = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("data")
HASH = dict(line.split()[::-1] for line in (Path(__file__).parent / "DATA-SHA256").read_text().split("\n") if line.strip())
EXPECT = {"arguana": 8674, "scidocs": 25657, "fiqa": 57638, "scifact": 5183, "nfcorpus": 3633}

def tokens(text):
    return re.findall("[a-z0-9]+", text.lower())

def run(name):
    path = DATA / (name + ".zip")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != HASH.get(name + ".zip"):
        raise SystemExit(f"{path}: sha256 {digest} does not match DATA-SHA256; refusing to read it")
    with zipfile.ZipFile(path) as z:
        def lines(file):
            return z.read(name + "/" + file).decode().splitlines()
        qrels = collections.defaultdict(set)
        for line in lines("qrels/test.tsv")[1:]:
            q, d, s = line.split("\t")
            if int(s) > 0:
                qrels[q].add(d)
        queries = {r["_id"]: r["text"] for r in map(json.loads, lines("queries.jsonl"))}
        length = {}
        postings = collections.defaultdict(list)
        for r in map(json.loads, lines("corpus.jsonl")):
            tf = collections.Counter(tokens(r["title"] + " " + r["text"]))
            length[r["_id"]] = tf.total()
            for w, f in tf.items():
                postings[w].append((r["_id"], f))
    n = len(length)
    assert n == EXPECT[name], (name, n)
    avg = sum(length.values()) / n
    rows = []
    for q, gold in sorted(qrels.items()):
        gold = {d for d in gold if d in length}  # BEIR qrels can name missing ids; keep judged ones present
        if not gold:
            continue
        scores = collections.defaultdict(float)
        for w in sorted(set(tokens(queries[q]))):
            if w not in postings:
                continue
            idf = math.log((n + 1) / (len(postings[w]) + 0.5))
            for doc, f in postings[w]:
                scores[doc] += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * length[doc] / avg))
        top = [d for d, _ in sorted(scores.items(), key=lambda s: (-s[1], s[0]))[:20]]
        rows.append(dict(id=q, gold=sorted(gold), before=top))
    return rows, digest

if __name__ == "__main__":
    for name in sys.argv[2:] or ("arguana", "scidocs", "fiqa"):
        rows, digest = run(name)
        Path(name + ".bm25.json").write_text(json.dumps(rows, separators=(",", ":")) + "\n")
        print(name, "zip sha256", digest, "queries", len(rows), flush=True)
