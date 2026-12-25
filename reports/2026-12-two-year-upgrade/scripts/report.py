"""Count lost and found questions per project from raw/ and write lost.jsonl + table.md. usage: report.py RAW_DIR DATA_DIR OUT_DIR"""
import json, sys
from math import comb
from pathlib import Path
raw, data, out = map(Path, sys.argv[1:4]); K = 5
rows = lambda f: {r["id"]: r for r in map(json.loads, open(f, encoding="utf-8"))}
def runs(d): return [rows(f) for f in sorted(d.glob("*.jsonl"))]
def sign(a, b):
    n = a + b
    return 1.0 if n == 0 else min(1.0, 2 * sum(comb(n, i) for i in range(min(a, b) + 1)) / 2 ** n)
def got(r, s): return s in r["retrieved"][:K]
table = ["| Project | Questions | Runs | Source in first 5, old | new | Lost | Found | Sign test p | Lost also with documents reversed | Unstable | Errors old/new |", "|---|---|---|---|---|---|---|---|---|---|---|"]
lost_rows = []
for p in sorted(raw.iterdir()):
    if not p.is_dir() or p.name == "causes": continue
    for d in sorted(p.iterdir()):
        old, new = runs(d / "old"), runs(d / "new")
        if len(old) < 3 or len(new) < 3: print("incomplete", d, len(old), len(new)); continue
        orev, nrev = runs(d / "old-reverse"), runs(d / "new-reverse")
        lost, found, unstable, keep = [], [], 0, 0
        for q in old[0]:
            for s in old[0][q]["relevant"]:
                o, n = [got(r[q], s) for r in old], [got(r[q], s) for r in new]
                if len(set(o)) > 1 or len(set(n)) > 1: unstable += 1
                if all(o) and not any(n):
                    lost.append((q, s))
                    also = bool(orev and nrev) and got(orev[0][q], s) and not got(nrev[0][q], s); keep += also
                    rk = lambda r: r["retrieved"].index(s) + 1 if s in r["retrieved"] else None
                    lost_rows.append({"project": p.name, "data": d.name, "id": q, "question": old[0][q]["question"], "source": s, "old_rank": rk(old[0][q]), "new_rank": rk(new[0][q]), "also_reversed": also, "old_first5": old[0][q]["retrieved"][:5], "new_first5": new[0][q]["retrieved"][:5]})
                if not any(o) and all(n): found.append((q, s))
        ql, qf = {q for q, _ in lost}, {q for q, _ in found}; both = ql & qf
        hit = lambda rs: sum(any(got(r, s) for s in r["relevant"]) for r in rs[0].values())
        a, b = len(ql - both), len(qf - both); N = len(old[0])
        table.append(f"| {p.name} | {d.name} | 3+3 | {hit(old)}/{N} | {hit(new)}/{N} | {len(ql)} | {len(qf)} | {sign(a,b):.3f} | {keep}/{len(lost)} | {unstable} | {sum('error' in r for r in old[0].values())}/{sum('error' in r for r in new[0].values())} |")
out.mkdir(parents=True, exist_ok=True)
(out / "table.md").write_text("\n".join(table) + "\n")
(out / "lost.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in lost_rows), encoding="utf-8")
print("\n".join(table))
