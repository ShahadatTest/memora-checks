# SPDX-License-Identifier: Apache-2.0
"""Retrieval regression testing for LangChain.

Record the ranked sources a retriever or chain returns for your questions, then compare two versions
question by question. Recall can stay flat while a question loses its source; this names that question.
"""

from __future__ import annotations

import tempfile
from collections.abc import Callable, Iterable, Mapping
from pathlib import Path
from typing import Any

from memora_checks.langchain import RetrievalRecorder
from memora_checks.ranked import compare, load, text

__all__ = ["RetrievalRecorder", "record", "compare_retrievers", "report"]

Questions = Mapping[str, Iterable[str]] | Iterable[str]


def _labels(questions: Questions) -> dict[str, list[str] | None]:
    if isinstance(questions, Mapping):
        return {question: list(ids) for question, ids in questions.items()}
    return {question: None for question in questions}


def record(
    runnable: Any,
    questions: Questions,
    path: str | Path,
    *,
    source_id: Callable[..., str] | None = None,
    config: Mapping[str, Any] | None = None,
) -> Path:
    """Ask `runnable` every question and save the ranked source IDs, one JSON line each.

    `runnable` is a retriever, a vector store's `.as_retriever()`, or any chain that calls a retriever.
    `questions` is {question: [expected source, ...]} or only the questions. A document is named by
    `metadata["source"]`, then by its `id`; pass `source_id=lambda doc: ...` to use another field.
    The file at `path` is replaced. Nothing leaves the machine.
    """
    labels = _labels(questions)
    relevant = {question: ids for question, ids in labels.items() if ids is not None}
    kwargs = {"relevant": relevant}
    if source_id is not None:
        kwargs["source_id"] = source_id
    recorder = RetrievalRecorder(path, **kwargs)
    base = dict(config or {})
    callbacks = list(base.pop("callbacks", []) or [])
    for question in labels:
        runnable.invoke(question, config={**base, "callbacks": [*callbacks, recorder]})
    return Path(path)


def compare_retrievers(
    before: Any,
    after: Any,
    questions: Questions,
    *,
    k: int,
    source_id: Callable[..., str] | None = None,
    config: Mapping[str, Any] | None = None,
) -> dict:
    """Run both versions over the same questions and say which ones got worse in the first k results.

    Returns the same dict `memora-checks before.jsonl after.jsonl --k K --json` prints. With expected
    sources, `worse` lists the questions that lost one of them (each with the source and its rank before
    and after), `better`, `mixed` and `lower` the other outcomes, and `recall_before` / `recall_after` the
    means. Questions without expected sources are counted in `unlabeled`, and `changed` lists the ones
    whose first k results gained or lost a source. Pass the dict to `report()` for the text version.
    """
    with tempfile.TemporaryDirectory() as folder:
        paths = [Path(folder) / name for name in ("before.jsonl", "after.jsonl")]
        for runnable, path in zip((before, after), paths):
            record(runnable, questions, path, source_id=source_id, config=config)
        runs = [load(path) for path in paths]
    return compare(*runs, k)


def report(result: dict) -> str:
    """The text `memora-checks` prints for a `compare_retrievers()` result."""
    return text(result)
