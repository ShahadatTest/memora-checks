"""Paired retrieval on BEIR SciFact test. Python 3.11+, standard library."""
import hashlib
import json
import math
import re
import sys
import zipfile
from collections import Counter, defaultdict
from fractions import Fraction
from pathlib import Path

SHA = "536e14446a0ba56ed1398ab1055f39fe852686ecad24a6306c80c490fa8e0165"


def tokens(text):
    return re.findall(r"\w+", text.lower())


def retrieve(docs, queries, repetitions):
    postings = defaultdict(list)
    lengths = {}
    for doc in docs:
        words = tokens(doc["title"]) * repetitions + tokens(doc["text"])
        key = doc["_id"]
        lengths[key] = len(words)
        for word, tf in Counter(words).items():
            postings[word].append((key, tf))
    n = len(lengths)
    avg = sum(lengths.values()) / n
    runs = {}
    for qid, query in queries.items():
        scores = defaultdict(float)
        for word in sorted(set(tokens(query))):
            hits = postings[word]
            idf = math.log1p((n - len(hits) + .5) / (len(hits) + .5))
            for key, tf in hits:
                scores[key] += idf * tf * 2.2 / (tf + 1.2 * (.25 + .75 * lengths[key] / avg))
        runs[qid] = sorted(scores, key=lambda key: (-scores[key], key))[:10]
    return runs


def compare(labels, base, candidate, k):
    old, new = [], []
    losses, gains = [], []
    for q, ids in labels.items():
        a, b = ids.intersection(base[q][:k]), ids.intersection(candidate[q][:k])
        old.append(Fraction(len(a), len(ids)))
        new.append(Fraction(len(b), len(ids)))
        if a - b:
            losses.append([q, sorted(a - b)])
        if b - a:
            gains.append([q, sorted(b - a)])
    return dict(before=str(sum(old)/len(old)), after=str(sum(new)/len(new)),
                drops=sum(a>b for a,b in zip(old,new)), rises=sum(a<b for a,b in zip(old,new)),
                lost=losses, gained=gains)


def main(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected archive SHA-256")
    labels = defaultdict(set)
    with zipfile.ZipFile(path) as z:
        for row in z.read("scifact/qrels/test.tsv").decode().splitlines()[1:]:
            q, doc, score = row.split()
            if int(score) > 0:
                labels[q].add(doc)
        docs = list(map(json.loads, z.open("scifact/corpus.jsonl")))
        queries = {r["_id"]: r["text"] for r in map(json.loads, z.open("scifact/queries.jsonl"))
                   if r["_id"] in labels}
    assert len(docs) == 5183 and len(queries) == len(labels) == 300
    base = retrieve(docs, queries, 1)
    results = {}
    for weight in (0, 2, 3):
        candidate = retrieve(docs, queries, weight)
        results[weight] = {k: compare(labels, base, candidate, k) for k in range(1,11)}
        if weight == 2 and len(sys.argv) > 2:
            Path(sys.argv[2]).write_text(json.dumps({
                q: dict(relevant=sorted(ids), before=base[q][:5], after=candidate[q][:5])
                for q, ids in labels.items()
            }, indent=2) + "\n")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
