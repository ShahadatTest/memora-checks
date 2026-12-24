// SPDX-License-Identifier: Apache-2.0
// Show which questions got worse between two retrieval runs. Same rules and output as python/memora_checks/ranked.py.
// No dependencies, no network.
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

const KINDS = ["worse", "better", "mixed", "lower"];

/**
 * Ask your retriever every question and save the ranked source IDs, one JSON line each.
 * Pass { question: [expected source, ...] } or a Map, or only the questions if you have no expected sources yet.
 */
export async function record(path, cases, retrieve) {
  const labeled = cases instanceof Map || typeof cases?.[Symbol.iterator] !== "function";
  const entries = cases instanceof Map ? [...cases] : labeled ? Object.entries(cases) : [...new Set(cases)].map((id) => [id]);
  let lines = "";
  for (const [id, expected] of entries) {
    const row = labeled ? { id, relevant: [...expected] } : { id };
    lines += JSON.stringify({ ...row, retrieved: [...(await retrieve(id))] }) + "\n";
  }
  await writeFile(path, lines);
}

function ids(value, where, gaps = false) {
  if (!Array.isArray(value)) throw new Error(`${where} must be a list of IDs`);
  return value.map((item) => {
    if (gaps && item === null) return null;
    // JSON.parse rounds larger integers, so two different IDs could look the same.
    if (Number.isInteger(item) && !Number.isSafeInteger(item))
      throw new Error(`${where} holds a number too large for JavaScript. Write it as text`);
    if (!(typeof item === "string" && item) && !Number.isInteger(item))
      throw new Error(`${where} holds something that is not an ID`);
    return String(item);
  });
}

function first(row, ...names) {
  const name = names.find((n) => Object.hasOwn(row, n));
  return name === undefined ? null : row[name];
}

// Python sorts text by code point. The default order here is by UTF-16 unit.
function byCodePoint(a, b) {
  const [x, y] = [[...a], [...b]];
  for (let i = 0; i < Math.min(x.length, y.length); i++)
    if (x[i] !== y[i]) return x[i].codePointAt(0) - y[i].codePointAt(0);
  return x.length - y.length;
}

/**
 * Read JSON Lines text. A line with an "event" other than "question" is skipped (run logs).
 * `expected` is null when the line names no expected sources at all.
 */
export function parse(content) {
  const rows = new Map();
  for (const [index, line] of content.split(/\r\n|\n|\r/).entries()) {
    if (!line.trim()) continue;
    const at = `line ${index + 1}`;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error(`${at} is not valid JSON`);
    }
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`${at} is not a JSON object`);
    if (Object.hasOwn(row, "event") && row.event !== "question") continue;
    const id = first(row, "id");
    if (typeof id !== "string" || !id) throw new Error(`${at} needs a text id`);
    if (rows.has(id)) throw new Error(`${at} repeats an id`);
    const abstain = Object.hasOwn(row, "abstain") ? row.abstain : false;
    const group = first(row, "group", "kind");
    if (typeof abstain !== "boolean" || !(group === null || typeof group === "string"))
      throw new Error(`${at}: abstain is true or false, group is text`);
    let expected = first(row, "relevant", "expected", "evidence");
    if (abstain && expected === null) expected = [];
    if (expected !== null) expected = [...new Set(ids(expected, `${at}: relevant`))].sort(byCodePoint);
    if (abstain && expected.length) throw new Error(`${at}: a question to abstain on has no expected source`);
    const retrieved = ids(first(row, "retrieved", "ranked"), `${at}: retrieved`, true);
    rows.set(id, { expected, retrieved, abstain, group });
  }
  if (!rows.size) throw new Error("no questions found");
  return rows;
}

/** Read a JSON Lines file. */
export async function load(path) {
  return parse(new TextDecoder("utf-8", { fatal: true }).decode(await readFile(path)));
}

// Four decimals, as Python's round(): an exact tie goes to the even digit. Only odd multiples of 1/32 can tie.
function round(value) {
  if (Math.abs(value * 32) % 2 !== 1) return Number(value.toFixed(4));
  const low = Math.floor(value * 1e4);
  return (low % 2 ? low + 1 : low) / 1e4;
}

const same = (a, b) => a.length === b.length && a.every((item, i) => item === b[i]);

