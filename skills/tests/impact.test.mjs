import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { version } from "../memora-impact/scripts/format.mjs";
const nextVersion = (before, entries) =>
  version(before.revision + 1, before.digest, entries);
import { impact } from "../memora-impact/scripts/impact.mjs";
const root = fileURLToPath(new URL("../memora-impact/", import.meta.url));
const load = (f) => JSON.parse(readFileSync(root + "assets/" + f + ".json"));
const pins = load("scope");
const first = (r) => r.cases.find((c) => c.id === "returns");
test("both agree with each other and cite the correct source but miss the new value", async () => {
  const r = await impact(pins, load("stale"));
  assert.equal(r.status, "FAIL");
  assert.deepEqual([r.checked, r.passed, first(r).correct], [4, 2, 0]);
  assert.deepEqual(
    first(r).agents.map((x) => x.outcome),
    ["old_value", "old_value"],
  );
});
test("partial migration, observations keyed by alias and case regardless of order", async () => {
  const e = load("partial");
  e.after.reverse();
  e.after[0].results.reverse();
  const r = await impact(pins, e);
  assert.equal(r.status, "FAIL");
  assert.equal(first(r).correct, 1);
  assert.deepEqual(
    first(r).agents.map((x) => x.outcome),
    ["aligned", "old_value"],
  );
});
test("all migrated", async () => {
  const r = await impact(pins, load("aligned"));
  assert.deepEqual([r.status, r.passed, r.checked], ["PASS", 4, 4]);
});
test("same revision distinguishes actual regressions, recovery and persistent failure", async () => {
  for (const [x, y, outcome] of [
    ["aligned", "stale", "regressed"],
    ["stale", "aligned", "recovered"],
    ["stale", "stale", "still_failing"],
  ]) {
    const e = load(y);
    e.from = e.to;
    e.before = load(x).after;
    const r = await impact({ ...pins, fromDigest: pins.toDigest }, e);
    assert.equal(first(r).agents[0].outcome, outcome);
  }
});
test("source attribution and incomplete answer are distinguishable", async () => {
  const e = load("aligned");
  e.after[0].results[0].source = "policy-v1";
  e.after[1].results[0].value = null;
  const r = await impact(pins, e);
  assert.deepEqual(
    first(r).agents.map((a) => a.outcome),
    ["old_source", "policy_miss"],
  );
});
test("missing agent, duplicate agent, missing case, wrong revision, bad digest and unexpected fields all yield HOLD without a score", async () => {
  for (const mutate of [
    (e) => e.after.pop(),
    (e) => (e.after[1].agent = e.after[0].agent),
    (e) => e.before[1].results.pop(),
    (e) => (e.after[0].revision = 1),
    (e) => (e.to.digest = "a".repeat(64)),
    (e) => (e.after[1].comment = "PRIVATE_SENTINEL"),
    (e) => (e.before[0].results[1].id = "returns"),
  ]) {
    const e = load("aligned");
    mutate(e);
    const r = await impact(pins, e);
    assert.equal(r.status, "HOLD");
    assert.equal(r.passed, null);
    assert(!JSON.stringify(r).includes("PRIVATE_SENTINEL"));
  }
});
test("no silent switch to another reference or unrelated revision", async () => {
  const e = load("aligned");
  assert.equal(
    (await impact({ ...pins, toDigest: pins.fromDigest }, e)).reason,
    "scope_mismatch",
  );
  e.to = await nextVersion(e.to, e.to.entries);
  assert.equal(
    (await impact({ ...pins, toDigest: e.to.digest }, e)).reason,
    "not_adjacent",
  );
});
test("removing a check requires explicit review even when every remaining case passes", async () => {
  const e = load("aligned");
  e.to = await nextVersion(e.from, [e.to.entries[0]]);
  for (const a of e.after) {
    a.digest = e.to.digest;
    a.results.pop();
  }
  const r = await impact({ ...pins, toDigest: e.to.digest }, e);
  assert.equal(r.status, "HOLD");
  assert.deepEqual(r.removed, ["shipping"]);
});
test("new tests are not regressions", async () => {
  const e = load("aligned");
  e.to = await nextVersion(e.from, [
    ...e.to.entries,
    { id: "invoice", source: "terms", value: "tax" },
  ]);
  for (const a of e.after) {
    a.digest = e.to.digest;
    a.results.push({ id: "invoice", source: "terms", value: "wrong" });
  }
  const r = await impact({ ...pins, toDigest: e.to.digest }, e);
  assert.equal(r.status, "FAIL");
  assert.equal(
    r.cases.find((c) => c.id === "invoice").agents[0].outcome,
    "new_failure",
  );
});
test("CLI returns nonzero for HOLD as well as FAIL; built-in fixture is explicitly marked synthetic", () => {
  for (const [args, code] of [
    [["--demo"], 1],
    [["assets/scope.json", "assets/partial.json"], 1],
    [["assets/scope.json", "assets/aligned.json"], 0],
    [["assets/scope.json", "assets/missing.json"], 2],
    [[], 2],
  ]) {
    const c = spawnSync(process.execPath, ["scripts/report.mjs", ...args], {
      cwd: root,
      env: {},
      encoding: "utf8",
    });
    assert.equal(c.status, code);
    const r = JSON.parse(c.stdout);
    assert.equal(r.status, ["PASS", "FAIL", "HOLD"][code]);
    if (args[0] === "--demo") assert.equal(r.synthetic, true);
  }
});
