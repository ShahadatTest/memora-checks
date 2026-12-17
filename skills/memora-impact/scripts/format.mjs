// Portable validator of the public demo format. Only anonymous exact values.
import { createHash } from "node:crypto";

const alias = (value) =>
  typeof value === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(value);
const digest = (value) =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
function check(ok) {
  if (!ok) throw Error("Invalid input");
}
function fields(item, keys) {
  check(
    item &&
      typeof item === "object" &&
      !Array.isArray(item) &&
      Object.keys(item).length === keys.length &&
      keys.every((key) => Object.hasOwn(item, key)),
  );
}
function rows(input, observed) {
  check(Array.isArray(input) && input.length >= 1 && input.length <= 100);
  const seen = new Set();
  const valid = (x) => alias(x) || (observed && x === null);
  return input
    .map((row) => {
      fields(row, ["id", "source", "value"]);
      const { id, source, value } = row;
      check(alias(id) && !seen.has(id) && valid(source) && valid(value));
      seen.add(id);
      return { id, source, value };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function version(revision, parent, entries) {
  check(
    Number.isSafeInteger(revision) &&
      revision >= 1 &&
      (revision === 1 ? parent === null : digest(parent)),
  );
  const data = {
    schema: "memora.knowledge.v1",
    revision,
    parent,
    entries: rows(entries, false),
  };
  return {
    ...data,
    digest: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
  };
}
export function verify(ref) {
  fields(ref, ["schema", "revision", "parent", "entries", "digest"]);
  const known = version(ref.revision, ref.parent, ref.entries);
  check(known.schema === ref.schema && known.digest === ref.digest);
  return known;
}
export function observed(item, ref) {
  fields(item, ["schema", "agent", "revision", "digest", "results"]);
  check(
    item.schema === "memora.observation.v1" &&
      item.revision === ref.revision &&
      item.digest === ref.digest,
  );
  const actual = rows(item.results, true);
  check(
    actual.length === ref.entries.length &&
      actual.every((row, index) => row.id === ref.entries[index].id),
  );
  return actual;
}
