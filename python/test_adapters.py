# SPDX-License-Identifier: Apache-2.0
import unittest

from memora_checks import check
from memora_checks.adapters.chroma import to_cases


class ChromaAdapterTest(unittest.TestCase):
    def test_first_hit_per_question_and_empty_results(self):
        result = {
            "ids": [["shipping", "returns"], [], ["contact"]],
            "documents": [["Ship", "Return"], [], ["Contact"]],
        }
        questions = ["How do I return it?", "Is it free?", "Who do I call?"]
        self.assertEqual(
            to_cases(result, ["returns", None, "contact"], questions=questions),
            [
                {"question": questions[0], "expected": "returns", "actual": "shipping"},
                {"question": questions[1], "expected": None, "actual": None},
                {"question": questions[2], "expected": "contact", "actual": "contact"},
            ],
        )

    def test_questions_are_required(self):
        with self.assertRaises(TypeError):
            to_cases({"ids": [["a"]]}, ["a"])

    def test_none_questions_are_rejected(self):
        with self.assertRaises(ValueError):
            to_cases({"ids": [["a"]]}, ["a"], questions=None)

    def test_stable_labels_work_with_paired_checks(self):
        questions = ["first", "second"]
        before = to_cases({"ids": [["a"], []]}, ["a", None], questions=questions)
        after = to_cases({"ids": [["b"], []]}, ["a", None], questions=questions)
        self.assertEqual(check(before, after).losses, 1)

    def test_reordered_queries_cannot_be_compared(self):
        before = to_cases({"ids": [["a"], ["b"]]}, ["a", "b"], questions=["A", "B"])
        after = to_cases({"ids": [["b"], ["a"]]}, ["b", "a"], questions=["B", "A"])
        with self.assertRaisesRegex(ValueError, "Question order differs"):
            check(before, after)

    def test_rejects_mismatched_lengths(self):
        with self.assertRaises(ValueError):
            to_cases({"ids": [["a"], []]}, ["a"], questions=["A", "B"])
        with self.assertRaises(ValueError):
            to_cases({"ids": [["a"]]}, ["a"], questions=["Q1", "Q2"])

    def test_rejects_missing_or_flat_ids(self):
        for result in ({}, {"ids": None}, {"ids": ["abc"]}):
            with self.subTest(result=result), self.assertRaises(ValueError):
                to_cases(result, ["abc"], questions=["A"])
