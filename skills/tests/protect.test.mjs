import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  readdirSync,
  symlinkSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../memora-protect/", import.meta.url));
const script = join(root, "scripts/protect.mjs");
const asset = (name) => join(root, "assets", name + ".json");
const reviewed = [
  {
    id: "returns",
    expected: "policy-v2",
    baseline: "policy-v2",
    candidate: "policy-v1",
  },
];
const approved = {
  schema: "memora-test-v1",
  cases: [{ id: "returns", expected: "policy-v2" }],
};
const fixed = JSON.parse(readFileSync(asset("fixed"), "utf8"));
const head = "c".repeat(40),
  base = "d".repeat(40);

function cli(t) {
  const cwd = mkdtempSync(join(tmpdir(), "memora-protect-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  function file(name, data) {
    const path = join(cwd, name);
    writeFileSync(
      path,
      typeof data === "string" || Buffer.isBuffer(data)
        ? data
        : JSON.stringify(data),
    );
    return path;
  }
  function run(args, code = 0, env = {}) {
    const before = readdirSync(cwd);
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd,
      env,
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(result.status, code, result.stderr + result.stdout);
    assert.equal(result.stderr, "");
    assert.deepEqual(readdirSync(cwd), before);
    const data = JSON.parse(result.stdout);
    if (code === 2) assert.deepEqual(data, { status: "HOLD" });
    return data;
  }
  return { cwd, file, run, trusted: file("trusted.json", approved) };
}

test("demo is clearly synthetic and works from another directory", (t) => {
  const { run } = cli(t);
  const demo = run(["--demo"]);
  assert.equal(demo.synthetic, true);
  assert.equal(demo.initial.status, "FAIL");
  assert.equal(demo.afterFix.status, "PASS");
  assert.equal(demo.afterFix.recovered, 1);
});

test("approval keeps only expected values and never promotes either observation", (t) => {
  const { run, file } = cli(t);
  const original = [
    { ...reviewed[0], baseline: "unapproved-old", candidate: "unapproved-new" },
  ];
  const path = file("reviewed.json", original);
  assert.deepEqual(run(["--approve", path]), approved);
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), original);
  assert.deepEqual(run(["--approve", asset("reviewed")]), approved);
  run(["--approve", path, "--out", "unrequested.json"], 2);
  run(["--approve", file("missing.json", approved.cases)], 2);
});

test("complete observation fails, recovers and fails again without changing the test", (t) => {
  const { run, trusted } = cli(t);
  const fixed = asset("fixed"),
    broken = asset("broken");
  assert.deepEqual(run(["--check", trusted, broken], 1), {
    status: "FAIL",
    total: 1,
    passed: 0,
    failed: 1,
    bound: false,
  });
  assert.deepEqual(run(["--check", trusted, fixed, "--previous", broken]), {
    status: "PASS",
    total: 1,
    passed: 1,
    failed: 0,
    bound: false,
    lost: 0,
    recovered: 1,
  });
  assert.equal(
    run(["--check", trusted, broken, "--previous", fixed], 1).lost,
    1,
  );
  assert.deepEqual(JSON.parse(readFileSync(trusted, "utf8")), approved);
});

test("explicit abstention, order-independent IDs, simultaneous loss and recovery", (t) => {
  const { run, file } = cli(t);
  const second = {
    id: "no.source",
    expected: null,
    baseline: null,
    candidate: null,
  };
  const trusted = file(
    "pair.json",
    run(["--approve", file("cases.json", [...reviewed, second])]),
  );
  const prior = file("before.json", {
    observations: [
      { id: second.id, actual: null },
      { id: "returns", actual: null },
    ],
  });
  const now = file("now.json", {
    observations: [...fixed.observations, { id: second.id, actual: "null" }],
  });
  assert.deepEqual(run(["--check", trusted, now, "--previous", prior], 1), {
    status: "FAIL",
    total: 2,
    passed: 1,
    failed: 1,
    bound: false,
    lost: 1,
    recovered: 1,
  });
  run(["--check", trusted, asset("fixed")], 2);
  run(["--check", trusted, now, "--previous", asset("fixed")], 2);
});

