import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../memora-check/", import.meta.url));
const script = join(root, "scripts/check.mjs");
const example = join(root, "assets/cases.json");
const sample = {
  id: "returns",
  expected: "policy-v2",
  baseline: "policy-v2",
  candidate: "policy-v1",
};
const zero = {
  total: 1,
  regressions: 0,
  persistent: 0,
  recoveries: 0,
  kept: 0,
  abstentions: 0,
  correctAbstentions: 0,
};
const hold = { status: "HOLD" };

function check(args, expected) {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
    env: {},
    cwd: import.meta.dirname,
    timeout: 5000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, { PASS: 0, FAIL: 1, HOLD: 2 }[expected.status]);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout.trim().split("\n").length, 1);
  assert.deepEqual(JSON.parse(result.stdout), expected);
}

function temp(t) {
  const dir = mkdtempSync(join(import.meta.dirname, "synthetic-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "cases.json");
  return (data) => {
    writeFileSync(file, Array.isArray(data) ? JSON.stringify(data) : data);
    return file;
  };
}

test("demo and synthetic example give identical failures outside the skill directory", () => {
  const expected = { status: "FAIL", ...zero, regressions: 1 };
  check(["--demo"], expected);
  check([example], expected);
});

test("counts independent transitions and distinguishes correct and wrong abstentions", (t) => {
  const write = temp(t);
  const rows = [
    { ...sample, candidate: null },
    { ...sample, id: "a", expected: null, baseline: null },
    { ...sample, id: "b", baseline: null },
    { ...sample, id: "c", expected: null, candidate: null },
    { ...sample, id: "d", expected: null, baseline: null, candidate: null },
  ];
  check([write(rows)], {
    status: "FAIL",
    total: 5,
    regressions: 2,
    persistent: 1,
    recoveries: 1,
    kept: 1,
    abstentions: 3,
    correctAbstentions: 2,
  });
});

test("a persistent miss alone fails, a full correction passes", (t) => {
  const write = temp(t);
  const bad = { ...sample, baseline: sample.candidate };
  check([write([bad])], { status: "FAIL", ...zero, persistent: 1 });
  check([write([{ ...bad, candidate: sample.expected }])], {
    status: "PASS",
    ...zero,
    recoveries: 1,
  });
});

test("accepts the inclusive case, alias and byte limits", (t) => {
  const write = temp(t);
  const rows = Array.from({ length: 100 }, (_, i) => ({
    ...sample,
    id: "x._-" + i,
    expected: "a".repeat(64),
    candidate: "a".repeat(64),
  }));
  const data = JSON.stringify(rows).padEnd(65536, " ");
  check([write(data)], {
    status: "PASS",
    ...zero,
    total: 100,
    recoveries: 100,
  });
  check([write(data + " ")], hold);
  check([write([...rows, sample])], hold);
});

test("invalid inputs return no partial score, paths or aliases", (t) => {
  const write = temp(t);
  const invalid = [
    "[]",
    "{}",
    "[1,",
    "[null]",
    Buffer.from([0xff, 0xfe]),
    [sample, sample],
    [{ ...sample, id: null }],
    [{ ...sample, id: "" }],
    [{ ...sample, candidate: "a".repeat(65) }],
    [{ ...sample, expected: 123 }],
    [{ ...sample, candidate: "free text" }],
    [{ ...sample, baseline: false }],
    [{ ...sample, candidate: undefined }],
    [{ ...sample, notes: "synthetic" }],
    JSON.stringify([sample]).replace('"id"', '"id":"hidden","id"'),
  ];
  for (const data of invalid) check([write(data)], hold);
});

test("rejects bad argument counts, unknown flags, directories and symlinks", (t) => {
  const write = temp(t);
  const file = write([sample]);
  const link = file + ".link";
  symlinkSync(file, link);
  for (const args of [
    [],
    ["--other"],
    ["--demo", file],
    [file, file],
    [root],
    [link],
    [file + ".missing"],
  ])
    check(args, hold);
});
