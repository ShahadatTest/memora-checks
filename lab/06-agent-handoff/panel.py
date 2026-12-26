"""Prepare fresh-chat prompts and collect one private, self-reported trial locally."""
import argparse
import json
from pathlib import Path
import sys

import handoff as h


def write_once(path, content):
    if path.exists():
        h.require(path.read_bytes() == content.encode(), f"{path.name} changed. Start a new trial.")
    else:
        with path.open("xb") as out:
            out.write(content.encode())


def blank(path):
    if not path.exists():
        path.open("xb").close()


def read_reply(folder, key):
    path = folder / (key + ".txt")
    try:
        h.require(path.stat().st_size <= 16384, "File too large")
        raw = path.read_text(encoding="utf-8").strip()
        h.require(0 < len(raw) <= 500, "Expected between 1 and 500 characters")
        if key.startswith("start-"):
            h.split_source(raw)
        return raw
    except (ValueError, OSError) as error:
        raise ValueError(f"{folder.parent.name}/{key}.txt missing or invalid. Log failed attempts separately.") from error


def collect(folder, task, step):
    prompts, replies = folder / "prompts", folder / "replies"
    if step == "start":
        prompts.mkdir(parents=True, exist_ok=True)
        replies.mkdir(exist_ok=True)
    for app in h.APPS:
        for phase in ("start", "full"):
            key = f"{phase}-{app}"
            write_once(prompts / (key + ".txt"), task[phase] + "\n")
            blank(replies / (key + ".txt"))
    if step == "start":
        return
    source = {a: read_reply(replies, "start-" + a) for a in h.APPS}
    full = {a: read_reply(replies, "full-" + a) for a in h.APPS}
    # Bind all first-stage replies before revealing the follow-up prompts.
    write_once(folder / "first.sha256", h.fingerprint([source, full]) + "\n")
    for a, b in h.ROUTES:
        key = f"finish-{a}-to-{b}"
        prompt = h.receiver_prompt(task, source[a])
        write_once(prompts / (key + ".txt"), prompt + "\n")
        blank(replies / (key + ".txt"))
        if step == "score":
            yield dict(task=task["id"], version=h.VERSION, sender=a, recipient=b,
                       source=source[a], full=full[b], received=read_reply(replies, key))


def run(step, folder, task_id=None):
    deck = h.dataset()
    tasks = [t for t in deck["tasks"] if task_id is None or t["id"] == task_id]
    h.require(tasks, "Unknown task. Use handoff.py list.")
    folder = folder.resolve()
    repo = next((d for d in h.ROOT.parents if (d / ".git").exists()), h.ROOT)
    h.require(not folder.is_relative_to(repo), "Keep trial data outside the checkout.")
    manifest = folder / "trial.json"
    meta = dict(dataset_sha256=h.fingerprint(deck), tasks=[t["id"] for t in tasks], apps=h.APPS)
    if step == "start":
        folder.mkdir(mode=0o700, parents=True, exist_ok=False)
        write_once(manifest, h.canonical(meta) + "\n")
        write_once(folder / "notes.txt", "Private trial. Record the UTC time, exact model labels, "
                   "memory and tool settings, run order, failures and interruptions. Omit personal data.\n")
    else:
        h.require(manifest.is_file() and manifest.read_bytes() == (h.canonical(meta) + "\n").encode(),
                  "Check the trial directory, task selection and dataset version")
    rows = [row for t in tasks for row in collect(folder / t["id"], t, step)]
    if step != "score":
        return None
    out = folder / "records"
    out.mkdir(exist_ok=True)
    paths = []
    for row in rows:
        path = out / "{task}-{sender}-to-{recipient}.json".format(**row)
        write_once(path, h.canonical(row) + "\n")
        paths.append(path)
    return h.compare(paths, require_complete=task_id is None, details=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("step", choices=("start", "finish", "score"))
    p.add_argument("folder", type=Path, help="new private directory outside the repository")
    p.add_argument("--task", help="one task ID, or omit for all 12. Use the same option in all steps.")
    args = p.parse_args()
    try:
        report = run(args.step, args.folder, args.task)
        if report:
            print(json.dumps(report, indent=2))
        else:
            print("Open each new prompt in a fresh chat with the named app. For finish-A-to-B, use B.")
            print("Paste the complete reply in the matching replies file. Keep all trial files private.")
    except (OSError, ValueError) as error:
        p.exit(2, f"Cannot run. {error}\n")
