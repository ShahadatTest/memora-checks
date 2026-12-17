import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../", import.meta.url));
const fixture = "memora-check/assets/cases.json";
const evaluate = (args, expected, env = {}) => {
  const r = spawnSync(process.execPath, args, {
    cwd: path,
    encoding: "utf8",
    env,
    timeout: 5000,
  });
  assert.equal(r.status, expected);
  assert.equal(r.stderr, "");
  return JSON.parse(r.stdout);
};
const protect = "memora-protect/scripts/protect.mjs";
test("one check survives a new version, a recovery and an outdated result", () => {
  const dir = mkdtempSync(join(tmpdir(), "memora-flow-"));
  try {
    const failed = evaluate(["memora-check/scripts/check.mjs", fixture], 1);
    assert.equal(failed.regressions, 1);
    const reviewed = evaluate([protect, "--approve", fixture], 0);
    assert.deepEqual(reviewed.cases, [
      { id: "returns", expected: "policy-v2" },
    ]);
    const approved = join(dir, "approved.json");
    writeFileSync(approved, JSON.stringify(reviewed));
    const a = "a".repeat(40),
      b = "b".repeat(40);
    const run = (state, commit) => {
      const content = JSON.parse(
        readFileSync(
          join(path, "memora-protect/assets", state + ".json"),
          "utf8",
        ),
      );
      const out = join(dir, state + ".json");
      writeFileSync(out, JSON.stringify({ ...content, commit }));
      return out;
    };
    const bad = run("broken", a),
      good = run("fixed", b);
    const simulate = (sha, result, exit, flags = []) =>
      evaluate(
        [protect, "--check", approved, result, "--commit", sha, ...flags],
        exit,
        { GITHUB_ACTIONS: "true", GITHUB_SHA: sha },
      );
    assert.equal(simulate(a, bad, 1).status, "FAIL");
    assert.equal(simulate(b, good, 0, ["--previous", bad]).recovered, 1);
    assert.equal(simulate(b, bad, 2).status, "HOLD");
    assert.deepEqual(JSON.parse(readFileSync(approved, "utf8")), reviewed);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
