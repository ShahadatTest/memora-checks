# SPDX-License-Identifier: Apache-2.0
import unittest
from uuid import UUID

from memora_checks.adapters.weaviate import to_cases


class WeaviateAdapterTest(unittest.TestCase):
    def test_first_uuid_and_empty_result(self):
        first = UUID("00000000-0000-0000-0000-000000000001")
        second = UUID("00000000-0000-0000-0000-000000000002")
        result = [[{"uuid": first, "properties": {}}, {"uuid": second, "properties": {}}], []]
        self.assertEqual(
            to_cases(result, [str(second), None], questions=["First", "Second"]),
            [
                {"question": "First", "expected": str(second), "actual": str(first)},
                {"question": "Second", "expected": None, "actual": None},
            ],
        )

    def test_read_id_from_properties(self):
        result = [[{"uuid": "unused", "properties": {"source_id": 7}}]]
        self.assertEqual(
            to_cases(result, ["7"], questions=["First"], id_key="source_id"),
            [{"question": "First", "expected": "7", "actual": "7"}],
        )

    def test_questions_are_required(self):
        result = [[{"uuid": "first"}]]
        with self.assertRaises(TypeError):
            to_cases(result, ["first"])
        with self.assertRaisesRegex(ValueError, "Provide one question"):
            to_cases(result, ["first"], questions=None)

    def test_rejects_mismatched_lengths(self):
        result = [[{"uuid": "first"}]]
        with self.assertRaisesRegex(ValueError, "Provide one expected ID"):
            to_cases(result, [], questions=["First"])
        with self.assertRaisesRegex(ValueError, "Provide one question"):
            to_cases(result, ["first"], questions=["First", "Second"])

    def test_rejects_malformed_objects_and_missing_ids(self):
        for result in ({}, [{"uuid": "first"}], [[None]], [[{"uuid": None}]], [[{}]]):
            with self.subTest(result=result), self.assertRaises(ValueError):
                to_cases(result, ["first"], questions=["First"])
        with self.assertRaisesRegex(ValueError, "source_id"):
            to_cases([[{"uuid": "first", "properties": {}}]], ["first"],
                     questions=["First"], id_key="source_id")
