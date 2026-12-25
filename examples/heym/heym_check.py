"""Ask your Heym search workflow each test question, then let the Memora template compare it with your saved run.

    python heym_check.py baseline.json          compare; exits 0 on PASS, 1 on BLOCK, 2 if something failed
    python heym_check.py baseline.json --save   run the questions and save the answers as the new baseline

baseline.json is a list of {"question", "expected", "actual"}. "expected" is a document ID, or null when nothing
in the store answers the question. "actual" may be left out before the first --save.

Environment: HEYM_URL, SEARCH_WORKFLOW, SEARCH_TOKEN, GATE_WORKFLOW, GATE_TOKEN. Optional: DOC_ID_FIELD (doc_id).
"""
import json
import os
import sys
import urllib.error
import urllib.request


def call(workflow, token, body):
    request = urllib.request.Request(
        f"{os.environ['HEYM_URL'].rstrip('/')}/api/workflows/{workflow}/execute",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}", "X-Trigger-Source": "memora-check"},
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        if response.status != 200:
            raise ValueError(f"workflow {workflow} answered {response.status}, so this run has no result yet")
        return json.loads(response.read())


def first_document(question, field):
    answer = call(os.environ["SEARCH_WORKFLOW"], os.environ["SEARCH_TOKEN"], {"question": question})
    results = answer.get("results")
    if not isinstance(results, list):
        raise ValueError(f"the search workflow returned no 'results' list for: {question}")
    return results[0]["metadata"][field] if results else None


def main():
    args = [a for a in sys.argv[1:] if a != "--save"]
    if len(args) != 1:
        sys.exit(__doc__)
    try:
        with open(args[0], encoding="utf-8") as file:
            baseline = json.load(file)
        field = os.environ.get("DOC_ID_FIELD", "doc_id")
        now = [{"question": c["question"], "expected": c["expected"], "actual": first_document(c["question"], field)} for c in baseline]
        if "--save" in sys.argv:
            with open(args[0], "w", encoding="utf-8") as file:
                json.dump(now, file, ensure_ascii=False, indent=2)
            print(f"Saved {len(now)} answers. {sum(c['actual'] == c['expected'] for c in now)} match what you expect.")
            return 0
        if any("actual" not in case for case in baseline):
            raise ValueError("there is no saved run yet, run this once with --save")
        gate = call(os.environ["GATE_WORKFLOW"], os.environ["GATE_TOKEN"], {"baseline": baseline, "candidate": now, "minAccuracy": 0})
        if gate.get("decision") not in ("PASS", "BLOCK"):
            raise ValueError(f"the Memora workflow returned no decision: {json.dumps(gate)[:200]}")
        lines = [f"Memora: {gate['decision']} ({gate['report']['losses']} worse, {gate['report']['wins']} better, {len(now)} questions)"]
        for old, new in zip(baseline, now):
            if old["actual"] == old["expected"] != new["actual"]:
                lines.append(f"  WORSE {old['question']}: expected {old['expected'] or 'no document'}, now {new['actual'] or 'nothing'}")
        print("\n".join(lines))
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as file:
                file.write("```text\n" + "\n".join(lines) + "\n```\n")
        return 0 if gate["decision"] == "PASS" else 1
    except (OSError, KeyError, TypeError, ValueError, urllib.error.URLError) as error:
        print(f"Could not compare: {type(error).__name__}: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
