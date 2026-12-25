# SPDX-License-Identifier: Apache-2.0
import unittest

from memora_checks.adapters.pgvector import to_cases


class PgvectorAdapterTest(unittest.TestCase):
    def test_first_tuple_uses_the_id_column(self):
        rows = [[(7, 0.1), (8, 0.2)]]
        self.assertEqual(
            to_cases(rows, ["8"], questions=["First"]),
            [{"question": "First", "expected": "8", "actual": "7"}],
        )

    def test_first_dictionary_uses_id_and_empty_query_abstains(self):
        rows = [[{"distance": 0.1, "id": "returns"}, {"id": "shipping"}], []]
        self.assertEqual(
            to_cases(rows, ["returns", None], questions=["First", "Second"]),
            [
                {"question": "First", "expected": "returns", "actual": "returns"},
                {"question": "Second", "expected": None, "actual": None},
            ],
        )

    def test_rejects_mismatched_lengths(self):
        with self.assertRaisesRegex(ValueError, "Provide one expected ID"):
            to_cases([[]], [], questions=["First"])
        with self.assertRaisesRegex(ValueError, "Provide one question"):
            to_cases([[]], [None], questions=["First", "Second"])

    def test_questions_are_required(self):
        with self.assertRaises(TypeError):
            to_cases([[]], [None])
        with self.assertRaisesRegex(ValueError, "Provide one question"):
            to_cases([[]], [None], questions=None)

    def test_rejects_malformed_results_and_missing_ids(self):
        for result in (None, [()], [["returns"]], [{"distance": 0.1}], [(None, 0.1)]):
            with self.subTest(result=result), self.assertRaises(ValueError):
                to_cases([result], ["returns"], questions=["First"])
