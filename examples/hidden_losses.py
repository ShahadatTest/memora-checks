"""Memora hidden evidence v1. Run with Python 3.9+ from the repository root."""
from itertools import permutations, product
from collections import Counter

# Each query needs both its own sources. X is irrelevant to both.
required = ("AB", "CD")
runs = list(product(*(list(permutations(ids + "X", 2)) for ids in required)))


def score(run):
    found = [set(ids).intersection(row) for ids, row in zip(required, run)]
    recall = sum(map(len, found)) / 4
    hits = sum(bool(s) for s in found) / 2
    full = sum(len(s) == 2 for s in found) / 2
    mrr = sum(1 if row[0] in ids else .5 for ids, row in zip(required, run)) / 2
    return (recall, hits, full, mrr), found


def benchmark():
    counts = Counter()
    for before, after in permutations(runs, 2):
        counts["pairs"] += 1
        old, a = score(before)
        new, b = score(after)
        if any(x - y for x, y in zip(a, b)):
            counts["lost_required_id"] += 1
            if old == new:
                counts["hidden_loss"] += 1
                if any(len(x) > len(y) for x, y in zip(a, b)):
                    counts["hidden_recall_drop"] += 1
    return dict(counts)


if __name__ == "__main__":
    assert score(("AB", "CX"))[0] == score(("AX", "CD"))[0] == (.75, 1, .5, 1)
    print(benchmark())
