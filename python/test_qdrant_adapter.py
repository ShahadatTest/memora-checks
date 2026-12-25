# SPDX-License-Identifier: Apache-2.0
import unittest

from memora_checks import Report, check
from memora_checks.adapters.qdrant import to_cases


class QdrantAdapterTest(unittest.TestCase):
    def test_first_hit_per_query_and_empty_result_is_abstention(self):
        results = [
            [{"id": "shipping", "score": 0.91}, {"id": "returns", "score": 0.82}],
            [],
            [{"id": "contact"}],
        ]
        questions = ["How do I return it?", "Is it free?", "Who do I call?"]
        self.assertEqual(
            to_cases(results, ["returns", None, "contact"], questions=questions),
            [
                {"question": questions[0], "expected": "returns", "actual": "shipping"},
                {"question": questions[1], "expected": None, "actual": None},
                {"question": questions[2], "expected": "contact", "actual": "contact"},
            ],
        )

    def test_query_points_response_dicts_are_accepted(self):
        results = [{"points": [{"id": 7, "score": 0.9}]}, {"points": []}]
        self.assertEqual(
            to_cases(results, ["7", None], questions=["A", "B"]),
            [
                {"question": "A", "expected": "7", "actual": "7"},
                {"question": "B", "expected": None, "actual": None},
            ],
        )

    def test_questions_are_required(self):
        with self.assertRaises(TypeError):
            to_cases([[{"id": "a"}]], ["a"])

    def test_none_questions_are_rejected(self):
        with self.assertRaises(ValueError):
            to_cases([[{"id": "a"}]], ["a"], questions=None)

    def test_stable_labels_work_with_paired_checks(self):
        questions = ["first", "second"]
        before = to_cases([[{"id": "a"}], []], ["a", None], questions=questions)
        after = to_cases([[{"id": "b"}], []], ["a", None], questions=questions)
        report = check(before, after)
        self.assertIsInstance(report, Report)
        self.assertEqual(report.losses, 1)
        self.assertEqual(report.accuracy, 0.5)

    def test_reordered_queries_cannot_be_compared(self):
        before = to_cases([[{"id": "a"}], [{"id": "b"}]], ["a", "b"], questions=["A", "B"])
        after = to_cases([[{"id": "b"}], [{"id": "a"}]], ["b", "a"], questions=["B", "A"])
        with self.assertRaisesRegex(ValueError, "Question order differs"):
            check(before, after)

    def test_rejects_missing_points_and_mismatched_lengths(self):
        for results in ({}, [None], ["not a point"], [[{"score": 0.5}]], [{"id": "a"}]):
            with self.subTest(results=results), self.assertRaises(ValueError):
                to_cases(results, ["a"], questions=["A"])
        with self.assertRaises(ValueError):
            to_cases([[{"id": "a"}], []], ["a"], questions=["A", "B"])
        with self.assertRaises(ValueError):
            to_cases([[{"id": "a"}]], ["a"], questions=["Q1", "Q2"])
        with self.assertRaises(ValueError):
            to_cases([], [], questions=[])


if __name__ == "__main__":
    unittest.main()
