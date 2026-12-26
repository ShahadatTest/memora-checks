"""Verify the frozen bilingual tasks, local evidence index, HTML and offline download."""
import argparse
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from handoff import ROOT, canonical, dataset, fingerprint, require
import trail

FROZEN = "9d67e2047ab0e87cfa77b6fbe5554c334b0c57bdff7799c999de62b1f0f35079"
FILES = ("runner.html", "README.md", "challenge.svg", "TRAIL.md", "trail.py", "trail.json",
         "scenarios.json", "handoff.py", "panel.py", "test_handoff.py", "CITATION.cff")


def package(write=False):
    deck = dataset()
    require(fingerprint(deck) == FROZEN, "Task data or prompts changed. Version the study first.")
    trail.verify(None)
    runner = ROOT / "runner.html"
    html = runner.read_text(encoding="utf-8")
    tag = '<script id="data" type="application/json">'
    require(html.count(tag) == 1 and "</script>" in html.split(tag)[1], "Missing task data")
    start, end = html.split(tag)
    data = canonical(deck).replace("<", "\\u003c")
    built = start + tag + data + "</script>" + end.partition("</script>")[2]
    if write:
        runner.write_bytes(built.encode())
    require(runner.read_text(encoding="utf-8") == built, "Runner differs from prompt set")
    kit = {f: (ROOT / f).read_text(encoding="utf-8").encode() for f in FILES}
    for f in ("LICENSE", "NOTICE"):
        kit[f] = (ROOT.parents[1] / f).read_text(encoding="utf-8").encode()
    archive = ROOT / "memora-lab-06.zip"
    if write:
        with ZipFile(archive, "w") as out:
            for name, content in kit.items():
                info = ZipInfo(name, (2026, 12, 26, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                out.writestr(info, content, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(archive) as saved:
        require(saved.namelist() == list(kit), "Unexpected ZIP entries")
        for name, content in kit.items():
            require(saved.read(name) == content, f"Stale kit entry {name}")
    print("Verified 12 task variants, browser data and ZIP. No agent runs.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true", help="refresh browser data and offline ZIP")
    mode.add_argument("--check", action="store_true", help="check existing files (default)")
    package(parser.parse_args().write)
