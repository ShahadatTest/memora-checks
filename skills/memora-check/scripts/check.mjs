#!/usr/bin/env node
// Offline, exact source-alias comparison. No model or service calls.
import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";

const maxBytes = 64 * 1024;
const keys = ["id", "expected", "baseline", "candidate"];
const alias = (v) => typeof v === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(v);
const source = (v) => v === null || alias(v);

function requireValid(ok) {
  if (!ok) throw new Error("Invalid evidence");
}

async function readCases(path) {
  const original = await lstat(path);
  requireValid(
    original.isFile() && original.size > 0 && original.size <= maxBytes,
  );
  const file = await open(
    path,
    constants.O_RDONLY |
      (constants.O_NOFOLLOW ?? 0) |
      (constants.O_NONBLOCK ?? 0),
  );
  try {
    const stat = await file.stat();
    requireValid(
      stat.isFile() &&
        stat.dev === original.dev &&
        stat.ino === original.ino &&
        stat.size === original.size,
    );
    const bytes = Buffer.alloc(stat.size + 1);
    let used = 0;
    while (used < bytes.length) {
      const { bytesRead } = await file.read(bytes, used, bytes.length - used);
      if (bytesRead === 0) break;
      used += bytesRead;
    }
    requireValid(used === stat.size);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      bytes.subarray(0, used),
    );
    const rows = JSON.parse(text);
    requireValid(Array.isArray(rows) && rows.length >= 1 && rows.length <= 100);
    // No allowed key or alias contains a colon. Four separators per valid
    // record also rule out duplicate fields that JSON.parse would overwrite.
    requireValid(text.split(":").length - 1 === rows.length * keys.length);
    return rows;
  } finally {
    await file.close();
  }
}

function compare(rows) {
  const seen = new Set();
  const counts = {
    total: rows.length,
    regressions: 0,
    persistent: 0,
    recoveries: 0,
    kept: 0,
    abstentions: 0,
    correctAbstentions: 0,
  };
  for (const row of rows) {
    requireValid(
      row !== null &&
        typeof row === "object" &&
        !Array.isArray(row) &&
        Object.keys(row).length === keys.length &&
        keys.every((key) => Object.hasOwn(row, key)),
    );
    const { id, expected, baseline, candidate } = row;
    requireValid(
      alias(id) &&
        !seen.has(id) &&
        source(expected) &&
        source(baseline) &&
        source(candidate),
    );
    seen.add(id);
    const before = baseline === expected;
    const after = candidate === expected;
    if (before && after) counts.kept++;
    else if (before) counts.regressions++;
    else if (after) counts.recoveries++;
    else counts.persistent++;
    if (candidate === null) {
      counts.abstentions++;
      if (after) counts.correctAbstentions++;
    }
  }
  return {
    status: counts.regressions || counts.persistent ? "FAIL" : "PASS",
    ...counts,
  };
}

let result = { status: "HOLD" };
try {
  const [arg] = process.argv.slice(2);
  requireValid(
    process.argv.length === 3 &&
      arg &&
      (arg === "--demo" || !arg.startsWith("-")),
  );
  const path =
    arg === "--demo" ? new URL("../assets/cases.json", import.meta.url) : arg;
  result = compare(await readCases(path));
} catch {
  // Never echo paths, aliases, partial scores or raw parser exceptions.
}
process.exitCode = { PASS: 0, FAIL: 1, HOLD: 2 }[result.status];
process.stdout.write(JSON.stringify(result) + "\n");
