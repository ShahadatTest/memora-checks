#!/usr/bin/env node
// Local source checks. A trusted caller supplies the test and fresh observations.
import {
  constants,
  closeSync,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
} from "node:fs";

const schema = "memora-test-v1";
const alias = (v) => typeof v === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(v);
const source = (v) => v === null || alias(v);
const sha = (v) =>
  typeof v === "string" &&
  /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v) &&
  !/^0+$/.test(v);
const inCI = [
  "CI",
  "GITHUB_ACTIONS",
  "GITHUB_SHA",
  "GITLAB_CI",
  "CI_COMMIT_SHA",
  "TF_BUILD",
  "BUILDKITE",
  "CIRCLECI",
  "JENKINS_URL",
].some((k) => Boolean(process.env[k]) && !/^(false|0)$/i.test(process.env[k]));

function requireCheck(ok) {
  if (!ok) throw new Error("HOLD");
}

function exact(obj, keys) {
  requireCheck(
    obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length &&
      keys.every((k) => Object.hasOwn(obj, k)),
  );
}

function load(path) {
  requireCheck(
    path instanceof URL ||
      (typeof path === "string" && path && !path.startsWith("-")),
  );
  const original = lstatSync(path);
  requireCheck(
    original.isFile() && original.size > 0 && original.size <= 65536,
  );
  const fd = openSync(
    path,
    constants.O_RDONLY |
      (constants.O_NOFOLLOW ?? 0) |
      (constants.O_NONBLOCK ?? 0),
  );
  try {
    const stat = fstatSync(fd);
    requireCheck(
      stat.isFile() &&
        stat.size === original.size &&
        stat.ino === original.ino &&
        stat.dev === original.dev,
    );
    const buf = Buffer.alloc(stat.size + 1);
    let n = 0;
    while (n < buf.length) {
      const count = readSync(fd, buf, n, buf.length - n, null);
      if (!count) break;
      n += count;
    }
    requireCheck(n === stat.size);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      buf.subarray(0, n),
    );
    const value = JSON.parse(text);
    // Valid strings contain no colons. Extra separators reveal overwritten keys.
    requireCheck(
      text.split(":").length === JSON.stringify(value).split(":").length,
    );
    return value;
  } finally {
    closeSync(fd);
  }
}

function validate(rows, fields) {
  requireCheck(Array.isArray(rows) && rows.length > 0 && rows.length <= 100);
  const ids = new Set();
  for (const row of rows) {
    exact(row, ["id", ...fields]);
    requireCheck(
      alias(row.id) && !ids.has(row.id) && fields.every((k) => source(row[k])),
    );
    ids.add(row.id);
  }
  return rows;
}

function approve(rows) {
  const reviewed = validate(rows, ["expected", "baseline", "candidate"]);
  return {
    schema,
    cases: reviewed.map(({ id, expected }) => ({ id, expected })),
  };
}

function observations(data, cases) {
  requireCheck(data && typeof data === "object");
  const bound = Object.hasOwn(data, "commit");
  exact(data, bound ? ["commit", "observations"] : ["observations"]);
  if (bound) requireCheck(sha(data.commit));
  const rows = validate(data.observations, ["actual"]);
  const actual = new Map(rows.map((r) => [r.id, r.actual]));
  requireCheck(
    actual.size === cases.length && cases.every((c) => actual.has(c.id)),
  );
  return actual;
}

function evaluate(test, current, previous, commit) {
  exact(test, ["schema", "cases"]);
  requireCheck(test.schema === schema);
  const cases = validate(test.cases, ["expected"]);
  const after = observations(current, cases);
  if (commit !== undefined || inCI) {
    requireCheck(sha(commit) && current.commit === commit);
    if (inCI && process.env.GITHUB_SHA)
      requireCheck(commit === process.env.GITHUB_SHA);
    if (inCI && process.env.CI_COMMIT_SHA)
      requireCheck(commit === process.env.CI_COMMIT_SHA);
  }

  const before = previous === undefined ? null : observations(previous, cases);
  if (before && (inCI || previous.commit !== undefined)) {
    requireCheck(sha(previous.commit) && previous.commit !== current.commit);
  }
  let passed = 0,
    recovered = 0,
    lost = 0;
  for (const { id, expected } of cases) {
    const correct = after.get(id) === expected;
    if (correct) passed++;
    if (before) {
      const wasCorrect = before.get(id) === expected;
      if (!wasCorrect && correct) recovered++;
      if (wasCorrect && !correct) lost++;
    }
  }
  const total = cases.length;
  return {
    status: passed === total ? "PASS" : "FAIL",
    total,
    passed,
    failed: total - passed,
    bound: commit !== undefined,
    ...(before ? { lost, recovered } : {}),
  };
}

function run([mode, ...args]) {
  if (mode === "--demo" && !args.length && !inCI) {
    const demo = (name) =>
      load(new URL("../assets/" + name + ".json", import.meta.url));
    const test = approve(demo("reviewed"));
    const broken = demo("broken");
    const initial = evaluate(test, broken);
    const afterFix = evaluate(test, demo("fixed"), broken);
    requireCheck(
      initial.status === "FAIL" &&
        afterFix.status === "PASS" &&
        afterFix.recovered === 1,
    );
    return { synthetic: true, initial, afterFix };
  }
  if (mode === "--approve" && args.length === 1 && !inCI)
    return approve(load(args[0]));
  requireCheck(mode === "--check" && [2, 4, 6].includes(args.length));
  const [test, current, ...flags] = args;
  const options = new Map();
  for (let i = 0; i < flags.length; i += 2) {
    const flag = flags[i];
    requireCheck(
      ["--commit", "--previous"].includes(flag) && !options.has(flag),
    );
    options.set(flag, flags[i + 1]);
  }
  const previous = options.has("--previous")
    ? load(options.get("--previous"))
    : undefined;
  return evaluate(load(test), load(current), previous, options.get("--commit"));
}

let result;
try {
  result = run(process.argv.slice(2));
} catch {
  // Never print paths, file contents or partial scores.
  result = { status: "HOLD" };
}
process.exitCode =
  result.status === "HOLD" ? 2 : result.status === "FAIL" ? 1 : 0;
process.stdout.write(JSON.stringify(result) + "\n");
