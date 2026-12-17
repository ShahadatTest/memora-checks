"""Synthetic rank-budget controls. Run with python test_budget.py."""
import math
import unittest


def first_rr(rows, relevant):
    return next((1/i for i, key in enumerate(rows, 1) if key in relevant), 0)


def recall(rows, relevant):
    return len(set(rows) & relevant) / len(relevant)


def coverage(chunks, gold):
    return recall(set().union(*chunks), gold)


def binary_ndcg5(chunks, gold, corpus):
    weights = [1/math.log2(i+2) for i in range(5)]
    ideal = sum(weights[:sum(bool(c & gold) for c in corpus)])
    return sum(w for w, c in zip(weights, chunks) if c & gold) / ideal if ideal else 0


class BudgetTests(unittest.TestCase):
    def test_chunk_cutoff(self):
        rows = ["X", "X", "Y", "A"]
        self.assertEqual(recall(list(dict.fromkeys(rows))[:3], {"A"}), 1)
        self.assertEqual(recall(rows[:3], {"A"}), 0)
        self.assertEqual(recall(rows[:4], {"A"}), 1)

    def test_context_and_citations(self):
        chunks = ["X", "X", "A", "B"]
        citations = ["A"]
        gold = {"A", "B"}
        self.assertEqual(first_rr(chunks, gold), 1/3)
        self.assertEqual(first_rr(dict.fromkeys(chunks), gold), 1/2)
        self.assertEqual(recall(chunks, gold), 1)
        self.assertEqual(recall(citations, gold), .5)
        self.assertEqual((gold & set(chunks)) - set(citations), {"B"})

    def test_overlapping_segments(self):
        gold = {7, 9}
        corpus = [{6, 7}, {7, 8}, {9, 10}]
        for order in (corpus, [corpus[0], corpus[2], corpus[1]]):
            self.assertEqual(binary_ndcg5(order, gold, corpus), 1)
            self.assertEqual(coverage(order[:3], gold), 1)
        self.assertEqual(coverage(corpus[:2], gold), .5)
        self.assertEqual(coverage([corpus[0], corpus[2]], gold), 1)


if __name__ == "__main__":
    unittest.main()
