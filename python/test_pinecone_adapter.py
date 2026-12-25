# SPDX-License-Identifier: Apache-2.0
import unittest

from memora_checks.adapters.pinecone import to_cases


class PineconeAdapterTest(unittest.TestCase):
    def test_response_dicts_and_bare_lists_keep_the_first_match(self):
        responses = [
            {"matches": [{"id": "shipping", "score": 0.91}, {"id": "returns", "score": 0.82}]},
            [{"id": "contact"}],
        ]
        self.assertEqual(
            to_cases(responses, ["returns", "contact"], questions=["First", "Second"]),
            [
                {"question": "First", "expected": "returns", "actual": "shipping"},
                {"question": "Second", "expected": "contact", "actual": "contact"},
            ],
        )

    def test_empty_matches_record_an_abstention(self):
        self.assertEqual(
            to_cases([{"matches": []}, []], [None, None], questions=["First", "Second"]),
            [
                {"question": "First", "expected": None, "actual": None},
                {"question": "Second", "expected": None, "actual": None},
            ],
        )

    def test_rejects_invalid_matches_and_missing_ids(self):
        for response in ({}, {"matches": None}, {"matches": [None]}):
            with self.subTest(response=response), self.assertRaisesRegex(ValueError, "list of matches"):
                to_cases([response], ["returns"], questions=["First"])
        for match in ({"score": 0.9}, {"id": None}):
            with self.subTest(match=match), self.assertRaisesRegex(ValueError, "needs an id"):
                to_cases([[match]], ["returns"], questions=["First"])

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
