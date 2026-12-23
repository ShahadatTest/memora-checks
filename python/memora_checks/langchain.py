# SPDX-License-Identifier: Apache-2.0
"""Save what a LangChain app retrieved, so two versions can be compared question by question."""

from __future__ import annotations

import json
from collections.abc import Callable, Iterable, Mapping
from pathlib import Path
from threading import Lock

try:
    from langchain_core.callbacks import BaseCallbackHandler
except ImportError as exc:  # pragma: no cover
    raise ImportError('Install LangChain support with: pip install "memora-checks[langchain]"') from exc

__all__ = ["RetrievalRecorder"]


def _source(document) -> str:
    # A file or URL survives a rebuild of the index. Many vector stores give each chunk a new random id.
    source = (document.metadata or {}).get("source") or document.id
    if source is None:
        raise ValueError("A document has no source and no id. Pass source_id= to say how to name it.")
    return str(source)


class RetrievalRecorder(BaseCallbackHandler):
    """Write one JSON line per question: the question and the ranked IDs of the documents returned.

    Pass it in config={"callbacks": [recorder]}. Only the outer retriever is saved when one
    retriever calls others. A question is named by its text, or by metadata {"question_id": ...}
    when the app rewrites it. The file is replaced when the recorder is created. Nothing is sent.
    """

    # A recorder that fails in silence would leave a half-empty run that looks like a regression.
    raise_error = True
    run_inline = True

    def __init__(
        self,
        path: str | Path,
        *,
        relevant: Mapping[str, Iterable[str]] | None = None,
        source_id: Callable[..., str] = _source,
    ) -> None:
        self.path = Path(path)
        self.relevant = {question: list(ids) for question, ids in (relevant or {}).items()}
        self.source_id = source_id
        self._lock = Lock()
        self._seen: set[str] = set()
        self._parents: dict = {}
        self._questions: dict = {}
        self.path.write_text("", encoding="utf-8")

    def _open(self, run_id, parent_run_id) -> None:
        with self._lock:
            self._parents[run_id] = parent_run_id

    def _close(self, run_id) -> None:
        with self._lock:
            self._parents.pop(run_id, None)
            self._questions.pop(run_id, None)

    def on_chain_start(self, serialized, inputs, *, run_id, parent_run_id=None, **kwargs) -> None:
        self._open(run_id, parent_run_id)

    def on_chain_end(self, outputs, *, run_id, **kwargs) -> None:
        self._close(run_id)

    def on_chain_error(self, error, *, run_id, **kwargs) -> None:
        self._close(run_id)

    def on_retriever_start(self, serialized, query, *, run_id, parent_run_id=None, metadata=None, **kwargs) -> None:
        with self._lock:
            self._parents[run_id] = parent_run_id
            above = parent_run_id
            while above is not None and above not in self._questions:
                above = self._parents.get(above)
            if above is None:
                self._questions[run_id] = str((metadata or {}).get("question_id") or query)

    def on_retriever_error(self, error, *, run_id, **kwargs) -> None:
        self._close(run_id)

    def on_retriever_end(self, documents, *, run_id, **kwargs) -> None:
        with self._lock:
            question = self._questions.get(run_id)
        self._close(run_id)
        if question is None:
            return
        row = {"id": question}
        if question in self.relevant:
            row["relevant"] = self.relevant[question]
        row["retrieved"] = [self.source_id(document) for document in documents]
        line = json.dumps(row, ensure_ascii=False) + "\n"
        with self._lock:
            if question in self._seen:
                raise ValueError(
                    f"Already saved a result for {question!r}. "
                    'Give each question its own metadata {"question_id": ...}.'
                )
            self._seen.add(question)
            with self.path.open("a", encoding="utf-8") as stream:
                stream.write(line)
