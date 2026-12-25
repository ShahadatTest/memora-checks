# SPDX-License-Identifier: Apache-2.0
"""Export the first hit per query from pgvector result rows."""

from collections.abc import Mapping

from .. import _rows


def _first_id(result: object) -> object:
    if not isinstance(result, list):
        raise ValueError("Expected a list of pgvector rows for each query.")
    if not result:
        return None

    first = result[0]
    if isinstance(first, Mapping):
        value = first.get("id")
    elif isinstance(first, tuple) and first:
        value = first[0]
    else:
        raise ValueError("Expected a tuple or a mapping for the first pgvector row.")
    if value is None:
        raise ValueError("The first pgvector row needs an ID.")
    return value


def to_cases(
    rows: list[object],
    expected: list[str | int | None],
    *,
    questions: list[str],
) -> list[dict]:
    """Pair pgvector query rows with expected IDs in query order.

    Pass one ``fetchall()`` list per query. Select ``id`` as the first column
    for tuple rows or name it ``id`` for mapping rows. The first row supplies
    the actual ID and an empty list supplies ``None``. Use the same questions
    or stable labels in both runs so reordered queries are detected.
    """
    if not isinstance(rows, list):
        raise ValueError("Expected a list of pgvector results, one per query.")
    if not isinstance(expected, list) or len(expected) != len(rows):
        raise ValueError("Provide one expected ID or None per query.")
    if not isinstance(questions, list) or len(questions) != len(rows):
        raise ValueError("Provide one question per query.")

    cases = [
        {"question": question, "expected": label, "actual": _first_id(result)}
        for question, label, result in zip(questions, expected, rows, strict=True)
    ]
    return [
        {"question": row.question, "expected": row.expected, "actual": row.actual}
        for row in _rows(cases, observed=True)
    ]
