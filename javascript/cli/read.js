// SPDX-License-Identifier: Apache-2.0
// Tells which part of what a search returns names the source of each result.

const LISTS = ["results", "hits", "matches", "documents", "docs", "sourceDocuments", "sources", "chunks", "contexts", "nodes", "points", "items", "passages", "citations", "rows", "data", "objects"];
const INSIDE = ["metadata", "payload", "meta", "node", "document", "chunk", "passage", "entity", "item", "properties", "_source"];
const NAMES = ["source", "filePath", "file_path", "filepath", "sourceFile", "source_file", "path", "fileName", "file_name", "filename", "file", "url", "sourceUrl", "source_url", "href", "link", "uri", "slug",
  "sourceId", "source_id", "docId", "doc_id", "documentId", "document_id", "doc", "title", "documentTitle", "heading", "section", "key", "itemId", "item_id", "articleId", "article_id", "pageId", "page_id",
  "id", "_id", "id_", "chunkId", "chunk_id", "name"];
const IDS = new Set(["id", "_id", "id_", "chunkId", "chunk_id"]);

const isMap = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const get = (value, name) => {
  if (!isMap(value)) return undefined;
  const found = value[name];
  return typeof found === "function" ? undefined : found;
};
// A key can hold any text, also from a document, so it goes in as a quoted literal and never as code.
const step = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? `.${name}` : `[${JSON.stringify(name).replace(/[\u2028\u2029]/g, "")}]`);
const isId = (value) => (typeof value === "string" && value.trim() !== "") || Number.isInteger(value);

/** The code that turns this answer into IDs: the list, the ID of each hit, and what that ID is. Gold: names that are known to be right. */
export function readIds(found, varied = 3, gold = []) {
  let at = "found", hits = found;
  if (Array.isArray(hits) && hits.length === 2 && Array.isArray(hits[0]) && !Array.isArray(hits[1])) [at, hits] = ["found[0]", hits[0]];
  if (!Array.isArray(hits)) {
    if (hits !== null && typeof hits === "object" && typeof hits[Symbol.iterator] === "function") [at, hits] = ["[...found]", [...hits]];
    else {
      if (!isMap(hits)) return null;
      for (const name of ["metadatas", "ids"]) { // Chroma: one list per question.
        const value = get(hits, name);
        if (Array.isArray(value) && Array.isArray(value[0]) && value[0].length && value[0].every(Boolean)) {
          const reading = readIds(value[0], varied, gold);
          if (reading && (name === "ids" || !IDS.has(reading[2]))) return [`found.${name}[0]`, reading[1], name === "ids" ? "id" : reading[2]];
        }
      }
      const full = (value) => Array.isArray(value) && value.length > 0;
      const name = LISTS.find((key) => full(get(hits, key))) ?? Object.keys(hits).find((key) => full(hits[key]))
        ?? LISTS.find((key) => isMap(get(hits, key)) && LISTS.some((deep) => full(get(hits[key], deep))));
      if (name === undefined) return null;
      if (isMap(hits[name])) {
        const reading = readIds(hits[name], varied, gold);
        return reading && [reading[0].replace("found", `found${step(name)}`), reading[1], reading[2]];
      }
      [at, hits] = [`found${step(name)}`, hits[name]];
      if (Array.isArray(hits[0])) [at, hits] = [`${at}[0]`, hits[0]];
    }
  }
  if (!hits.length) return null;
  let hit = "hit", pick = hits;
  if (Array.isArray(pick[0]) && pick[0].length) {
    const spot = pick[0].findIndex((part) => typeof part === "string" || isMap(part));
    if (spot < 0) return null;
    [hit, pick] = [`hit[${spot}]`, pick.map((part) => part[spot])];
  }
  if (pick.every((value) => typeof value === "string")) {
    if (pick.some((value) => value.length > 200 || value.includes("\n"))) return [at, `${hit}.replace(/\\s+/g, " ").trim().slice(0, 80)`, "the first words of each passage"];
    return [at, hit, "the text it returns"];
  }
  if (pick.every(Number.isInteger)) return [at, `String(${hit})`, "a number"];
  const options = [];
  for (const outer of ["", ...INSIDE]) {
    const inner = pick.map((value) => (outer ? get(value, outer) : value));
    if (!inner.every(isMap)) continue;
    for (const deep of ["node", "document", "chunk", "item"].includes(outer) ? ["", "metadata"] : [""]) {
      const last = inner.map((value) => (deep ? get(value, deep) : value));
      NAMES.forEach((name, order) => {
        const values = last.map((value) => get(value, name));
        if (!values.every(isId)) return;
        const code = hit + (outer && step(outer)) + (deep && step(deep)) + step(name);
        const alike = Boolean(varied) && new Set(values.map(String)).size === 1 && values.length >= varied;
        options.push({ right: values.some((value) => gold.includes(String(value))), alike, order: order + (INSIDE.indexOf(outer) + 1) / 100, code: typeof values[0] === "string" ? code : `String(${code})`, name });
      });
    }
  }
  if (options.length) {
    const best = options.sort((a, b) => b.right - a.right || a.alike - b.alike || a.order - b.order)[0];
    return [at, best.code, best.name, best.right];
  }
  for (const outer of ["", ...INSIDE]) {
    const text = ["pageContent", "text", "content", "chunkText", "chunk_text", "body"].find((name) => typeof get(outer ? get(pick[0], outer) : pick[0], name) === "string");
    if (text) return [at, `${hit}${outer && step(outer)}${step(text)}.replace(/\\s+/g, " ").trim().slice(0, 80)`, "the first words of each passage"];
  }
  return null;
}

/** What an answer is, without its content. */
export function shape(value, deep = 0) {
  if (value === null || value === undefined) return "nothing";
  if (Array.isArray(value)) return value.length ? (deep > 1 ? "a list" : `a list of ${value.length}, the first is ${shape(value[0], deep + 1)}`) : "an empty list";
  if (typeof value !== "object") return typeof value === "string" ? `text of ${value.length} characters` : `a ${typeof value}`;
  const keys = Object.keys(value).slice(0, 12);
  return `${value.constructor && value.constructor !== Object ? value.constructor.name : "an object"} with ${keys.length ? keys.join(", ") : "nothing in it"}`;
}

const isEmpty = (found) => Array.isArray(found) ? !found.length : isMap(found) && LISTS.some((name) => Array.isArray(get(found, name)) && !found[name].length);

/** The sources of an answer whose shape is not known until now. */
export function readSources(found) {
  if (found === null || found === undefined || isEmpty(found)) return [];
  const reading = readIds(found, 0);
  if (!reading) throw Error(`I could not tell which part names the source. It returned ${shape(found)}. Say it on the last line of search.mjs`);
  const hits = Function("found", `return ${reading[0]}`)(found); // Code from readIds above, never from a file.
  return [...new Set(hits.map(Function("hit", `return ${reading[1]}`)))];
}
