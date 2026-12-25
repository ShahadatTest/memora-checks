# SPDX-License-Identifier: Apache-2.0
"""Export the first hit per query from a Chroma collection.query result."""

from collections.abc import Mapping

from .. import _rows


def to_cases(
    result: Mapping[str, object],
    expected: list[str | int | None],
    *,
    questions: list[str],
) -> list[dict]:
    """Pair Chroma's ID lists with expected IDs in query order.

    Pass the original query texts or stable labels as questions, one per query.
    Use the same labels in both runs so reordered queries are detected.
    """
    ids = result.get("ids")
    if not isinstance(ids, list) or not all(isinstance(hits, list) for hits in ids):
        raise ValueError("Expected Chroma query results with a list of ID lists in 'ids'.")
    if not isinstance(expected, list) or len(expected) != len(ids):
        raise ValueError("Provide one expected ID or None per query.")
    if not isinstance(questions, list) or len(questions) != len(ids):
        raise ValueError("Provide one question per query.")

    cases = [
        {"question": question, "expected": label, "actual": hits[0] if hits else None}
        for question, label, hits in zip(questions, expected, ids, strict=True)
    ]
    return [
        {"question": row.question, "expected": row.expected, "actual": row.actual}
        for row in _rows(cases, observed=True)
    ]
