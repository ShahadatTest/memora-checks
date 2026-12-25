# SPDX-License-Identifier: Apache-2.0
"""Export the first hit per query from Weaviate search results."""

from collections.abc import Mapping
from uuid import UUID

from .. import _rows


def _first_id(objects: object, id_key: str) -> object:
    if not isinstance(objects, list) or not all(isinstance(obj, Mapping) for obj in objects):
        raise ValueError("Expected Weaviate results with a list of objects per query.")
    if not objects:
        return None

    first = objects[0]
    fields = first if id_key == "uuid" else first.get("properties")
    value = fields.get(id_key) if isinstance(fields, Mapping) else None
    if value is None:
        raise ValueError(f"The first Weaviate object needs an ID for {id_key!r}.")
    return str(value) if isinstance(value, UUID) else value


def to_cases(
    result: list[object],
    expected: list[str | int | None],
    *,
    questions: list[str],
    id_key: str = "uuid",
) -> list[dict]:
    """Pair Weaviate hit lists with expected IDs in query order.

    Pass a list of plain object mappings per query, with ``uuid`` and optional
    ``properties``. Set ``id_key`` to a property name to use a stable source ID
    instead of the UUID. An empty hit list records ``None``. Use the original
    questions or stable labels in both runs so reordered queries are detected.
    """
    if not isinstance(result, list):
        raise ValueError("Expected a list of Weaviate results, one per query.")
    if not isinstance(id_key, str) or not id_key:
        raise ValueError("Provide a nonempty Weaviate ID key.")
    if not isinstance(expected, list) or len(expected) != len(result):
        raise ValueError("Provide one expected ID or None per query.")
    if not isinstance(questions, list) or len(questions) != len(result):
        raise ValueError("Provide one question per query.")

    cases = [
        {"question": question, "expected": label, "actual": _first_id(objects, id_key)}
        for question, label, objects in zip(questions, expected, result, strict=True)
    ]
    return [
        {"question": row.question, "expected": row.expected, "actual": row.actual}
        for row in _rows(cases, observed=True)
    ]