test("ambiguous fields, missing, repeated, mismatched and extra IDs always HOLD", (t) => {
  const { run, file, trusted } = cli(t);
  const [one] = fixed.observations;
  for (const input of [
    { observations: [] },
    { observations: [one, one] },
    { observations: [{ id: one.id }] },
    { observations: [{ ...one, id: "Returns" }] },
    { observations: [one, { ...one, id: "extra" }] },
    { observations: [{ ...one, actual: 1 }] },
    { observations: [{ ...one, actual: "☃" }] },
    { ...fixed, text: "do-not-echo" },
    { observations: [{ ...one, note: "do-not-echo" }] },
    '{"observations":[{"id":"returns","actual":null,"actual":"policy-v2"}]}',
    '{"observations":null,"observations":[{"id":"returns","actual":"policy-v2"}]}',
    null,
    [],
    "{",
    Buffer.from([0xff, 0x0a]),
  ])
    run(["--check", trusted, file("bad.json", input)], 2);
  for (const input of [
    reviewed,
    { ...approved, schema: "other" },
    { ...approved, cases: reviewed },
    { ...approved, cases: [] },
    { ...approved, cases: [...approved.cases, ...approved.cases] },
  ])
    run(["--check", file("bad.json", input), asset("fixed")], 2);
});

test("regular files only, exact byte, alias and case limits", (t) => {
  const { run, file, trusted, cwd } = cli(t);
  const list = Array.from({ length: 100 }, (_, i) => ({
    ...reviewed[0],
    id: "id_" + i,
    expected: "a".repeat(64),
  }));
  assert.equal(
    run(["--approve", file("hundred.json", list)]).cases.length,
    100,
  );
  for (const input of [
    [...list, reviewed[0]],
    [reviewed[0], reviewed[0]],
    [{ ...list[0], expected: "a".repeat(65) }],
  ])
    run(["--approve", file("invalid.json", input)], 2);
  run([
    "--check",
    trusted,
    file("max.json", JSON.stringify(fixed).padEnd(65536)),
  ]);
  run(
    [
      "--check",
      trusted,
      file("too-large.json", JSON.stringify(fixed).padEnd(65537)),
    ],
    2,
  );
  run(["--check", trusted, cwd], 2);
  run(["--check", trusted, join(cwd, "absent.json")], 2);
  if (process.platform !== "win32") {
    const link = join(cwd, "link.json");
    symlinkSync(asset("fixed"), link);
    run(["--check", trusted, link], 2);
  }
});

test("CI requires the full matching revision from fresh observations and the trusted runner", (t) => {
  const { run, file, trusted } = cli(t);
  const env = { CI: "true", GITHUB_SHA: head };
  const bound = file("observed.json", { ...fixed, commit: head });
  const ok = ["--check", trusted, bound, "--commit", head];
  assert.equal(run(ok, 0, env).bound, true);
  assert.equal(
    run(
      [...ok, "--previous", file("parent.json", { ...fixed, commit: base })],
      0,
      env,
    ).status,
    "PASS",
  );
  for (const args of [
    ["--demo"],
    ["--approve", asset("reviewed")],
    ["--check", trusted, bound],
    ["--check", trusted, asset("fixed"), "--commit", head],
    ["--check", trusted, bound, "--commit", base],
    [...ok, "--commit", head],
    [...ok, "--previous", bound],
    [...ok, "--previous", asset("fixed")],
    [...ok, "--other", "private"],
    [],
  ])
    run(args, 2, env);
  run(ok, 2, { GITHUB_ACTIONS: "true", GITHUB_SHA: base });
  run(ok, 2, { CI: "true", CI_COMMIT_SHA: base });
  for (const commit of [
    head.slice(0, 7),
    "0".repeat(40),
    "x".repeat(40),
    "a".repeat(63),
  ])
    run(
      [
        "--check",
        trusted,
        file("invalid.json", { ...fixed, commit }),
        "--commit",
        commit,
      ],
      2,
      { CI: "1" },
    );
  const long = "e".repeat(64);
  run(
    [
      "--check",
      trusted,
      file("long.json", { ...fixed, commit: long }),
      "--commit",
      long,
    ],
    0,
    { CI: "1" },
  );
});
