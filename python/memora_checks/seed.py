# SPDX-License-Identifier: Apache-2.0
"""Pick the questions to keep checking from what people really asked. Standard library only, no model, no network.

    memora-checks seed queries.jsonl --count 10 --out questions.txt
    memora-checks init --questions questions.txt

Reads a query log (JSON Lines, a JSON list, CSV with a header, or one question per line), keeps what was asked
most, spreads the picks so they do not all start the same way, and drops anything that looks like a person:
an e-mail address, a phone number, a long run of digits, a URL with a query string. The log itself never leaves
your machine; only the lines you pick are written, and you read them before they go anywhere.
"""

from __future__ import annotations

import csv
import io
import json
import re
from collections import Counter
from pathlib import Path

ASKED = ("question", "query", "q", "text", "prompt", "query_text", "search_query", "user_query", "query_str",
         "user_question", "input", "message", "content")
PERSONAL = re.compile(
    r"[\w.+-]+@[\w-]+\.[\w.-]+"            # e-mail
    r"|\+?\d[\d\s().-]{7,}\d"               # phone
    r"|\b\d{6,}\b"                          # account, order or card number
    r"|https?://\S*\?\S+"                   # URL with a query string
    r"|\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b",   # IBAN
    re.I,
)
PER_OPENING = 2  # at most this many picks that start with the same two words


def _texts(rows: list, field: str | None) -> list[str]:
    out = []
    for row in rows:
        if isinstance(row, str):
            out.append(row)
        elif isinstance(row, dict):
            names = (field,) if field else ASKED
            value = next((row[name] for name in names if isinstance(row.get(name), str)), None)
            if value is None and field:
                raise ValueError(f"a row has no text in {field!r}")
            if value is not None:
                out.append(value)
    return out


def read(path: str | Path, field: str | None = None) -> list[str]:
    """Every query in the file, as typed: JSON Lines, a JSON list or object with a list, CSV with a header, or lines."""
    text = Path(path).read_text(encoding="utf-8-sig")
    suffix = Path(path).suffix.lower()
    if suffix == ".jsonl" or (suffix == ".json" and "\n" in text.strip() and text.lstrip()[:1] == "{"):
        rows = [json.loads(line) for line in text.splitlines() if line.strip()]
        return _texts(rows, field)
    if suffix == ".json":
        whole = json.loads(text)
        if isinstance(whole, dict):
            whole = next((value for value in whole.values() if isinstance(value, list)), [])
        if not isinstance(whole, list):
            raise ValueError("the JSON file holds no list of rows")
        return _texts(whole, field)
    if suffix in (".csv", ".tsv"):
        reader = csv.DictReader(io.StringIO(text), delimiter="\t" if suffix == ".tsv" else ",")
        if not reader.fieldnames:
            return []
        names = (field,) if field else ASKED
        column = next((name for name in names if name in reader.fieldnames), None)
        if column is None:
            raise ValueError(f"no column named {' or '.join(names)} in {Path(path).name}; pass --field")
        return [row[column] for row in reader if row.get(column)]
    return [line for line in text.splitlines()]


def pick(queries: list[str], count: int = 10) -> list[dict]:
    """The questions to keep, most asked first and not all alike. Each item: question, asked (times), skipped reason."""
    if count < 1:
        raise ValueError("count must be at least 1")
    seen: dict[str, str] = {}
    times: Counter = Counter()
    for raw in queries:
        q = " ".join(str(raw).split())
        key = q.casefold().rstrip("?!. ")
        if not (5 <= len(q) <= 300) or len(key) < 4 or PERSONAL.search(q):
            continue
        seen.setdefault(key, q)
        times[key] += 1
    ranked = sorted(times, key=lambda key: (-times[key], -len(seen[key]), seen[key]))
    chosen, openings = [], Counter()
    for key in ranked:
        opening = " ".join(key.split()[:2])
        if openings[opening] >= PER_OPENING:
            continue
        openings[opening] += 1
        chosen.append(key)
        if len(chosen) == count:
            break
    if len(chosen) < count:  # Not enough different openings: fill with the next most asked anyway.
        for key in ranked:
            if key not in chosen:
                chosen.append(key)
                if len(chosen) == count:
                    break
    return [{"question": seen[key], "asked": times[key]} for key in chosen]


def summary(total: int, kept: int, picked: list[dict]) -> str:
    return (f"{total} queries read, {kept} distinct after dropping what looks personal, {len(picked)} picked"
            + (f" (asked {picked[0]['asked']} to {picked[-1]['asked']} times)" if picked else ""))
