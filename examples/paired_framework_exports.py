# SPDX-License-Identifier: Apache-2.0
"""Local adapters for explicitly labeled top-1 retrieval observations.

No framework imports, network calls, or inference. This is intentionally a
narrow interoperability example, not an official framework plugin.
"""
import json
from pathlib import Path
from memora_checks import collect, check


def _source(value):
    if isinstance(value, str) and value.strip():
        return value.strip()
    raise ValueError("A reviewed nonempty stable source ID is required")


def _questions(labels):
    questions = [row["question"] for row in labels]
    if not questions or any(not isinstance(q, str) or not q or q != q.strip() for q in questions):
        raise ValueError("Provide nonempty, trimmed questions")
    if len(set(questions)) != len(questions):
        raise ValueError("This example requires globally unique questions")
    return questions


def _error_free(row, response):
    if row.get("error") or response.get("error"):
        raise ValueError("An execution error is not an abstention")


def from_promptfoo_jsonl(labels, rows):
    """One exported result per reviewed test; provider output is an explicit JSON envelope."""
    questions = _questions(labels)
    result = {}
    for row in rows:
        index = row.get("testIdx")
        if type(index) is not int or not 0 <= index < len(questions) or index in result:
            raise ValueError("Unknown or duplicate testIdx; select exactly one provider/prompt")
        response = row.get("response")
        if not isinstance(response, dict):
            raise ValueError("Missing provider response")
        _error_free(row, response)
        output = response.get("output")
        if isinstance(output, str):
            output = json.loads(output)
        if not isinstance(output, dict) or set(output) != {"question", "knowledge_id"}:
            raise ValueError("Provider must emit question and knowledge_id explicitly")
        if output["question"] != questions[index]:
            raise ValueError("Result does not match reviewed test case")
        value = output["knowledge_id"]
        result[index] = None if value is None else _source(value)
    if set(result) != set(range(len(questions))):
        raise ValueError("Missing cases; incomplete runs cannot be compared")
    observations = dict(zip(questions, (result[i] for i in range(len(questions)))))
    return collect(labels, observations.__getitem__)


def read_promptfoo_jsonl(path):
    with Path(path).open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]


def from_deepeval_cases(labels, cases):
    """Consume LLMTestCase objects with RetrievedContextData.source as stable ID.

    Empty retrieval_context means an observed abstention. None means missing
    observation, not abstention. Never infer source IDs from retrieved text.
    """
    questions = _questions(labels)
    result = {}
    for case in cases:
        question = case.input
        if question not in questions or question in result:
            raise ValueError("Unknown or duplicate test case")
        context = case.retrieval_context
        if not isinstance(context, list):
            raise ValueError("Missing retrieval observation")
        if not context:
            result[question] = None
        else:
            first = context[0]
            result[question] = _source(getattr(first, "source", None))
    if set(result) != set(questions):
        raise ValueError("Missing cases; incomplete runs cannot be compared")
    return collect(labels, result.__getitem__)


def compare(baseline, candidate, *, min_accuracy):
    return check(baseline, candidate, max_regressions=0, min_accuracy=min_accuracy)


if __name__ == "__main__":
    # Offline contract tests only. SimpleNamespace models the documented DeepEval
    # attributes; this does not instantiate DeepEval or run Promptfoo.
    from types import SimpleNamespace as N
    labels = [
        {"question": "returns", "expected": "returns:v2"},
        {"question": "billing", "expected": "billing:v1"},
        {"question": "unknown", "expected": None},
    ]
    versions = [
        ("returns:v2", "billing:old", None),
        ("returns:v1", "billing:v1", None),
        ("returns:v2", "billing:v1", None),
    ]

    def prompt_rows(values):
        return [{"testIdx": i, "response": {"output": json.dumps({
            "question": label["question"], "knowledge_id": values[i]
        })}} for i, label in enumerate(labels)]

    def deep_rows(values):
        return [N(input=row["question"], retrieval_context=[] if v is None else [N(source=v)])
                for row, v in zip(labels, values)]

    assertions = 0
    for name, builder, adapter in [
        ("promptfoo-jsonl", prompt_rows, from_promptfoo_jsonl),
        ("deepeval-case-contract", deep_rows, from_deepeval_cases),
    ]:
        baseline, bad, fixed = [adapter(labels, builder(v)) for v in versions]
        for candidate, expected in [(bad, (2, 2, 1, 1, False)), (fixed, (2, 3, 1, 0, True))]:
            report = compare(baseline, candidate, min_accuracy=66)
            actual = (report.baseline_correct, report.correct, report.wins, report.losses, report.passed)
            assert actual == expected, (name, actual)
            assertions += 1
        for invalid in [builder(versions[0])[:-1], builder(versions[0]) + builder(versions[0])[:1]]:
            try:
                adapter(labels, invalid)
            except ValueError:
                assertions += 1
            else:
                raise AssertionError("Invalid coverage accepted")
        print(name, "FAIL -> PASS; missing and duplicate cases rejected")

    invalid_prompt = prompt_rows(versions[0])
    invalid_prompt[0]["response"]["error"] = "synthetic error"
    invalid_deep = deep_rows(versions[0])
    invalid_deep[0].retrieval_context = None
    invalid_deep_source = deep_rows(versions[0])
    invalid_deep_source[0].retrieval_context = ["unlabeled retrieved text"]
    for invalid, adapter in [(invalid_prompt, from_promptfoo_jsonl),
                             (invalid_deep, from_deepeval_cases),
                             (invalid_deep_source, from_deepeval_cases)]:
        try:
            adapter(labels, invalid)
        except ValueError:
            assertions += 1
        else:
            raise AssertionError("Missing source or execution error accepted")
    print(f"{assertions} offline contract assertions passed")
