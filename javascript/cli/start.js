// SPDX-License-Identifier: Apache-2.0
// Set up a retrieval check in your own TypeScript or JavaScript project, and run it. No network of its own.
//
// memora-checks init finds your search function, writes draft questions and a workflow. It never replaces a file.
// memora-checks run asks every question again and names the ones that lost their source since the saved run.
import { execFileSync, fork, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import * as ranked from "../src/ranked.js";
import { ASIDE, FOLDER, SKIP, findCalls, findSearches } from "./find.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const WORKFLOW = ".github/workflows/retrieval-check.yml";
const ASK = fileURLToPath(new URL("./ask.js", import.meta.url));
const ESM = new URL("./esm.js", import.meta.url).href;
const TSX = "tsx@4";
const LOGS = /log|history|session|feedback|trace|transcript|conversation|user|customer|cache/i;
const GOLD = ["expect", "relevant_paths", "relevantPaths", "expected_paths", "expectedPaths", "relevant", "relevantIds", "relevant_ids", "relevantDocs", "relevant_docs", "relevant_doc_ids", "expected", "expectedSources", "expected_sources", "expectedSource", "expected_source",
  "expectedIds", "expected_ids", "gold", "goldIds", "gold_ids", "gold_sources", "sources", "source"];
const NOT_DOCS = new Set(["AGENTS", "CLAUDE", "GEMINI", "CHANGELOG", "CONTRIBUTING", "CODE_OF_CONDUCT", "SECURITY", "LICENSE", "NOTICE"]);
const PLAIN_HEADINGS = new Set(["introduction", "overview", "installation", "table of contents", "contents", "license", "references", "summary", "conclusion", "getting started", "usage", "requirements", "contributing", "changelog"]);
const ORDINARY = /^(HOME|PATH|USER|LOGNAME|SHELL|TERM|LANG|LC_.*|TMP|TEMP|TMPDIR|PWD|TZ|CI|EDITOR|DISPLAY|HOSTNAME|PORT|DEBUG|(NO|FORCE)_COLOR|NODE_.*|npm_.*|NPM_.*|NEXT_RUNTIME|TSX_.*|ESBUILD_.*|XDG_.*|GITHUB_.*|RUNNER_.*|MEMORA_.*|SSL_.*|.*_proxy|.*_PROXY)$/;
const PRIVATE = /KEY|TOKEN|SECRET|PASS|PWD|URL|URI|DSN|CREDENTIAL|AUTH/;
const UNREADY = /not (?:yet |been )*(?:initiali[sz]ed|open(?:ed)?|loaded|ready|connected|configured)|\bcall \S+\(\)|\b(?:initiali[sz]e|open|load|connect) \w+ first/i;
const NOTE = "Drafts by memora-checks init. Nobody has checked them. Read each one: is it something people ask, and is that the source it should find? Fix or delete it, then remove its \"draft\" line. A draft that loses its source is named and never fails the check. A checked question does fail it.";

/** A message for the person, not a crash. */
class Stop extends Error {}

const posix = (from, to) => path.relative(from, to).split(path.sep).join("/");
const say = (text = "") => console.log(text);

/** Text from the project or an error, fit to print: without keys and without control characters. */
function safe(text) {
  let said = String(text).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, " ");
  for (const [name, value] of Object.entries(process.env)) {
    if (value.length >= 8 && PRIVATE.test(name) && !ORDINARY.test(name)) said = said.replaceAll(value, `[${name}]`);
  }
  return said.replace(/(:\/\/[^/\s:@]*:)[^@\s]+@/g, "$1[hidden]@")
    .replace(/((?:key|token|secret|password)\w*["']?\s*[=:]\s*["'])[^"']{6,}/gi, "$1[hidden]")
    .replace(/\b(?:sk|pk|rk|ghp|gho|ghs|hf|gsk|xox[abps]|AIza|eyJ|pcsk|github_pat)[-_]?[\w-]{12,}(?:\.[\w-]+)*/g, "[hidden]");
}

// --- Reading the repository ---

function git(folder, ...args) {
  try {
    return execFileSync("git", ["-c", "core.fsmonitor=false", "-C", folder, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });
  } catch {
    return null;
  }
}

/** What git would commit, or everything outside the usual build folders. */
function filesOf(root, links = false) {
  const listed = git(root, "ls-files", "-co", "--exclude-standard", "-z");
  const names = listed === null ? readdirSync(root, { recursive: true }).map(String) : listed.split("\0").filter(Boolean);
  return names.filter((name) => !name.split(/[/\\]/).some((part) => SKIP.has(part))).map((name) => path.join(root, name)).filter((file) => {
    try {
      return statSync(file).isFile() || links && lstatSync(file).isSymbolicLink();
    } catch {
      return links && lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink();
    }
  }).sort();
}

const settings = [];

/** The settings of the project, in the order that Next.js and Vite read them. What the terminal already says stays. */
function readSettings(root, top) {
  for (const folder of new Set([root, top])) {
    for (const name of [".env.development.local", ".env.local", ".env.development", ".env"]) {
      try {
        for (const [key, value] of Object.entries(parseEnv(readFileSync(path.join(folder, name), "utf8")))) {
          settings.push(key);
          process.env[key] ??= value;
        }
        say(`  read    ${posix(root, path.join(folder, name))} for the settings of your app`);
      } catch {}
    }
  }
}

// --- Asking your search, in a process of its own ---

/** What Node needs to load the code: nothing for JavaScript, tsx for TypeScript. */
function loader(root) {
  const inside = (folder) => {
    const file = path.join(folder, "tsx", "dist", "loader.mjs");
    return existsSync(file) ? file : null;
  };
  for (let folder = root; ; folder = path.dirname(folder)) {
    const file = inside(path.join(folder, "node_modules"));
    if (file) return file;
    if (folder === path.dirname(folder)) break;
  }
  const done = spawnSync("npm", ["exec", "--yes", `--package=${TSX}`, "--", "node", "-p", "process.env.PATH"], { cwd: tmpdir(), encoding: "utf8", shell: process.platform === "win32" });
  for (const folder of (done.stdout ?? "").trim().split(path.delimiter)) {
    const file = folder.endsWith(".bin") && inside(path.dirname(folder));
    if (file) return file;
  }
  throw new Stop("This project is written in TypeScript and Node needs tsx to run it. I could not get it from npm. Add it, then run this again: npm install --save-dev tsx");
}

const isTyped = (files) => files.some((file) => /(?<!\.d)\.[mc]?tsx?$/.test(file));

class Search {
  constructor(root, flags) {
    Object.assign(this, { root, flags, reached: new Set(), used: new Set() });
  }

  static async open(root, file, typed) {
    const flags = typed ? ["--import", pathToFileURL(loader(root)).href] : [];
    let search, said;
    for (;;) {
      search = new Search(root, flags);
      said = await search.start(file);
      // Two things that Next.js and other builders do: use the server side of a package, and import a package that cannot be required.
      const need = !said.error ? null : /server-only|Client Component/.test(said.error.message) ? "--conditions=react-server"
        : /No "exports" main defined|is not defined by "exports"/.test(said.error.message) ? ESM : null;
      if (!need || flags.includes(need)) break;
      search.close();
      flags.push(...(need === ESM ? ["--import", ESM] : [need]));
    }
    if (said.error) {
      search.close();
      throw new Stop(failure(`${path.basename(path.dirname(file)) === FOLDER ? `${FOLDER}/search.mjs` : "Your search"} could not be loaded`, said.error));
    }
    search.k = Number.isInteger(said.k) && said.k > 0 ? said.k : 5;
    return search;
  }

  async start(file) {
    this.child = fork(ASK, [], { cwd: this.root, execArgv: this.flags, stdio: ["ignore", 2, 2, "ipc"], env: process.env });
    this.child.on("error", () => {});
    await this.hear();
    return this.send({ load: file });
  }

  hear() {
    return new Promise((resolve, reject) => {
      const done = (act, value) => {
        clearTimeout(timer);
        this.child.off("message", heard).off("exit", left);
        act(value);
      };
      const heard = (said) => done(resolve, said);
      const left = (code) => done(reject, new Stop(`Your app ended the process (exit code ${code}) while the check was using it.`));
      const timer = setTimeout(() => done(reject, new Stop("Your search did not answer in two minutes.")), 120_000);
      this.child.on("message", heard).on("exit", left);
    });
  }

  async send(job) {
    this.child.send(job);
    const said = await this.hear();
    for (const name of said.reached ?? []) this.reached.add(name);
    for (const name of said.used ?? []) this.used.add(name);
    return said;
  }

  async ask(question) {
    const said = await this.send({ question });
    if (said.error) throw new Stop(failure(`Your search failed on ${JSON.stringify(question)}`, said.error));
    // A path on this machine means nothing on another one.
    const ids = said.ids.map((value) => tidy(value.replace(`file://${this.root}/`, "").replace(this.root + path.sep, "")));
    if (!ids.every(Boolean)) throw new Stop(`Your search returned a result with no name on ${JSON.stringify(question)}. See ${FOLDER}/search.mjs.`);
    return [...new Set(ids)];
  }

  close() {
    this.child?.removeAllListeners("exit");
    this.child?.kill();
  }
}

function failure(what, error) {
  let text = `${what}: ${error.name}: ${safe(error.message).slice(0, 300)}${error.where ? ` (${error.where})` : ""}`;
  if (/bun:|\bBun is not defined/.test(error.message)) text += "\nYour search uses modules that only Bun has. The check runs on Node, so it cannot load it.";
  else if (/Cannot find (module|package)/.test(error.message)) text += "\nInstall the packages of your app first. If that file is generated, run the command that generates it.";
  return text;
}

/** One line per source, and no signed links: they hold a key and change every time. */
function tidy(source) {
  if (/^https?:\/\//.test(source) && /[?&][\w-]*(sig|signature|token|key|expires|credential)[\w-]*=/i.test(source)) source = source.split("?")[0];
  return source.replace(/[\x00-\x1f\x7f-\x9f]/g, " ").split(/\s+/).filter(Boolean).join(" ");
}

// --- The files it writes ---

/** How another file imports this one. TypeScript wants the name that the file has after it is compiled. */
function specifier(from, file) {
  const name = file.replace(/\.tsx?$/, ".js").replace(/\.mts$/, ".mjs").replace(/\.cts$/, ".cjs").replace(/\.jsx$/, ".jsx");
  if (from === null) return pathToFileURL(file).href;
  const to = posix(from, name);
  return to.startsWith(".") ? to : `./${to}`;
}

function adapter(item, from, k, reading, fill = false) {
  const source = item.ready ?? item.maker ?? { file: item.file, name: item.out };
  const local = item.ready || item.owner === null && item.method && !item.call ? "searcher" : item.maker || item.call ? "getSearcher" : item.owner ?? (source.name === "default" || source.name === "search" ? "yourSearch" : source.name);
  const names = source.name === "default" ? local : `{ ${source.name}${source.name === local ? "" : ` as ${local}`} }`;
  let setup = "", target = local;
  if (item.maker || item.call) [setup, target] = [`const searcher = await getSearcher();\n`, "searcher"];
  else if (item.owner && !item.ready && !item.fixed) {
    [setup, target] = [`const searcher = new ${local}(${item.buildArgs});\n`, "searcher"];
    if (fill) setup += `TODO; // fill it here, for example: await searcher.${item.fills[0] ?? "add"}(your documents)\n`;
  } else if (fill) setup = "TODO; // prepare here what your app prepares when it starts, such as opening its index\n";
  if (item.owner) target += `.${item.name}`;
  if (item.method) target += `.${item.method}`;
  const last = Array.isArray(reading) ? `[...new Set(${reading[0]}.map((hit) => ${reading[1]}))];`
    : reading === null ? "[...new Set(found.map((hit) => TODO))];" : "found; // or say which part names the source: found.map((hit) => hit.metadata.source)";
  return `// How memora-checks asks your search a question. Yours to edit: init never writes it again.
import ${names} from ${JSON.stringify(specifier(from, source.file))};
${item.helps.map((help) => `import { ${help.name} } from ${JSON.stringify(specifier(from, help.file))};\n`).join("")}
export const K = ${k}; // how many results reach your model
${setup}
/** Return the source of each result, best first. Use names that survive a rebuild of the index. */
export async function search(question) {
  const found = await ${target}(${item.args});
  return ${last}
}
`;
}

/** Create a file. One that already exists is left as it is. */
function write(file, content, root) {
  mkdirSync(path.dirname(file), { recursive: true });
  try {
    writeFileSync(file, content, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    say(`  kept    ${posix(root, file)} (already there)`);
    return false;
  }
  say(`  wrote   ${posix(root, file)}`);
  return true;
}

function finished(folder) {
  const file = path.join(folder, "search.mjs");
  if (!existsSync(file)) throw new Stop(`There is no ${FOLDER}/search.mjs here. Run memora-checks init first, from the same folder.`);
  const lines = readFileSync(file, "utf8").split("\n").flatMap((line, i) => (/\bTODO\b/.test(line.replace(/\/\/.*/, "")) ? [i + 1] : []));
  if (lines.length) throw new Stop(`${FOLDER}/search.mjs still has TODO on line ${lines.join(", ")}. Put your own values there, then run memora-checks init again.`);
  return file;
}

// --- Questions ---

function headings(file) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return ["", []];
  }
  text = text.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  const clean = [...text.matchAll(/^(#{1,4})\s+(.+?)\s*#*$/gm)].map(([, marks, title]) => [marks.length,
    title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]*>|[`*_]|[\x00-\x1f\x7f-\x9f]/g, "").replace(/^[^\p{L}\p{N}]+/u, "").replace(/^\d+[.)]\s*/, "").trim()]);
  const top = clean.find(([level]) => level === 1)?.[1] ?? "";
  return [top, clean.map(([, title]) => title).filter((title) => title !== top && title.length > 5 && !PLAIN_HEADINGS.has(title.toLowerCase()))];
}

/** Whether an ID the search returned names this file, by its path, its name or its title. */
export function belongs(source, place, top) {
  source = source.replaceAll("\\", "/").trim().toLowerCase();
  place = place.toLowerCase();
  if (top && source === top.toLowerCase()) return true;
  const file = source.split(/[#?|]|:+(?=[\w ]*$)/)[0].trim().replace(/^\.?\//, ""); // Without the part that says where in the file.
  const suffix = path.posix.extname(place);
  if (file.endsWith(suffix)) return file === place || file.endsWith(`/${place}`) || place.endsWith(`/${file}`) || file === path.posix.basename(place);
  const stem = place.slice(0, -suffix.length).replace(/\/(index|readme|page)$/, "");
  return file.length > 3 && (file === stem || stem.endsWith(`/${file}`));
}

/** Headings of your own documents as questions. Kept only where the search proves that it reads those files. */
async function draftsFromDocs(top, files, ask, wanted) {
  let docs = [];
  const often = new Map();
  const last = (title) => title.slice(title.lastIndexOf(": ") + 1).trim();
  for (const file of files) {
    const place = posix(top, file), parts = place.split("/").slice(0, -1).map((part) => part.toLowerCase());
    if (!/\.(md|mdx|markdown)$/i.test(place) || NOT_DOCS.has(path.parse(place).name.toUpperCase()) || parts.some((part) => ASIDE.has(part) || /^\.(github|claude|cursor)$/.test(part))) continue;
    const [name, rest] = headings(file);
    const asks = rest.map((title) => (name && title.split(" ").length < 4 ? `${name}: ${title}` : title));
    if (!asks.length && name) asks.push(name);
    if (asks.length) docs.push({ place, top: name, asks });
    for (const title of new Set(asks.map(last))) often.set(title, (often.get(title) ?? 0) + 1);
  }
  // A heading that many documents share goes last, and only with the title of its document in front.
  const shared = (title) => often.get(last(title)) >= 3;
  docs = docs.map((doc) => ({ ...doc, asks: [...doc.asks.filter((title) => !shared(title)), ...doc.asks.filter((title) => shared(title) && title.startsWith(`${doc.top}: `))] }));
  // A title that several documents have, such as Overview, does not say which one was found.
  for (const doc of docs) if (docs.some((other) => other !== doc && other.top.toLowerCase() === doc.top.toLowerCase())) doc.unnamed = true;
  const names = (id, doc) => belongs(id, doc.place, doc.unnamed || PLAIN_HEADINGS.has(doc.top.toLowerCase()) ? "" : doc.top);
  const questions = [], known = new Set();
  for (let tries = 0, missed = 0; tries < wanted * 2 && questions.length < wanted && missed < 12; tries++) {
    // One heading of each document at a time, and first the documents that the search has already named.
    const next = docs.filter((doc) => doc.asks.length).sort((a, b) => Boolean(b.named) - Boolean(a.named) || (a.turn ?? 0) - (b.turn ?? 0))[0];
    if (!next) break;
    const title = next.asks.shift();
    next.turn = (next.turn ?? 0) + 1;
    if (known.has(title) || next.turn > 4) continue;
    known.add(title);
    const found = await ask(title);
    for (const doc of docs) doc.named ||= found.some((id) => names(id, doc));
    const source = found.find((id) => names(id, next));
    if (source !== undefined) questions.push({ question: title, expected: [source], draft: true, from: `a heading in ${next.place}` });
    else if (!next.named) missed++;
  }
  return questions;
}

/** Questions that already sit in a JSON or JSON Lines file, such as an evaluation set, with their sources if named. */
function questionsInData(root, files) {
  for (const file of files) {
    const place = posix(root, file);
    if (!/\.jsonl?$/.test(place) || /(^|\/)(package|tsconfig)[^/]*$/.test(place) || LOGS.test(place) || statSync(file).size > 2_000_000) continue; // What people really typed is not ours to copy.
    let rows;
    try {
      const text = readFileSync(file, "utf8");
      rows = place.endsWith("l") ? text.split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line)) : JSON.parse(text);
    } catch {
      continue;
    }
    if (!Array.isArray(rows)) rows = Object.values(rows ?? {}).find((value) => Array.isArray(value) && typeof value[0] === "object") ?? [];
    const found = new Map();
    for (const row of rows) {
      const text = row?.question ?? row?.query ?? row?.q;
      if (typeof text !== "string" || text.length <= 5 || text.length >= 300) continue;
      const gold = [GOLD.map((name) => row[name]).find((value) => value && (!Array.isArray(value) || value.length)) ?? []].flat();
      const name = text.split(/\s+/).filter(Boolean).join(" ");
      if (!found.has(name)) found.set(name, gold.every((value) => typeof value === "string" || Number.isInteger(value)) ? gold.map(String) : []);
    }
    if (found.size >= 3) return [...found].map(([text, gold]) => ({ text, place, gold }));
  }
  return [];
}

function questionsOf(folder) {
  let items;
  try {
    items = JSON.parse(readFileSync(path.join(folder, "questions.json"), "utf8")).questions;
  } catch (error) {
    if (error.code === "ENOENT") throw new Stop(`There is no ${FOLDER}/questions.json here. Run memora-checks init first, from the same folder.`);
  }
  if (!Array.isArray(items) || !items.length || !items.every((item) => item?.question && typeof item.question === "string" && Array.isArray(item.expected) && item.expected.length)) {
    throw new Stop(`${FOLDER}/questions.json needs a list of {"question": "...", "expected": ["source"]}.`);
  }
  // On one line each: a line of the report must not be able to pass for a command of GitHub.
  return items.map((item) => ({ ...item, question: tidy(item.question), expected: item.expected.map((id) => tidy(String(id))) }));
}

async function rowsOf(search, questions, known = new Map()) {
  const rows = [];
  for (const item of questions) {
    rows.push({ id: item.question, relevant: item.expected, retrieved: known.get(item.question) ?? await search.ask(item.question), ...(item.draft ? { group: "draft" } : {}) });
  }
  return rows;
}

const linesOf = (rows) => rows.map((row) => `${JSON.stringify(row)}\n`).join("");

// --- The workflow ---

/** The command that installs the app, and the file it was read from. */
function installOf(root, top) {
  for (let here = root; ; here = path.dirname(here)) {
    const up = path.relative(root, here).split(path.sep).join("/");
    const has = (name) => existsSync(path.join(here, name));
    const from = (command, file) => [up ? `(cd ${up} && ${command})` : command, up ? `${up}/${file}` : file];
    let manager = "";
    try {
      manager = JSON.parse(readFileSync(path.join(here, "package.json"), "utf8")).packageManager ?? "";
    } catch {}
    manager = /^(npm|pnpm|yarn|bun)@\d+(\.\d+)*(?=$|\+)/.exec(manager)?.[0] ?? "";
    if (has("pnpm-lock.yaml")) {
      const format = /lockfileVersion:\s*'?(\d+)/.exec(readFileSync(path.join(here, "pnpm-lock.yaml"), "utf8").slice(0, 200))?.[1];
      return from(`npx --yes ${manager.startsWith("pnpm") ? manager : `pnpm@${{ 5: 7, 6: 8 }[format] ?? 9}`} install --frozen-lockfile`, "pnpm-lock.yaml");
    }
    if (has("yarn.lock")) return from(/^yarn@[2-9]/.test(manager) || has(".yarnrc.yml") ? "corepack enable && yarn install --immutable" : "npx --yes yarn@1 install --frozen-lockfile", "yarn.lock");
    for (const name of ["bun.lock", "bun.lockb"]) if (has(name)) return from("npx --yes bun@1 install --frozen-lockfile", name);
    for (const name of ["package-lock.json", "npm-shrinkwrap.json"]) if (has(name)) return from(`${manager.startsWith("npm") ? `npm install --global ${manager} && ` : ""}npm ci || npm install`, name);
    if (here === top || here === path.dirname(here)) return ["npm install", "package.json"];
  }
}

/** The branch that changes are merged into, which is not always the one the person is on. */
function mainBranch(top) {
  const far = (git(top, "symbolic-ref", "--short", "refs/remotes/origin/HEAD") ?? "").trim().split("/").slice(1).join("/");
  const names = (git(top, "branch", "--format=%(refname:short)") ?? "").split("\n");
  return far || ["main", "master"].find((name) => names.includes(name)) || (git(top, "symbolic-ref", "--short", "HEAD") ?? "main").trim();
}

function workflow(root, top, build, secrets) {
  const [install, source] = installOf(root, top);
  const folder = posix(top, root);
  const where = folder ? `\n    defaults:\n      run:\n        working-directory: ${JSON.stringify(folder)}` : "";
  const env = secrets.length ? `\n    env:  # add each one in Settings, Secrets and variables, Actions${secrets.map((name) => `\n      ${name}: \${{ secrets.${name} }}`).join("")}` : "";
  const index = build ? `\n      - name: Prepare what git does not keep\n        run: |\n          ${build}` : "";
  return `# Written by memora-checks init. It asks your questions on every change and names the ones that lost their source.
name: Retrieval check

on:
  pull_request:
  push:
    branches: [${JSON.stringify(mainBranch(top))}]

permissions:
  contents: read

jobs:
  retrieval:
    runs-on: ubuntu-latest
    timeout-minutes: 20${where}${env}
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - uses: actions/setup-node@v6
        with:
          node-version: ${process.versions.node.split(".")[0]}
      - name: Install the app from ${source}
        run: |
          ${install}${index}
      - name: Name the questions that lost their source
        run: npx --yes memora-checks@${VERSION} run --github-summary
`;
}

/** Run the check where only the files that git keeps exist, as a build machine would. Returns what went wrong. */
function cleanCopy(root, top, build) {
  const place = realpathSync(mkdtempSync(path.join(tmpdir(), "memora-")));
  try {
    const own = ["search.mjs", "questions.json", "baseline.jsonl"].map((name) => path.join(root, FOLDER, name));
    const inside = new Set([top, root]);
    for (const file of [...filesOf(top, true), ...own]) {
      const to = path.join(place, path.relative(top, file));
      mkdirSync(path.dirname(to), { recursive: true });
      if (lstatSync(file).isSymbolicLink()) symlinkSync(readlinkSync(file), to);
      else copyFileSync(file, to);
      for (let folder = path.dirname(file); folder.startsWith(top) && !inside.has(folder); folder = path.dirname(folder)) inside.add(folder);
    }
    for (const folder of inside) { // The packages are the ones already installed here.
      const from = path.join(folder, "node_modules");
      if (existsSync(from)) symlinkSync(from, path.join(place, path.relative(top, from)), "junction");
    }
    const here = path.join(place, path.relative(top, root));
    if (build) {
      const env = { ...process.env, PATH: [path.join(root, "node_modules/.bin"), path.join(top, "node_modules/.bin"), process.env.PATH].join(path.delimiter) };
      const done = spawnSync(build, { shell: true, cwd: here, env, encoding: "utf8" });
      if (done.status) return `${JSON.stringify(build)} failed there: ${safe((done.stderr || done.stdout).trim().split("\n").at(-1) || done.status)}`;
    }
    const command = fileURLToPath(new URL("./check.js", import.meta.url));
    const done = spawnSync(process.execPath, [command, "run"], { cwd: here, encoding: "utf8", env: { ...process.env, MEMORA_STRICT: "1" } });
    if (done.status) return (done.status === 1 && done.stdout ? done.stdout : done.stderr).trim().split("\n").slice(0, 4).map(safe).join("\n") || `exit code ${done.status}`;
    return null;
  } finally {
    rmSync(place, { recursive: true, force: true }); // Links are removed, never followed.
  }
}

// --- Commands ---

function show(root, item) {
  if (!item.seen.length) return;
  say(`Your app ${item.owner ? `builds ${item.owner}` : `calls ${item.name}`} here:`);
  for (const place of item.seen) {
    const [, name, line] = /^(.*):(\d+)$/.exec(place);
    say(`  ${place}   ${safe(readFileSync(path.join(root, name), "utf8").split("\n")[line - 1].trim()).slice(0, 160)}`);
  }
}

async function choose(found, wanted, calls, most, typed) {
  if (wanted) {
    const exact = found.find((item) => [item.label, item.name, item.where, item.label.split(":")[1]].includes(wanted.replace(/^\.\//, "")));
    if (exact) return exact;
    const known = found.slice(0, 8).map((item) => `  ${item.label}   ${item.where}`).join("\n");
    throw new Stop(`No exported function that takes a question matches --search ${wanted}.${known && ` These do:\n${known}`}`);
  }
  const good = found.filter((item) => item.score > 0).slice(0, 5);
  if (!good.length) {
    const places = calls.slice(0, 4).map((place) => `\n  ${safe(place)}`).join("");
    throw new Stop(`I did not find an exported function that takes a question and returns results.\n${places && `Your app searches here, inside other code:${places}\n`}Export one, for example search(question), and run memora-checks init --search path/to/file.ts:search.\nNothing was written.`);
  }
  say("Functions that look like your search:");
  good.forEach((item, i) => say(`  ${i + 1}. ${item.label}   ${item.where}${item.helps.map((help) => `, with ${help.name} from ${path.basename(help.file)}`).join("")}`));
  say(`Nothing has been run yet. I will call the one you choose up to ${most} times. If it uses a paid model, each call is billed.`);
  if (typed === "download") say(`Node needs tsx to run TypeScript and this project does not have it, so npm will download ${TSX} to its cache. Your package.json stays as it is.`);
  if (!process.stdin.isTTY) throw new Stop(`Say which one answers your users: memora-checks init --search ${good[0].label}`);
  const answer = (await prompt("Which one answers your users? A number, Enter for 1, or n to stop: ")) || "1";
  if (!/^\d+$/.test(answer) || !good[answer - 1]) throw new Stop("Nothing was written.");
  return good[answer - 1];
}

async function prompt(text) {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await input.question(text)).trim();
  } finally {
    input.close();
  }
}

/** Call the search with a few questions until one answer shows where the source is. */
async function probe(item, root, k, asks, typed) {
  const place = mkdtempSync(path.join(tmpdir(), "memora-"));
  let search;
  try {
    const file = path.join(place, "search.mjs");
    writeFileSync(file, adapter(item, null, k));
    search = await Search.open(root, file, typed);
    let last, first;
    for (const { text: question, gold = [] } of asks) {
      if (first && !gold.length) break; // Only a question whose source is known can still say more.
      last = await search.send({ question, probe: true, gold });
      if (last.error) throw new Stop(failure(`${item.label} failed on ${JSON.stringify(question)}`, last.error));
      if (last.reading?.[3]) return last.reading;
      first ??= last.reading;
    }
    if (first) return first;
    if (last.empty) throw new Stop(`${item.label} found nothing for ${asks.length} questions. Is your index built? Try a question you know it answers: memora-checks init --ask "..."\nNothing was written.`);
    say(`It returned ${last.shape}, and I could not tell where the source is.`);
    return null;
  } finally {
    search?.close();
    rmSync(place, { recursive: true, force: true });
  }
}

async function init(args) {
  const root = realpathSync(process.cwd());
  const top = realpathSync((git(root, "rev-parse", "--show-toplevel") ?? root).trim());
  const folder = path.join(root, FOLDER), target = path.join(folder, "search.mjs");
  const files = filesOf(root), typed = isTyped(files), all = top === root ? files : filesOf(top);
  const asks = [...(args.ask ?? [])];
  if (args.questions) asks.push(...readFileSync(args.questions, "utf8").split("\n").map((line) => line.trim()).filter(Boolean));
  const data = questionsInData(root, files);
  if (!existsSync(target)) {
    let have = root;
    while (!existsSync(path.join(have, "node_modules/tsx")) && have !== path.dirname(have)) have = path.dirname(have);
    const item = await choose(findSearches(root, files), args.search, findCalls(root, files), 10 + 5 * args.count, typed && have === path.dirname(have) ? "download" : "");
    const missing = [...item.build, ...item.needs];
    if (missing.length) {
      write(target, adapter(item, folder, args.k ?? 5), root);
      say(`\nOne step is yours: ${item.label} also needs ${missing.join(", ")}.\nOpen ${FOLDER}/search.mjs, replace each TODO with what your app uses, and run memora-checks init again.`);
      show(root, item);
      return 1;
    }
    say(`\nRunning your own code: ${item.label}, with a few questions.`);
    readSettings(root, top);
    const said = all.filter((file) => /\.mdx?$/.test(file)).flatMap((file) => headings(file).flat().filter(Boolean).slice(0, 2)), step = Math.max(1, said.length / 6);
    const heads = [0, 1, 2, 3, 4, 5].map((i) => said[Math.floor(i * step)]).filter(Boolean); // From all over the documents.
    let reading;
    try {
      reading = await probe(item, root, args.k ?? 5, [...data.slice(0, 3), ...[...asks, ...heads, "How do I get started?"].map((text) => ({ text }))], typed);
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      if (item.owner && !item.ready && !item.maker && !item.fixed) {
        say(`  ${error.message.split("\n")[0]}`);
        write(target, adapter(item, folder, args.k ?? 5, undefined, true), root);
        say(`\nOne step is yours: build ${item.owner} the way your app does, with its settings and its documents.\nOpen ${FOLDER}/search.mjs, do it where it says TODO, and run memora-checks init again.`);
        show(root, item);
        return 1;
      }
      if (UNREADY.test(error.message)) {
        write(target, adapter(item, folder, args.k ?? 5, undefined, true), root);
        say(`\nOne step is yours: ${error.message}\nOpen ${FOLDER}/search.mjs, prepare there what your app prepares when it starts, where it says TODO, and run memora-checks init again.`);
        return 1;
      }
      throw new Stop(`${error.message}\nTo use another function: memora-checks init --search path/to/file.ts:function`);
    }
    write(target, adapter(item, folder, args.k ?? 5, reading), root);
    if (!reading) {
      say(`\nOne step is yours: on the last line of ${FOLDER}/search.mjs, say which part of each result names its source. Then run memora-checks init again.`);
      return 1;
    }
    say(`  each result is named by ${reading[2]}`);
    if (["id", "_id", "id_", "chunkId", "chunk_id", "a number"].includes(reading[2])) say("  if a rebuild of your index gives new ids, name the file or the title instead, in search.mjs");
    if (reading[2].includes("first words")) say("  your search does not say where a passage comes from, so a new chunk size will look like a loss,\n  and those first words of your documents are saved in baseline.jsonl");
  } else if (args.search) throw new Stop(`${FOLDER}/search.mjs is already there, so --search was not used. Delete that file to choose another function.`);
  else {
    say(`Running your own code through ${FOLDER}/search.mjs, which is already there.`);
    readSettings(root, top);
  }
  const search = await Search.open(root, finished(folder), typed);
  let questions;
  try {
    const seen = new Map();
    const ask = async (question) => {
      if (!seen.has(question)) seen.set(question, await search.ask(question));
      return seen.get(question);
    };
    if (!existsSync(path.join(folder, "questions.json"))) {
      let said = asks.map((text) => [text, "you typed it"]);
      let docs = said.length ? [] : await draftsFromDocs(top, all, ask, args.count);
      if (!said.length && data.length) {
        const found = data.slice(0, args.count).filter(({ gold }) => gold.length).map(({ text, place, gold }) => ({ question: text, expected: gold, draft: true, from: `${place}, sources included` }));
        let same = 0;
        for (const row of found) same += (await ask(row.question)).some((id) => row.expected.includes(id));
        // Only when that file and the search name things the same way.
        if (found.length >= 3 && same * 2 >= found.length) docs = found;
        else if (docs.length < 3) said = data.slice(0, args.count).map(({ text, place }) => [text, `a question in ${place}`]);
      }
      if (!said.length && docs.length < 3 && process.stdin.isTTY) {
        say("\nType a few questions people ask your app, one per line. An empty line ends.");
        for (let line; (line = await prompt("  > ")); ) said.push([line, "you typed it"]);
      }
      const items = said.length ? [] : docs, silent = [];
      for (const [text, origin] of said) {
        const [first] = await ask(text);
        if (first === undefined) silent.push(text);
        else items.push({ question: text, expected: [first], draft: true, from: `${origin}; the source is what your search finds first today` });
      }
      if (silent.length) say(`  left out ${silent.length} questions your search finds nothing for, such as ${JSON.stringify(silent[0])}`);
      if (!items.length) throw new Stop("I could not draft questions: your documents are not in this repository, or your search does not name its files.\nGive a few yourself: memora-checks init --ask \"How do refunds work?\" --ask \"...\"");
      write(path.join(folder, "questions.json"), `${JSON.stringify({ note: NOTE, questions: items }, null, 2)}\n`, root);
    }
    questions = questionsOf(folder);
    if (!existsSync(path.join(folder, "baseline.jsonl"))) {
      const first = await rowsOf(search, questions, seen), again = await rowsOf(search, questions);
      const near = (row) => row.retrieved.slice(0, search.k).join("\n");
      const moved = first.filter((row, i) => near(row) !== near(again[i]));
      write(path.join(folder, "baseline.jsonl"), linesOf(first), root);
      const named = new Set(first.flatMap((row) => row.retrieved));
      if (named.size === 1 && first.length > 1) say(`  careful: every answer names the same source, ${JSON.stringify([...named][0])}. Name something finer in ${FOLDER}/search.mjs, then delete\n  questions.json and baseline.jsonl there and run memora-checks init again`);
      const part = [...named].sort().find((name) => /\.\w{2,5}(#|::?)\w*\d+$/.test(name));
      if (part) say(`  your results carry a chunk number, such as ${part}. If a new chunk size should not count as a loss, return only the file name in ${FOLDER}/search.mjs`);
      if (moved.length) say(`  careful: ${moved.length} of ${first.length} answers changed between two runs in a row, such as ${JSON.stringify(moved[0].id)}`);
    }
  } finally {
    search.close();
  }
  const secrets = [...search.used].filter((name) => process.env[name] && !ORDINARY.test(name) && (settings.includes(name) || PRIVATE.test(name))).sort();
  say("\nTrying it in a clean copy, with only what git keeps, as GitHub will.");
  if (args.build) say(`  first, there: ${args.build}`);
  const loose = (git(top, "ls-files", "-o", "--exclude-standard", "-z") ?? "").split("\0").filter((name) => name && !name.split("/").includes(FOLDER) && name !== WORKFLOW);
  if (loose.length) say(`  this counts ${loose.length} files you have not committed yet, such as ${safe(loose[0])}`);
  const wrong = cleanCopy(root, top, args.build);
  if (wrong) {
    say(`  it does not work there yet:\n    ${wrong.replaceAll("\n", "\n    ")}`);
    say("\nYour index, or a file that is generated, is probably not in git. Say which command makes it, and I will write the workflow:\n  memora-checks init --build \"npm run build-index\"\nUntil then you can already run memora-checks run on this machine.");
    return 1;
  }
  say("  it works there");
  const local = secrets.filter((name) => /localhost|127\.0\.0\.1|host\.docker|0\.0\.0\.0/.test(process.env[name])).map((name) => `${name}, which points at this machine`);
  const here = local.length ? local : [...search.reached].sort();
  if (here.length) {
    say(`\nOne thing is missing before I can write the workflow. Your search uses ${here.join("; ")}.\nGitHub cannot reach it. Point the check at a small hosted copy, or start the service in the workflow.\nOn this machine the check already works: memora-checks run`);
    return 1;
  }
  if (git(root, "rev-parse", "--show-toplevel") === null) say("This folder is not a git repository, so there is no workflow. In your own build, run: memora-checks run");
  else if (!write(path.join(top, WORKFLOW), workflow(root, top, args.build, secrets), top) && !/memora-checks\S* run/.test(readFileSync(path.join(top, WORKFLOW), "utf8"))) {
    say(`  that workflow is yours and does not run this check. Add a step to it: npx --yes memora-checks@${VERSION} run`);
  }
  say(`\n${questions.length} questions, ${questions.filter((item) => item.draft).length} of them drafts that nobody has checked:`);
  for (const item of questions.slice(0, 5)) say(`  ${safe(item.question)}  ->  ${safe(item.expected[0])}`);
  say(`\nNext:\n  1. Read ${FOLDER}/questions.json. Fix or delete each draft and remove its "draft" line.
  2. Commit these files. Every pull request then names the questions that lost their source.
  3. When a change is meant: npx memora-checks run --accept saves the new results.
  ${FOLDER}/ holds your questions and the names of your sources. In a public repository anyone can read them.`);
  if (secrets.length) say(`  Before that, add these as repository secrets: ${secrets.join(", ")}. Pull requests from forks do not get them.`);
  return 0;
}

async function run(args) {
  const root = realpathSync(process.cwd()), folder = path.join(root, FOLDER), file = finished(folder), questions = questionsOf(folder);
  if (!process.env.MEMORA_STRICT && !process.env.CI) readSettings(root, realpathSync((git(root, "rev-parse", "--show-toplevel") ?? root).trim()));
  const search = await Search.open(root, file, isTyped(filesOf(root)));
  let rows;
  try {
    rows = await rowsOf(search, questions);
  } finally {
    search.close();
  }
  const baseline = path.join(folder, "baseline.jsonl");
  if (args.accept) {
    writeFileSync(baseline, linesOf(rows));
    say(`Saved what your search finds today for ${rows.length} questions in ${FOLDER}/baseline.jsonl`);
    return 0;
  }
  if (!existsSync(baseline)) throw new Stop(`There is no ${FOLDER}/baseline.jsonl to compare with. Save one: memora-checks run --accept`);
  // The questions file decides what is expected and what is a draft, also for the saved run.
  const labels = new Map(rows.map((row) => [row.id, row]));
  const saved = readFileSync(baseline, "utf8").split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line)).map((row) => {
    const label = labels.get(row.id);
    return label ? { ...row, relevant: label.relevant, group: label.group } : row;
  });
  const [before, after, extra] = ranked.shared([ranked.parse(linesOf(saved))], [ranked.parse(linesOf(rows))]);
  const result = { ...ranked.compareRuns(before, after, args.k ?? search.k), ...extra };
  const lost = [...result.worse, ...result.mixed], drafts = lost.filter((item) => item.group === "draft");
  let report = ranked.text(result);
  if (drafts.length) report += `\n${drafts.length} of the questions that got worse are drafts nobody has checked: named, not counted as a failure`;
  say(report);
  if (args.summary && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Questions that lost their source\n\n\`\`\`\`text\n${report}\n\`\`\`\`\n`);
  if (process.env.GITHUB_ACTIONS && lost.length) say(`::${drafts.length === lost.length ? "warning" : "error"}::Lost their source: ${lost.slice(0, 5).map((item) => item.id).join("; ").replaceAll("%", "%25").replace(/[\r\n]/g, " ")}`);
  return Number(lost.length > (process.env.MEMORA_STRICT ? 0 : args.maxLost + drafts.length));
}

export const usage = `Usage: memora-checks init [options]   set up the check in this project
       memora-checks run [options]    ask the questions again and name the ones that lost their source

init
  --search FILE:FUNCTION   your own search function, if I pick the wrong one
  --ask QUESTION           a question people ask your app; repeat it
  --questions FILE         a text file with one question per line
  --build COMMAND          the command that makes what git does not keep, such as your index
  --k N                    how many results reach your model (default 5)
  --count N                how many questions to draft (default 12)
run
  --accept                 save the results of now as the ones to compare with
  --k N                    look at this many results instead of K in search.mjs
  --max-lost N             checked questions allowed to lose their source (default 0)
  --github-summary         also write the report to the job summary

Exit codes: 0 passed, 1 a checked question lost its source or a step is yours, 2 it could not run.`;

const number = (value, name, least) => {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value) || Number(value) < least) throw new Stop(`--${name} needs a whole number from ${least}.`);
  return Number(value);
};

export async function main([command, ...argv]) {
  try {
    let values;
    try {
      ({ values } = parseArgs({ args: argv, options: {
        help: { type: "boolean", short: "h" }, k: { type: "string" }, ...(command === "init"
          ? { search: { type: "string" }, ask: { type: "string", multiple: true }, questions: { type: "string" }, build: { type: "string" }, count: { type: "string" } }
          : { accept: { type: "boolean" }, "max-lost": { type: "string" }, "github-summary": { type: "boolean" } }),
      } }));
    } catch (error) {
      throw new Stop(`${error.message}\n\n${usage}`);
    }
    if (values.help) {
      say(usage);
      return 0;
    }
    if (values.build && /[\r\n]/.test(values.build)) throw new Stop("--build needs a command on one line.");
    const args = { ...values, k: number(values.k, "k", 1), count: number(values.count, "count", 1) ?? 12, maxLost: number(values["max-lost"], "max-lost", 0) ?? 0, summary: values["github-summary"] };
    return await (command === "init" ? init : run)(args);
  } catch (error) {
    console.error(error instanceof Stop ? error.message : `Cannot continue: ${safe(error.message)}`);
    return 2;
  }
}
