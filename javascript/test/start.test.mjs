// SPDX-License-Identifier: Apache-2.0
// memora-checks init and run, from zero, on small invented projects.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolve } from "../cli/esm.js";
import { findSearches } from "../cli/find.js";
import { readIds, readSources } from "../cli/read.js";
import { belongs } from "../cli/start.js";

const COMMAND = fileURLToPath(new URL("../cli/check.js", import.meta.url));
const SEARCH = `import { readdirSync, readFileSync } from "node:fs";
const words = (text) => new Set(text.toLowerCase().match(/[a-z]+/g));
export async function search(query, topK = 3) {
  const asked = words(query);
  return readdirSync("docs").sort().map((name) => {
    const text = readFileSync("docs/" + name, "utf8");
    return { text, source: "docs/" + name, score: [...words(text)].filter((word) => asked.has(word)).length };
  }).filter((hit) => hit.score).sort((a, b) => b.score - a.score).slice(0, topK);
}
`;
const DOCS = {
  "docs/returns.md": "# Returns\n\n## Refund window\nThirty days.\n\n## Damaged items\nSend a photo.\n",
  "docs/billing.md": "# Billing\n\n## Download an invoice\nOpen settings.\n",
  "docs/shipping.md": "# Shipping\n\n## Delivery times\nThree to five days.\n",
};
const PACKAGE = { "package.json": '{ "name": "app", "type": "module", "private": true }\n', "package-lock.json": '{ "name": "app", "lockfileVersion": 3, "packages": {} }\n' };

