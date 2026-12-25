# SPDX-License-Identifier: Apache-2.0
"""Export the first hit per query from Pinecone results."""

from collections.abc import Mapping

from .. import _rows


def _matches(response: object) -> list[Mapping[str, object]]:
    if isinstance(response, Mapping):
        response = response.get("matches")
    if not isinstance(response, list) or not all(isinstance(match, Mapping) for match in response):
        raise ValueError("Expected Pinecone results with a list of matches per query.")
    if any(match.get("id") is None for match in response):
        raise ValueError("Every Pinecone match needs an id.")
    return response


def to_cases(
    responses: list[object],
    expected: list[str | int | None],
    *,
    questions: list[str],
) -> list[dict]:
    """Pair Pinecone query responses with expected IDs in query order.

    Pass one dictionary with a ``matches`` list, or the list itself, per query.
    The first match's ``id`` is used and an empty list records ``None``. Use the
    original questions or stable labels in both runs so reordering is detected.
    """
    if not isinstance(responses, list):
        raise ValueError("Expected a list of Pinecone responses, one per query.")
    if not isinstance(expected, list) or len(expected) != len(responses):
        raise ValueError("Provide one expected ID or None per query.")
    if not isinstance(questions, list) or len(questions) != len(responses):
        raise ValueError("Provide one question per query.")

    cases = [
        {"question": question, "expected": label, "actual": hits[0]["id"] if hits else None}
        for question, label, hits in zip(questions, expected, map(_matches, responses), strict=True)
    ]
    return [
        {"question": row.question, "expected": row.expected, "actual": row.actual}
        for row in _rows(cases, observed=True)
    ]
