import { constants } from "node:fs";
import { open, lstat } from "node:fs/promises";
import { impact } from "./impact.mjs";
const max = 2 * 1024 * 1024;
async function read(file) {
  const info = await lstat(file);
  if (!info.isFile() || info.size > max) throw Error();
  const handle = await open(
    file,
    constants.O_RDONLY |
      (constants.O_NOFOLLOW ?? 0) |
      (constants.O_NONBLOCK ?? 0),
  );
  try {
    const stat = await handle.stat();
    if (
      !stat.isFile() ||
      stat.ino !== info.ino ||
      stat.dev !== info.dev ||
      info.size !== stat.size
    )
      throw Error();
    const buffer = Buffer.alloc(stat.size + 1);
    let pos = 0;
    while (pos < buffer.length) {
      const { bytesRead } = await handle.read(buffer, pos, buffer.length - pos);
      if (!bytesRead) break;
      pos += bytesRead;
    }
    if (pos !== stat.size) throw Error();
    const data = new TextDecoder("utf8", { fatal: true }).decode(
      buffer.subarray(0, pos),
    );
    const obj = JSON.parse(data);
    // The format accepts aliases only. A valid object cannot lose any field
    // separators when parsed, even when a duplicate key uses a JSON escape.
    if (data.split(":").length !== JSON.stringify(obj).split(":").length)
      throw Error();
    return obj;
  } finally {
    await handle.close();
  }
}

let report;
try {
  const args = process.argv.slice(2);
  const demo = args.length === 1 && args[0] === "--demo";
  const files = demo
    ? ["scope", "stale"].map(
        (x) => new URL("../assets/" + x + ".json", import.meta.url),
      )
    : args;
  if (files.length !== 2) throw Error();
  report = await impact(...(await Promise.all(files.map(read))));
  if (demo) report = { synthetic: true, ...report };
} catch {
  report = {
    status: "HOLD",
    reason: "expected_scope_and_evidence_files",
    checked: null,
    passed: null,
  };
}
process.exitCode = { PASS: 0, FAIL: 1, HOLD: 2 }[report.status];
console.log(JSON.stringify(report, null, 2));