/** An invented project in a folder of its own, and the commands to use on it. */
function project(t, files, git = true) {
  const place = realpathSync(mkdtempSync(path.join(tmpdir(), "memora-test-"))), root = path.join(place, "app");
  t.after(() => rmSync(place, { recursive: true, force: true }));
  const put = (name, text) => {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  };
  for (const [name, text] of Object.entries({ ...PACKAGE, ...files })) put(name, text);
  if (git) assert.equal(spawnSync("git", ["init", "-q", "-b", "main", root]).status, 0);
  const has = (name) => existsSync(path.join(root, name)), read = (name) => readFileSync(path.join(root, name), "utf8");
  const go = (args, code = 0, env = {}, cwd = root) => {
    const { GITHUB_ACTIONS, GITHUB_STEP_SUMMARY, CI, ...own } = process.env;
    const done = spawnSync(process.execPath, [COMMAND, ...args], { cwd, encoding: "utf8", env: { ...own, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    const said = done.stdout + done.stderr;
    assert.equal(done.status, code, said);
    return said;
  };
  // What a script or a coding agent does: ask first, then name the function. Nothing runs before that.
  const init = (args = [], code = 0, env = {}, cwd = root) => {
    if (existsSync(path.join(cwd, "retrieval-check/search.mjs"))) return go(["init", ...args], code, env, cwd);
    const said = go(["init", ...args], 2, env, cwd);
    assert.match(said, /Nothing has been run yet/);
    assert.ok(!existsSync(path.join(cwd, "retrieval-check")));
    return go(["init", "--search", /--search (\S+)/.exec(said)[1], ...args], code, env, cwd);
  };
  const questions = () => JSON.parse(read("retrieval-check/questions.json")).questions;
  return { root, put, has, read, go, init, questions };
}

test("from zero to a named question", (t) => {
  const app = project(t, { "src/find.js": SEARCH, "src/main.js": 'import { search } from "./find.js";\nawait search("x");\n', ...DOCS });
  app.init();
  assert.ok(app.questions().every((item) => item.draft));
  assert.ok(app.questions().some((item) => item.expected[0] === "docs/returns.md"));
  const flow = app.read(".github/workflows/retrieval-check.yml");
  assert.match(flow, /pull_request:/);
  assert.match(flow, /npm ci/);
  assert.match(flow, /npx --yes memora-checks@\S+ run --github-summary/);
  app.go(["run"]);

  // A draft that loses its source is named and does not fail. Checked, it fails.
  app.put("docs/returns.md", "Moved.\n");
  assert.match(app.go(["run"]), /WORSE Returns: Refund window: lost docs\/returns\.md/);
  app.put("retrieval-check/questions.json", app.read("retrieval-check/questions.json").replaceAll('"draft": true', '"draft": false'));
  assert.match(app.go(["run"], 1, { GITHUB_ACTIONS: "true" }), /::error::Lost their source: /);
  app.go(["run", "--max-lost", "9"]);
  app.go(["run", "--accept"]);
  assert.match(app.go(["run"]), /0 worse/);
});

test("it never replaces a file", (t) => {
  const mine = {
    "retrieval-check/questions.json": '{"questions": [{"question": "refund window", "expected": ["docs/returns.md"]}]}',
    ".github/workflows/retrieval-check.yml": "name: mine\n",
  };
  const app = project(t, { "find.js": SEARCH, ...DOCS, ...mine });
  const said = app.go(["init", "--search", "find.js:search"]);
  assert.match(said, /that workflow is yours/);
  for (const [name, text] of Object.entries(mine)) assert.equal(app.read(name), text);
  const all = () => readdirSync(app.root, { recursive: true }).filter((name) => !name.startsWith(".git/") && statSync(path.join(app.root, name)).isFile()).map((name) => [name, app.read(name)]);
  const before = all();
  app.init();
  assert.deepEqual(all(), before);
  assert.match(app.go(["init", "--search", "find.js:search"], 2), /already there/);
});

test("no function to call: it says where the app searches and writes nothing", (t) => {
  const app = project(t, { "app/api/chat/route.ts": "export async function POST(req: Request) {\n  const hits = await store.similaritySearch(await req.text(), 4);\n  return Response.json(hits);\n}\n", ...DOCS });
  const said = app.go(["init"], 2);
  assert.match(said, /app\/api\/chat\/route\.ts:2/);
  assert.match(said, /Nothing was written/);
  assert.ok(!app.has("retrieval-check"));
});

test("a class that needs something is one step for the person", (t) => {
  const code = SEARCH.replace("export async function search", "export class Index {\n  constructor(folder) { this.folder = folder; }\n  async search").replace(/\n\}\n$/, "\n}}\n").replace('readdirSync("docs")', "readdirSync(this.folder)");
  const app = project(t, { "find.js": code, "main.js": 'import { Index } from "./find.js";\nexport const run = () => new Index("docs").search("x");\n', ...DOCS });
  const said = app.init([], 1);
  assert.match(said, /needs folder/);
  assert.match(said, /main\.js:2   export const run = \(\) => new Index\("docs"\)/);
  assert.match(app.init([], 2), /still has TODO on line \d/);
  app.put("retrieval-check/search.mjs", app.read("retrieval-check/search.mjs").replace("new Index(TODO)", 'new Index("docs")'));
  app.init();
});

test("an index that git does not keep", (t) => {
  const app = project(t, { "find.js": SEARCH.replaceAll('"docs', '"index'), "build.js": 'import { cpSync } from "node:fs";\ncpSync("docs", "index", { recursive: true });\n', ".gitignore": "index/\n", ...DOCS });
  assert.equal(spawnSync(process.execPath, ["build.js"], { cwd: app.root }).status, 0);
  assert.match(app.init(["--ask", "refund window"], 1), /--build/);
  assert.ok(!app.has(".github"));
  app.init(["--build", "node build.js"]);
  assert.match(app.read(".github/workflows/retrieval-check.yml"), /node build\.js/);
});

test("the names of the settings it reads become secrets, never their values", (t) => {
  const app = project(t, { "find.js": SEARCH.replace("const asked", 'if (!process.env.SEARCH_KEY) throw Error("no key");\n  const all = { ...process.env };\n  const asked'),
    ".env.local": "SEARCH_KEY=abcdef-very-private\nOTHER_KEY=not-read-by-the-search\n", ".gitignore": ".env*\n", ...DOCS });
  const said = app.init();
  assert.match(said, /add these as repository secrets: SEARCH_KEY\./);
  assert.match(app.read(".github/workflows/retrieval-check.yml"), /SEARCH_KEY: \$\{\{ secrets\.SEARCH_KEY \}\}/);
  for (const name of ["search.mjs", "questions.json", "baseline.jsonl"]) assert.doesNotMatch(app.read(`retrieval-check/${name}`), /very-private/);
  assert.doesNotMatch(said + app.read(".github/workflows/retrieval-check.yml"), /very-private|OTHER_KEY/);
});

test("an error from the app is shown without its keys", (t) => {
  const app = project(t, { "find.js": 'export async function search(query) { throw Error("401 for key " + process.env.SEARCH_KEY); }\n', ".env": "SEARCH_KEY=abcdef-very-private\n", ".gitignore": ".env\n" });
  const said = app.init([], 2);
  assert.match(said, /401 for key \[SEARCH_KEY\] \(find\.js:1\)/);
  assert.doesNotMatch(said, /very-private/);
});

test("a service on this machine stops the workflow", (t) => {
  const code = `import net from "node:net";\n${SEARCH.replace("const asked", 'await new Promise((done) => net.connect(9, "127.0.0.1").on("error", done).on("connect", done));\n  const asked')}`;
  const app = project(t, { "find.js": code, ...DOCS });
  assert.match(app.init([], 1), /port 9 on this machine/);
  assert.ok(!app.has(".github") && app.has("retrieval-check/baseline.jsonl"));
});

test("questions and sources that the project already has", (t) => {
  const rows = [["How long do I have to ask for a refund?", "docs/returns.md"], ["Where is the invoice download?", "docs/billing.md"], ["What are the delivery times?", "docs/shipping.md"]];
  const app = project(t, { "find.js": SEARCH, ...DOCS, "evals/set.jsonl": rows.map(([question, source]) => JSON.stringify({ question, expected_sources: [source] })).join("\n"),
    "logs/history.json": JSON.stringify(["a", "b", "c"].map((name) => ({ question: `private question ${name}` }))) });
  app.init();
  assert.deepEqual(app.questions().map((item) => [item.question, item.expected[0]]), rows);
});

test("an evaluation file says which field names the source", (t) => {
  const code = SEARCH.replace('source: "docs/" + name', 'source: name.length > 10 ? "guide" : "note", docId: name.slice(0, -3)');
  const rows = [["How long do I have to ask for a refund?", "returns"], ["Where is the invoice download?", "billing"], ["What are the delivery times?", "shipping"]];
  const app = project(t, { "find.js": code, ...DOCS, "data/rag-eval.json": JSON.stringify({ queries: rows.map(([q, id]) => ({ q, expect: [id] })) }) });
  app.init();
  assert.match(app.read("retrieval-check/search.mjs"), /hit\.docId/);
  assert.deepEqual(app.questions().map((item) => [item.question, item.expected[0]]), rows);
});

test("documents with the same headings, next to the package", (t) => {
  const app = project(t, { "README.md": "# App\n\n## Install it\nx\n" });
  for (const name of ["Alpha", "Beta", "Gamma", "Delta"]) app.put(`guides/${name.toLowerCase()}.md`, `# ${name}\n\n## Pricing\n${name} costs.\n\n## Overview\n${name} text.\n`);
  app.put("server/package.json", '{ "name": "server", "type": "module" }\n');
  app.put("server/find.js", SEARCH.replaceAll('"docs', '"../guides'));
  app.init([], 0, {}, path.join(app.root, "server"));
  const asked = JSON.parse(app.read("server/retrieval-check/questions.json")).questions.map((item) => [item.question, item.expected[0]]);
  assert.ok(asked.length >= 4 && asked.every(([question, source]) => source.includes(question.split(":")[0].toLowerCase())), JSON.stringify(asked));
});

test("what the search needs is taken from the app when the app exports it", (t) => {
  const code = SEARCH.replace("search(query, topK = 3)", "search(ctx, query, topK = 3)").replaceAll('"docs"', "ctx.folder");
  const app = project(t, { "find.js": code, "main.js": 'import { search } from "./find.js";\nsearch({ folder: "docs" }, "x");\n', ...DOCS });
  assert.match(app.init([], 1), /needs ctx[\s\S]*Your app calls search here:\n  main\.js:2/);
  const files = { "lib/engine.ts": "export interface Context { folder: string; size: number }\nexport async function retrieve(ctx: Context, query: string | string[]) { return [{ id: 'a' }]; }\n",
    "lib/context.ts": "import type { Context } from './engine';\nexport async function getContext(): Promise<Context> { return { folder: 'docs', size: 1 }; }\n" };
  const other = project(t, files, false);
  const [found] = findSearches(other.root, Object.keys(files).map((name) => path.join(other.root, name)));
  assert.equal(found.args, "await getContext(), question");
  assert.deepEqual([found.needs, found.helps[0].name], [[], "getContext"]);
});

test("a search that has to be prepared first is one step for the person", (t) => {
  const code = SEARCH.replace("const asked", 'if (!ready) throw Error("Index not initialized. Call openIndex() first.");\n  const asked') + "let ready = false;\nexport function openIndex() { ready = true; }\n";
  const app = project(t, { "find.js": code, ...DOCS });
  assert.match(app.init([], 1), /One step is yours: .*Call openIndex\(\) first/);
  app.put("retrieval-check/search.mjs", app.read("retrieval-check/search.mjs").replace("{ search as yourSearch }", "{ search as yourSearch, openIndex }").replace(/^TODO;.*$/m, "openIndex();"));
  app.init();
});

test("TypeScript without a declared kind is loaded as ES modules", async () => {
  const next = (url) => async () => ({ url, format: null });
  assert.equal((await resolve("x", {}, next("file:///app/lib/a.ts"))).format, "module");
  assert.equal((await resolve("x", {}, next("file:///app/lib/a.cts"))).format, null);
  assert.equal((await resolve("x", {}, next("file:///app/node_modules/x/a.ts"))).format, null);
});

test("a package inside a larger repository", (t) => {
  const app = project(t, {});
  for (const [name, text] of Object.entries({ "find.js": SEARCH, "package.json": '{ "name": "api", "type": "module" }\n', ...DOCS })) app.put(`apps/my api/${name}`, text);
  app.init([], 0, {}, path.join(app.root, "apps/my api"));
  const flow = app.read(".github/workflows/retrieval-check.yml");
  assert.match(flow, /working-directory: "apps\/my api"/);
  assert.match(flow, /\(cd \.\.\/\.\. && npm ci \|\| npm install\)/);
});

test("CommonJS, and a function that takes an object", (t) => {
  const code = SEARCH.replace('import { readdirSync, readFileSync } from "node:fs";', 'const { readdirSync, readFileSync } = require("node:fs");').replace("export async function search(query, topK = 3)", "async function searchDocs({ query, limit = 3 })").replace("slice(0, topK)", "slice(0, limit)");
  const app = project(t, { "package.json": '{ "name": "app" }\n', "lib/find.js": `${code}module.exports = { searchDocs };\n`, ...DOCS });
  app.init();
  assert.match(app.read("retrieval-check/search.mjs"), /searchDocs\(\{ query: question, limit: Math\.max\(K, 10\) \}\)/);
});

test("which functions it proposes", (t) => {
  const names = (files) => {
    const app = project(t, files, false);
    return findSearches(app.root, Object.keys(files).map((name) => path.join(app.root, name))).filter((item) => item.score > 0).map((item) => item.label);
  };
  assert.deepEqual(names({ "lib/rag.ts": "export interface Ask { query: string; topK?: number }\nexport async function retrieveContext({ query, topK }: Ask): Promise<{ id: string }[]> { return []; }\nexport function buildSearchQuery(query: string): string { return query; }\nexport async function deleteSearch(query: string) { return []; }\n" }), ["lib/rag.ts:retrieveContext"]);
  assert.deepEqual(names({ "components/find.tsx": '"use client";\nexport async function searchDocs(query: string) { return []; }\n' }), []);
  assert.deepEqual(names({ "lib/a.ts": 'export async function searchDocs(query: string) { return (await fetch(`/api/search?q=${query}`)).json(); }\n' }), []);
  assert.deepEqual(names({ "test/a.ts": "export async function searchDocs(query: string) { return []; }\n", "lib/web.ts": "export async function searchWeb(query: string) { return []; }\n" }), []);
  assert.deepEqual(names({ "tools/kb.ts": 'import { tool } from "ai";\nexport const searchKnowledge = tool({ description: "x", inputSchema: z.object({ question: z.string() }), execute: async ({ question }) => findRelevant(question) });\n' }), ["tools/kb.ts:searchKnowledge"]);
  assert.deepEqual(names({ "lib/s.ts": "class Store { constructor(private key: string) {} async search(query: string, k = 4): Promise<Hit[]> { return []; } }\nexport const store = new Store('x');\n" }), ["lib/s.ts:Store.search"]);
  assert.deepEqual(names({ "lib/r.ts": 'import { MemoryVectorStore } from "langchain/vectorstores/memory";\nexport async function getRetriever() {\n  const store = await MemoryVectorStore.fromTexts([], [], e);\n  return store.asRetriever({ k: 4 });\n}\n' }), ["lib/r.ts:getRetriever"]);
});

test("where each result says its source", () => {
  const read = (found) => readIds(found)?.slice(0, 2);
  assert.deepEqual(read([{ pageContent: "x", metadata: { source: "a.md", loc: 1 } }]), ["found", "hit.metadata.source"]);
  assert.deepEqual(read([[{ pageContent: "x", metadata: { source: "a.md" } }, 0.9]]), ["found", "hit[0].metadata.source"]);
  assert.deepEqual(read({ matches: [{ id: "a#1", score: 1, metadata: { title: "A" } }] }), ["found.matches", "hit.metadata.title"]);
  assert.deepEqual(read({ ids: [["a", "b"]], metadatas: [[{ url: "u" }, { url: "v" }]] }), ["found.metadatas[0]", "hit.url"]);
  assert.deepEqual(read([{ id: 3, content: "x" }]), ["found", "String(hit.id)"]);
  assert.equal(read("a long text"), undefined);
  assert.deepEqual(readSources([]), []);
  // A key is only ever a quoted name in the code that is written.
  assert.deepEqual(read({ 'x"];evil()//': [{ source: "a" }] }), ['found["x\\"];evil()//"]', "hit.source"]);
});

test("whether a source is a file of the repository", () => {
  for (const [source, yes] of [["docs/returns.md", true], ["/srv/app/docs/returns.md", true], ["returns.md", true], ["docs/returns.md#2", true], ["returns", true], ["Returns policy", true], ["docs/other.md", false], ["s", false], ["pre-returns.md", false]]) {
    assert.equal(belongs(source, "docs/returns.md", "Returns policy"), yes, source);
  }
});

test("wrong options are explained", (t) => {
  const app = project(t, { "find.js": SEARCH });
  assert.match(app.go(["init", "--k", "0"], 2), /--k needs a whole number from 1/);
  assert.match(app.go(["run", "--nope"], 2), /Usage: memora-checks init/);
  assert.match(app.go(["run"], 2), /Run memora-checks init first/);
  assert.match(app.go(["init", "--search", "find.js:nope"], 2), /These do:\n  find\.js:search/);
  assert.match(app.go(["init", "--help"]), /--github-summary/);
});
