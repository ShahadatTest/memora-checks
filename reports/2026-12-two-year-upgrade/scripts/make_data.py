"""Turn the three public question sets into docs.jsonl / questions.jsonl. No random numbers: samples are the first N by sha256 of the question id."""
import hashlib, json, sys, tarfile
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
N = 300

def write(name, docs, questions):
    d = out / name; d.mkdir(parents=True, exist_ok=True)
    for f, rows in (("docs.jsonl", docs), ("questions.jsonl", questions)):
        (d / f).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    print(name, len(docs), "documents,", len(questions), "questions")

def first(items, key):
    return sorted(items, key=lambda x: hashlib.sha256(str(key(x)).encode()).hexdigest())[:N]

# 1. SciFact: all 300 dev claims, 5,183 abstracts
with tarfile.open(src / "scifact/data.tar.gz") as t:
    read = lambda n: [json.loads(l) for l in t.extractfile(n).read().decode().splitlines()]
    corpus, claims = read("data/corpus.jsonl"), read("data/claims_dev.jsonl")
write("scifact",
      [{"id": str(d["doc_id"]), "text": d["title"] + "\n" + " ".join(s.strip() for s in d["abstract"])} for d in corpus],
      [{"id": f"scifact-{c['id']}", "question": c["claim"], "relevant": [str(i) for i in c["cited_doc_ids"]]} for c in claims])

# 2 and 3. SQuAD 1.1 dev (English) and XQuAD (Spanish): one document per distinct paragraph
def squad(name, path):
    docs, questions, long_docs, long_questions = {}, [], [], []
    for a in json.loads((src / path).read_text(encoding="utf-8"))["data"]:
        title = a.get("title") or f"article-{len(long_docs)}"
        for p in a["paragraphs"]:
            c = p["context"]
            pid = docs.setdefault(c, f"{title}#{len(docs)}")
            for q in p["qas"]:
                s, t = q["answers"][0]["answer_start"], q["answers"][0]["text"]
                questions.append({"id": q["id"], "question": q["question"].strip(), "relevant": [pid], "answer": t,
                                  "window": c[max(0, s - 30): s + len(t) + 30]})
        long_docs.append({"id": title, "text": "\n\n".join(p["context"] for p in a["paragraphs"])})
    picked = first(questions, lambda q: q["id"])
    write(name, [{"id": i, "text": c} for c, i in docs.items()], picked)
    return long_docs, picked

long_docs, picked = squad("squad-en", "squad/dev-v1.1.json")
squad("xquad-es", "xquad/xquad.es.json")
# 4. Same English questions, but whole articles that each framework cuts with its own default splitter
write("squad-long", long_docs, picked)
