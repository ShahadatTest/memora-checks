"""Draw chart.svg from results.txt. Python 3.11+ standard library, deterministic output.

Run `python score.py > results.txt` first (or keep the frozen file), then `python chart.py`.
"""
import ast
import re
from pathlib import Path

ROWS = []
for line in Path("results.txt").read_text().splitlines():
    m = re.match(r"(\w+) combined (\{.*\})", line)
    if m:
        ROWS.append((m.group(1), ast.literal_eval(m.group(2))))

LABEL = {"dense": "Dense (MiniLM)", "hybrid": "Hybrid (RRF)", "rerank": "Rerank BM25 top 10"}
W, H = 760, 300
LEFT, TOP, BAR_H, GAP = 190, 70, 26, 18
SCALE = 4.2  # px per query
INK, MUTED, DOWN, UP, OUT = "#1b1b1f", "#6b6b76", "#c8392b", "#2f7d4f", "#8a1c1c"

out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
       f'font-family="ui-sans-serif, system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">',
       f'<rect width="{W}" height="{H}" fill="#ffffff"/>',
       f'<text x="20" y="30" font-size="17" font-weight="600" fill="{INK}">Same 623 BEIR queries, three retrieval changes: '
       f'how many first hits moved</text>',
       f'<text x="20" y="50" font-size="12" fill="{MUTED}">SciFact + NFCorpus, BM25 baseline vs candidate at k=10. '
       f'Rerank keeps Recall@10 identical by design, and still moves 191 first hits.</text>']

y = TOP
for mode, r in ROWS:
    down, up, out3 = r["down"], r["up"], r["out3"]
    out.append(f'<text x="{LEFT-10}" y="{y+BAR_H/2+1}" font-size="13" text-anchor="end" fill="{INK}" '
               f'dominant-baseline="middle">{LABEL[mode]}</text>')
    # down bar (left of axis is not used; draw stacked to the right: down, out3 highlighted inside, then up)
    x = LEFT
    wd = down * SCALE
    out.append(f'<rect x="{x}" y="{y}" width="{wd:.1f}" height="{BAR_H}" fill="{DOWN}"/>')
    wo = out3 * SCALE
    out.append(f'<rect x="{x}" y="{y}" width="{wo:.1f}" height="{BAR_H}" fill="{OUT}"/>')
    out.append(f'<text x="{x+wd+6:.1f}" y="{y+BAR_H/2+1}" font-size="12" fill="{DOWN}" dominant-baseline="middle">'
               f'{down} worse ({out3} left the top 3)</text>')
    y2 = y + BAR_H + 4
    wu = up * SCALE
    out.append(f'<rect x="{x}" y="{y2}" width="{wu:.1f}" height="{BAR_H*0.55:.1f}" fill="{UP}"/>')
    out.append(f'<text x="{x+wu+6:.1f}" y="{y2+BAR_H*0.275+1:.1f}" font-size="11" fill="{UP}" dominant-baseline="middle">'
               f'{up} better</text>')
    y += BAR_H + 4 + BAR_H * 0.55 + GAP

out.append(f'<text x="20" y="{H-18}" font-size="11" fill="{MUTED}">Bi-encoder rescoring, not a cross-encoder; incomplete judgments; '
           f'the top-3 cutoff is illustrative. Replay: python score.py in research/rank-v3.</text>')
out.append("</svg>")
Path("chart.svg").write_text("\n".join(out) + "\n")
print("chart.svg", len(ROWS), "rows")
