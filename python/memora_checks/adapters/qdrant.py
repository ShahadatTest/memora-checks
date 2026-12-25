# SPDX-License-Identifier: Apache-2.0
"""Export the first hit per query from Qdrant search results."""

from collections.abc import Mapping

from .. import _rows


def _points(result: object) -> list[Mapping[str, object]]:
    if isinstance(result, Mapping):
        result = result.get("points")
    if not isinstance(result, list) or not all(isinstance(point, Mapping) for point in result):
        raise ValueError("Expected Qdrant results with a list of points per query.")
    if any("id" not in point for point in result):
        raise ValueError("Every Qdrant point needs an id.")
    return result


def to_cases(
    results: list[object],
    expected: list[str | int | None],
    *,
    questions: list[str] | None = None,
) -> list[dict]:
    """Pair Qdrant hit lists with expected IDs in query order.

    Pass one list of ScoredPoint-like dicts per query, from ``search`` or from
    ``query_points(...).points``. Each point must be a mapping with an ``id``.
    A dict with a ``points`` list is also accepted for each query.
    Pass the original query texts or stable labels as questions. Without them,
    queries are identified by position, so the order must be identical across runs.
    """
    if not isinstance(results, list):
        raise ValueError("Expected a list of Qdrant results, one per query.")
    points = [_points(result) for result in results]
    if not isinstance(expected, list) or len(expected) != len(points):
        raise ValueError("Provide one expected ID or None per query.")
    if questions is None:
        questions = [f"query-{i + 1}" for i in range(len(points))]
    if not isinstance(questions, list) or len(questions) != len(points):
        raise ValueError("Provide one question per query.")

    cases = [
        {"question": question, "expected": label, "actual": hits[0]["id"] if hits else None}
        for question, label, hits in zip(questions, expected, points, strict=True)
    ]
    return [
        {"question": row.question, "expected": row.expected, "actual": row.actual}
        for row in _rows(cases, observed=True)
    ]