/** Compare what each run found in its first k results, question by question. */
export function compare(before, after, k) {
  if (!Number.isInteger(k) || k < 1) throw new Error("k must be an integer of at least 1");
  if (before.size !== after.size || [...before.keys()].some((id) => !after.has(id)))
    throw new Error("the two runs do not hold the same questions");
  let [scored, abstentions, unlabeled] = [0, 0, 0];
  const totals = [0, 0];
  const changed = Object.fromEntries(KINDS.map((kind) => [kind, []]));
  const moves = [];
  const groups = new Map();
  for (const [id, { expected: named, retrieved: old, abstain, group }] of before) {
    const next = after.get(id);
    // Expected sources may be written in one run only.
    if ((named && next.expected && !same(named, next.expected)) || next.abstain !== abstain || next.group !== group)
      throw new Error("the expected sources or labels changed between the two runs");
    if (abstain) abstentions++;
    const expected = named ?? next.expected;
    const runs = [old, next.retrieved];
    const tops = runs.map((run) => new Set(run.slice(0, k).filter((source) => source !== null)));
    if (expected === null) {
      unlabeled++;
      const gone = [...tops[0]].filter((source) => !tops[1].has(source));
      const came = [...tops[1]].filter((source) => !tops[0].has(source));
      if (gone.length || came.length) moves.push({ id, group, gone, new: came });
      continue;
    }
    const item = { id, group, lost: [], found: [], lower: [] };
    let kind = null;
    if (abstain) {
      const quiet = tops.map((top) => !top.size);
      if (quiet[0] !== quiet[1]) kind = quiet[0] ? "worse" : "better";
      item.abstain = true;
    } else if (expected.length) {
      const [had, has] = tops;
      const count = (top) => expected.filter((source) => top.has(source)).length;
      scored++;
      totals[0] += count(had) / expected.length;
      totals[1] += count(has) / expected.length;
      const rank = (run, source) => run.indexOf(source) + 1 || null;
      for (const source of expected) {
        const move = { source, before: rank(old, source), after: rank(next.retrieved, source) };
        if (had.has(source) && !has.has(source)) item.lost.push(move);
        else if (!had.has(source) && has.has(source)) item.found.push(move);
        else if (had.has(source) && move.after > move.before) item.lower.push(move);
      }
      if (item.lost.length) kind = item.found.length ? "mixed" : "worse";
      else kind = item.found.length ? "better" : item.lower.length ? "lower" : null;
    } else continue;
    if (group !== null) {
      if (!groups.has(group)) groups.set(group, { questions: 0, worse: 0, better: 0, mixed: 0, lower: 0 });
      const counts = groups.get(group);
      counts.questions++;
      if (kind) counts[kind]++;
    }
    if (kind) changed[kind].push(item);
  }
  if (!scored && !abstentions && !unlabeled) throw new Error("no question names an expected source");
  return {
    k,
    scored,
    abstentions,
    unlabeled,
    skipped: before.size - scored - abstentions - unlabeled,
    recall_before: scored ? round(totals[0] / scored) : null,
    recall_after: scored ? round(totals[1] / scored) : null,
    ...changed,
    changed: moves,
    groups: Object.fromEntries(groups),
  };
}

// Two made-up questions: one source falls out of the first two results, another one comes in.
const demo = (refund, invoice) =>
  new Map([
    ["refund window?", { expected: ["returns-v2"], retrieved: refund, abstain: false, group: null }],
    ["download an invoice?", { expected: ["billing"], retrieved: invoice, abstain: false, group: null }],
  ]);
const DEMO = [
  demo(["returns-v2", "faq"], ["faq", "terms", "billing"]),
  demo(["returns-v1", "faq", "returns-v2"], ["billing", "faq"]),
];

/** The report the command prints. */
export function text(result) {
  const lines = [];
  const recall = (value) => (Number.isInteger(value) ? value.toFixed(1) : String(value));
  const where = (rank) => (rank ? `rank ${rank}` : "not returned");
  if (result.scored)
    lines.push(
      `recall@${result.k}: ${recall(result.recall_before)} before, ${recall(result.recall_after)} after (${result.scored} questions)`,
    );
  if (result.scored || result.abstentions) lines.push(KINDS.map((kind) => `${result[kind].length} ${kind}`).join(", "));
  for (const kind of ["worse", "mixed", "lower"])
    for (const item of result[kind]) {
      const label = `  ${kind.toUpperCase()} ${item.id}:`;
      if (item.abstain) lines.push(`${label} should abstain, now returns a source`);
      for (const move of item[kind === "lower" ? "lower" : "lost"])
        lines.push(
          `${label} ${kind === "lower" ? "still found" : "lost"} ${move.source} (${where(move.before)} -> ${where(move.after)})`,
        );
    }
  if (result.unlabeled) {
    lines.push(
      `${result.changed.length} of ${result.unlabeled} questions without expected sources changed their first ${result.k} results`,
    );
    for (const { id, gone, new: came } of result.changed)
      lines.push(`  CHANGED ${id}: gone ${gone.join(", ") || "nothing"}; new ${came.join(", ") || "nothing"}`);
  }
  for (const name of Object.keys(result.groups).sort(byCodePoint)) {
    const counts = result.groups[name];
    lines.push(`  group ${name}: ${counts.worse + counts.mixed} of ${counts.questions} got worse`);
  }
  return lines.join("\n");
}

export const usage = `Usage: memora-checks BEFORE.jsonl AFTER.jsonl --k N [--max-lost N] [--json]
       memora-checks --demo

  --k N         How many results reach your model
  --max-lost N  Questions allowed to get worse (default 0)
  --json        Print the full comparison as JSON
  --demo        Show the output on two made-up questions

Exit codes: 0 passed, 1 too many questions got worse, 2 cannot compare.`;

/** Run the command. Returns the exit code. */
export async function main(argv) {
  try {
    const { positionals, values } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        k: { type: "string" },
        "max-lost": { type: "string", default: "0" },
        demo: { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
    if (values.help) {
      console.log(usage);
      return 0;
    }
    if (values.demo) {
      console.log(text(compare(...DEMO, 2)));
      return 0;
    }
    if (positionals.length !== 2 || values.k === undefined) throw new Error("name the two files and --k, or use --demo");
    if (!/^\d+$/.test(values.k) || !Number(values.k) || !/^\d+$/.test(values["max-lost"]))
      throw new Error("--k must be at least 1 and --max-lost at least 0");
    const [before, after] = [await load(positionals[0]), await load(positionals[1])];
    const result = compare(before, after, Number(values.k));
    console.log(values.json ? JSON.stringify(result) : text(result));
    return result.worse.length + result.mixed.length > Number(values["max-lost"]) ? 1 : 0;
  } catch (error) {
    console.error(`Cannot compare: ${error.message}`);
    return 2;
  }
}
