// SPDX-License-Identifier: Apache-2.0
// Finds the functions of a TypeScript or JavaScript project that look like its search. Nothing is imported or run.
import { readFileSync } from "node:fs";
import path from "node:path";

export const FOLDER = "retrieval-check";
export const SKIP = new Set(["node_modules", "dist", "build", "out", "coverage", ".next", ".nuxt", ".output", ".svelte-kit", ".turbo", ".vercel", "vendor", ".git", FOLDER]);
export const ASIDE = new Set(["test", "tests", "__tests__", "__mocks__", "testing", "e2e", "eval", "evals", "evaluation", "benchmark", "benchmarks", "bench", "examples", "fixtures", "migrations"]);
const NOT_THE_APP = new Set([...ASIDE, "docs", "scripts", "stories"]); // Folders whose code is not what answers people.
const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const VERBS = [["retriev", 5], ["search", 4], ["similar", 4], ["lookup", 2], ["rank", 2], ["recommend", 2], ["find", 1], ["context", 1]];
const ASKS_AN_INDEX = /^(run_)?query(_(the_)?(index|docs|documents?|knowledge|kb|vectors?|vector_\w+|store|chunks|rag|collection|embeddings|pinecone|qdrant|chroma|weaviate|points|all)\b.*)?$/; // In "queryTerms" it is a noun.
const OTHER_JOBS = /analy[sz]e|decompose|split|resolve|secret|intent|web|google|tavily|rewrite|expand|build|make|creat|embed|log|(?<!in)format|parse|valid|cache|config|route|index_|stat|count|augment|extract|compile|token|normali|classif|detect|terms|title|url|plugin|stream|multimodal|answer|rerank|render|highlight|debounce|param|tsquery|^(is|has|use|handle|on|to|with)_/;
// Names that change something, or that search somewhere else. They are never proposed.
const CHANGES = /(^|_)(delete|remove|drop|clear|purge|reset|insert|update|upsert|save|store|add|set|write|send|post|submit|publish|run|exec|execute|sql|crawl|download|scrape|train|sync|mark|record|track|cancel|approve)(_|$)/;
const ELSEWHERE = /web|google|bing|tavily|serp|duckduckgo|brave|exa(?![a-z])|firecrawl|arxiv|pubmed|wikipedia|youtube|github|jira|slack|gmail|spotify|npm/i;
const PLAIN = /^(Promise<\s*)?(string|number|boolean|void|never|bigint|RegExp|Response|NextResponse|JSX\.Element|React\w*|ReadableStream|AsyncGenerator|SQL|Buffer)\b(?!\s*\[)/;
const ASKED = new Set(["query", "question", "q", "text", "prompt", "querytext", "searchquery", "userquery", "querystr", "userquestion", "input", "term", "searchterm", "message", "usermessage", "keyword"]);
const LIMITS = ["k", "topk", "topn", "nresults", "limit", "numresults", "maxresults", "matchcount", "n", "top", "size", "take", "count"];
const STORES = /\bnew\s+\w*(?:VectorStore|PineconeStore|QdrantVectorStore|MemoryVectorStore|Chroma|PGVectorStore|FaissStore|HNSWLib|MongoDBAtlasVectorSearch|SupabaseVectorStore)\s*\(|\b(?:\w*VectorStore|PineconeStore|Chroma|PGVectorStore|FaissStore|HNSWLib|LanceDB|MongoDBAtlasVectorSearch|Weaviate\w*|Redis\w*Store)\s*\.\s*(?:from|load|initialize)\w*\s*\(/;

const snake = (name) => name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
const plain = (name) => name.replace(/[_$]/g, "").toLowerCase();
const posix = (root, file) => path.relative(root, file).split(path.sep).join("/");
const folders = (place) => place.split("/").slice(0, -1).map((part) => part.toLowerCase());

/** The same text with comments, strings and regular expressions turned into spaces, so that brackets can be counted. */
export function blank(source) {
  const out = source.split("");
  const wipe = (from, to) => { for (let i = from; i < to && i < out.length; i++) if (out[i] !== "\n") out[i] = " "; };
  const templates = [];
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i], next = source[i + 1];
    if (char === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      wipe(i, end < 0 ? source.length : end);
      i = end < 0 ? source.length : end - 1;
    } else if (char === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      wipe(i, end < 0 ? source.length : end + 2);
      i = end < 0 ? source.length : end + 1;
    } else if (char === '"' || char === "'") {
      let end = i + 1;
      while (end < source.length && source[end] !== char && source[end] !== "\n") end += source[end] === "\\" ? 2 : 1;
      wipe(i + 1, end);
      i = end;
    } else if (char === "`" || (char === "}" && templates.length && templates.at(-1) === depth)) {
      if (char === "}") templates.pop();
      let end = i + 1;
      while (end < source.length && source[end] !== "`" && !(source[end] === "$" && source[end + 1] === "{")) end += source[end] === "\\" ? 2 : 1;
      wipe(char === "}" ? i : i + 1, end);
      if (source[end] === "$") {
        templates.push(depth);
        wipe(end, end + 2);
        end++;
      }
      i = end;
    } else if (char === "/" && /(^|[(,=:[!&|?{};\n]|\breturn)\s*$/.test(source.slice(Math.max(0, i - 40), i))) {
      let end = i + 1, inside = false;
      while (end < source.length && source[end] !== "\n" && (inside || source[end] !== "/")) {
        if (source[end] === "[") inside = true;
        if (source[end] === "]") inside = false;
        end += source[end] === "\\" ? 2 : 1;
      }
      if (source[end] === "/") {
        wipe(i, end + 1);
        i = end;
      }
    } else if (char === "{") depth++;
    else if (char === "}") depth--;
  }
  return out.join("");
}

const PAIRS = { "(": ")", "{": "}", "[": "]" };

/** Where the bracket that opens at this place closes. */
function closes(code, at) {
  let depth = 0;
  for (let i = at; i < code.length; i++) {
    if (PAIRS[code[i]]) depth++;
    else if (")}]".includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}

/** Split at the commas (or semicolons) that are not inside brackets. */
function parts(code, by = ",") {
  const found = [];
  let depth = 0, from = 0;
  for (let i = 0; i < code.length; i++) {
    if ("({[<".includes(code[i])) depth++;
    else if (")}]".includes(code[i]) || (code[i] === ">" && code[i - 1] !== "=")) depth--;
    else if (!depth && by.includes(code[i])) {
      found.push(code.slice(from, i));
      from = i + 1;
    }
  }
  return [...found, code.slice(from)].map((part) => part.trim()).filter(Boolean);
}

/** The place of the first of these characters outside brackets. */
function outside(code, chars) {
  let depth = 0;
  for (let i = 0; i < code.length; i++) {
    if (!depth && chars.includes(code[i]) && !(code[i] === "=" && code[i + 1] === ">")) return i;
    if ("({[<".includes(code[i])) depth++;
    else if (")}]".includes(code[i]) || (code[i] === ">" && code[i - 1] !== "=")) depth--;
  }
  return -1;
}

/** The fields of an object type written in the code, as { name, free }: free when it can be left out. */
function fields(type, types) {
  const inline = /^\{([\s\S]*)\}$/.exec(type.trim());
  const body = inline ? inline[1] : types.get(/^(?:Readonly<|Partial<)?\s*(\w+)/.exec(type.trim())?.[1]);
  if (body === undefined) return null;
  const all = /^Partial</.test(type.trim());
  return parts(body.replace(/\n(?=\s*(?:readonly\s+)?[\w$]+\??\s*:)/g, ";"), ",;").flatMap((part) => {
    const found = /^(?:readonly\s+)?([\w$]+)(\?)?\s*:/.exec(part);
    return found ? [{ name: found[1], free: all || Boolean(found[2]) }] : [];
  });
}

/** What the parameters take: how to pass the question, what limits the results, and what else is needed. */
function signature(code, types, given = new Map()) {
  let ask = null, limit = null;
  const args = [], needs = [], helps = [];
  const list = parts(code).filter((part) => !/^this\s*:/.test(part));
  for (const part of list) {
    const equals = outside(part, "="), colon = outside(equals < 0 ? part : part.slice(0, equals), ":");
    const name = part.slice(0, colon >= 0 ? colon : equals >= 0 ? equals : undefined).trim();
    const type = colon < 0 ? "" : part.slice(colon + 1, equals < 0 ? undefined : equals).trim();
    let free = equals >= 0 || name.endsWith("?") || name.startsWith("...");
    const own = name.replace(/^(?:(?:public|private|protected|readonly)\s+)*/, "").replace(/\?$/, "");
    let inner = null;
    if (own.startsWith("{")) {
      const known = new Map((fields(type, types) ?? []).map((field) => [field.name, field.free]));
      inner = parts(own.slice(1, -1)).filter((field) => !field.startsWith("...")).map((field) => {
        const key = /^[\w$]+/.exec(field)?.[0] ?? "";
        return { name: key, free: field.includes("=") || (known.get(key) ?? false) };
      });
    } else if (!/^(string|number|boolean)\b/.test(type)) inner = fields(type, types);
    const holds = (names) => inner.some((field) => names(plain(field.name)));
    if (inner && !own.startsWith("{") && !free && !holds((field) => ASKED.has(field)) && (given.has(type) || !holds((field) => LIMITS.includes(field)) && holds(() => true))) inner = null; // Something the app holds, such as a client.
    if (inner) {
      const asked = ask ? undefined : inner.find((field) => ASKED.has(plain(field.name)));
      const most = limit ? undefined : inner.find((field) => LIMITS.includes(plain(field.name)));
      const rest = inner.filter((field) => !field.free && field !== asked && field !== most).map((field) => field.name);
      if (asked) ask = asked.name;
      else if (free && !most) { args.push(null); continue; }
      if (most) limit = most.name;
      if (!asked && !free) needs.push(...rest);
      else if (asked) needs.push(...rest);
      const pairs = [asked && (asked.name === "question" ? "question" : `${asked.name}: question`), most && `${most.name}: Math.max(K, 10)`,
        ...(asked || !free ? rest : []).map((key) => `${key}: TODO`)].filter(Boolean);
      args.push(pairs.length ? `{ ${pairs.join(", ")} }` : null);
      if (!pairs.length && !free) { args[args.length - 1] = "{}"; }
    } else if (!ask && ASKED.has(plain(own)) && !/^(number|boolean)\b/.test(type) && type.split("|").some((one) => !/\[\]$|^\s*(readonly|Array<|null|undefined)/.test(one))) {
      ask = own;
      args.push("question");
    } else if (!limit && LIMITS.includes(plain(own))) {
      limit = own;
      args.push("Math.max(K, 10)");
    } else {
      const help = given.get(/^\w+$/.exec(type)?.[0]); // The app exports one, or a function without arguments that gives one.
      args.push(free ? null : help ? help.code : "TODO");
      if (!free && help) helps.push(help);
      else if (!free) needs.push(own);
    }
  }
  while (args.length && args.at(-1) === null) args.pop();
  return { ask, limit, needs, helps, args: args.map((arg) => arg ?? "undefined").join(", ") };
}

/** After the parameters: the return type and where the body starts and ends. */
function rest(code, at, arrow) {
  let i = at + 1, type = "";
  while (/\s/.test(code[i])) i++;
  if (code[i] === ":") {
    const from = ++i;
    for (let depth = 0; i < code.length; i++) {
      if (code[i] === "{") {
        if (!depth && !/[:<|&,(=[]\s*$/.test(code.slice(from - 1, i))) break;
        i = closes(code, i);
        if (i < 0) return { type: "", body: "" };
      } else if ("(<[".includes(code[i])) depth++;
      else if (code[i] === "=" && code[i + 1] === ">") { if (!depth) break; i++; }
      else if (")>]".includes(code[i])) depth--;
      else if (code[i] === ";" && !depth) return { type: "", body: "" }; // An overload or an abstract method.
    }
    type = code.slice(from, i).trim();
  }
  if (arrow) {
    if (code.slice(i, i + 2) !== "=>") return null;
    i += 2;
    while (/\s/.test(code[i])) i++;
  }
  const end = code[i] === "{" ? closes(code, i) : code.indexOf(";", i);
  return { type, from: i, to: end < 0 ? code.length : end, body: code.slice(i, end < 0 ? undefined : end + 1) };
}

/** Interfaces and object types of a file, by name. */
function typesOf(code, into) {
  for (const found of code.matchAll(/\b(?:interface\s+(\w+)(?:\s+extends\s+[\w\s,<>]+)?|type\s+(\w+)\s*=)\s*\{/g)) {
    const open = found.index + found[0].length - 1, end = closes(code, open);
    if (end > 0 && !into.has(found[1] ?? found[2])) into.set(found[1] ?? found[2], code.slice(open + 1, end));
  }
  return into;
}

/** What a file exports: the name others import, by the name it has inside. */
function exportsOf(code) {
  const out = new Map();
  for (const [, word, name] of code.matchAll(/\bexport\s+(default\s+)?(?:declare\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\s*\*?|class|const|let|var)\s+([\w$]+)/g)) out.set(name, word ? "default" : name);
  for (const [, name] of code.matchAll(/\bexport\s+default\s+(?!async\b|function\b|class\b|new\b|abstract\b)([\w$]+)\s*;?\s*$/gm)) if (!out.has(name)) out.set(name, "default");
  for (const [, list, from] of code.matchAll(/\bexport\s*\{([^}]*)\}(\s*from)?/g)) {
    if (!from) for (const part of list.split(",")) {
      const [, name, as] = /^\s*(?!type\b)([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(part) ?? [];
      if (name && !out.has(name)) out.set(name, as ?? name);
    }
  }
  for (const [, list] of code.matchAll(/\bmodule\.exports\s*=\s*\{([^}]*)\}/g)) {
    for (const part of list.split(",")) {
      const [, as, name] = /^\s*([\w$]+)(?:\s*:\s*([\w$]+))?\s*$/.exec(part) ?? [];
      if (as) out.set(name ?? as, as);
    }
  }
  for (const [, as, name] of code.matchAll(/(?:\bmodule\.)?\bexports\.([\w$]+)\s*=\s*([\w$]+)\s*;?\s*$/gm)) out.set(name, as);
  for (const [, name] of code.matchAll(/\bmodule\.exports\s*=\s*([\w$]+)\s*;?\s*$/gm)) out.set(name, "default");
  return out;
}

const read = (file) => {
  try {
    const text = readFileSync(file, "utf8");
    return text.length < 1_000_000 ? text : null;
  } catch {
    return null;
  }
};

/** Functions that look like a search, the best one first. */
export function findSearches(root, files) {
  const sources = new Map();
  const types = new Map();
  for (const file of files) {
    if (!CODE.test(file) || /\.d\.[mc]?ts$|\.min\./.test(file)) continue;
    const raw = read(file);
    if (raw === null) continue;
    const place = posix(root, file), code = blank(raw);
    const client = /^\s*(?:\/\/.*\n|\/\*[\s\S]*?\*\/|\s)*["']use client["']/.test(raw);
    const aside = folders(place).some((part) => NOT_THE_APP.has(part)) || /\.(test|spec|stories|config|bench)\.\w+$/.test(place);
    sources.set(file, { raw, code, place, client, aside });
  }
  const app = [...sources].filter(([, item]) => !item.aside);
  const called = new Map(), builtAt = new Map(), calledAt = new Map();
  for (const [file, { code, place, client }] of app) {
    typesOf(code, types);
    if (client) continue;
    for (const found of code.matchAll(/(\bnew\s+|\bfunction\s+)?([\w$]+)\s*(?:<[\w\s,]*>)?\(/g)) {
      if (found[1]?.startsWith("function")) continue;
      if (!called.has(found[2])) called.set(found[2], new Set());
      called.get(found[2]).add(file);
      if (!found[1] && VERBS.some(([verb]) => found[2].toLowerCase().includes(verb)) && code[found.index - 1] !== ".") {
        calledAt.set(found[2], [...(calledAt.get(found[2]) ?? []), `${place}:${code.slice(0, found.index).split("\n").length}`]);
      }
      if (found[1]) {
        const line = code.slice(0, found.index).split("\n").length;
        builtAt.set(found[2], [...(builtAt.get(found[2]) ?? []), `${place}:${line}`]);
      }
    }
  }
  const ready = new Map(), makers = new Map(); // An instance, or a function without arguments that gives one, that a file exports.
  for (const [file, { code }] of app) {
    const out = exportsOf(code);
    for (const [, name, type] of code.matchAll(/\b(?:const|let|var)\s+([\w$]+)(?:\s*:\s*\w+)?\s*=\s*new\s+([\w$]+)\s*[(;\n]/g)) if (out.has(name) && !ready.has(type)) ready.set(type, { file, name: out.get(name) });
    for (const [, name] of code.matchAll(/\bexport\s+default\s+new\s+([\w$]+)\s*\(/g)) if (!ready.has(name)) ready.set(name, { file, name: "default" });
    for (const found of code.matchAll(/\bfunction\s+([\w$]+)\s*\(\s*\)|\bconst\s+([\w$]+)\s*=\s*(?:async\s*)?\(\s*\)(?=[^;{]*=>)/g)) {
      const name = found[1] ?? found[2];
      if (!out.has(name)) continue;
      const after = rest(code, found.index + found[0].length - 1, Boolean(found[2]));
      if (!after?.body) continue;
      const gives = /^(?:Promise<\s*)?([A-Z]\w+)>?$/.exec(after.type)?.[1] ?? /\breturn\s+new\s+([A-Z]\w+)/.exec(after.body)?.[1];
      if (gives && !makers.has(gives)) makers.set(gives, { file, name: out.get(name) });
    }
  }

  const given = new Map();
  for (const [type, { file, name }] of [...makers, ...ready]) {
    // Importing the file that starts the app would start it.
    if (name === "default" || CHANGES.test(snake(name)) || /\.listen\(|\.connect\(|^\s*(?:void\s+|await\s+)?(?:main|run|start|bootstrap)\(/m.test(sources.get(file).code)) continue;
    given.set(type, { file, name, code: ready.has(type) && ready.get(type).file === file ? name : `await ${name}()` });
  }

  const found = [];
  const propose = (file, item, extra) => {
    const { place, code, client } = sources.get(file);
    const name = snake(item.name).replace(/^_+/, "");
    const points = Math.max(ASKS_AN_INDEX.test(name) ? 3 : 0, ...VERBS.filter(([verb]) => name.includes(verb)).map(([, value]) => value));
    const { ask, needs, helps, limit, args } = item.signature;
    if (!points && !item.tool || !ask || OTHER_JOBS.test(name) || CHANGES.test(name) || client || PLAIN.test(item.type)) return;
    if (/^use[A-Z]/.test(item.name) || /<\/?[A-Za-z][^>]*>\s*\)?\s*;?\s*\}?$/.test(item.body) && /\.[jt]sx$/.test(place)) return;
    const said = sources.get(file).raw.slice(item.from ?? 0, item.to ?? 0);
    if (/\bfetch\(\s*[`"']\/api\//.test(said)) return; // The browser side of the app: the search is behind it.
    const build = extra.build ?? [];
    let score = (points || 3) + (needs.length ? -2 * needs.length : 3) + (build.length ? -2 * build.length : 2);
    score -= 2 * item.name.startsWith("_");
    score += place.split("/").some((part) => /rag|search|retriev|knowledge|vector/i.test(part));
    score += 2 * [...(called.get(item.name) ?? [])].some((other) => other !== file) + 2 * Boolean(extra.ready || extra.maker);
    score -= 2 * Boolean(extra.owner && !extra.fixed && !extra.ready && !extra.maker);
    score -= 2 * /bm25|tf_?idf|sparse|dense|cache|keyword|parquet|fuzzy|fts/.test(snake(`${extra.owner ?? item.name}`));
    score -= 3 * ["text", "prompt", "input", "message"].includes(plain(ask));
    score -= 6 * ELSEWHERE.test(`${path.basename(file)} ${extra.owner ?? ""} ${item.name}`);
    score -= 4 * /(^|\/)(components|hooks|pages|ui|client|frontend|store|stores)\//.test(place);
    score += /embedding|vector|similarity|cosine|<=>|rpc\(/i.test(said) ? 3 : 0;
    score -= 2 * !/\bawait\b|\basync\b|Promise/.test(`${item.type} ${code.slice(Math.max(0, item.at - 8), item.from ?? item.at)} ${item.body}`);
    score += /hybrid/i.test(`${place} ${extra.owner ?? ""} ${item.name}`);
    found.push({
      score, file, name: item.name, out: extra.out, owner: extra.owner ?? null, fixed: extra.fixed ?? false, ready: extra.ready ?? null,
      maker: extra.maker ?? null, build, buildArgs: extra.buildArgs ?? "", seen: (extra.owner ? builtAt.get(extra.owner) : calledAt.get(item.name))?.slice(0, 3) ?? [],
      fills: extra.fills ?? [], needs, helps, limit, args, method: extra.method ?? "",
      where: `${place}:${code.slice(0, item.at).split("\n").length}`,
    });
  };

  for (const [file, { code, client, place }] of app) {
    if (client) continue;
    const out = exportsOf(code);
    const classes = [...code.matchAll(/\bclass\s+([\w$]+)(?:\s*<[^{]*?>)?(?:\s+(?:extends|implements)\s+[^{]+)?\s*\{/g)]
      .map((item) => ({ name: item[1], open: item.index + item[0].length - 1, abstract: /abstract\s+$/.test(code.slice(0, item.index)) }))
      .map((item) => ({ ...item, end: closes(code, item.open) })).filter((item) => item.end > 0);
    const inClass = (at) => classes.some((item) => at > item.open && at < item.end);
    // Functions that the file exports.
    for (const item of code.matchAll(/\bfunction\s+([\w$]+)\s*(?:<[^(]*>)?\s*\(|\b(?:const|let|var)\s+([\w$]+)(?:\s*:[^=;]+)?\s*=\s*(?:async\s+)?(?:function\s*[\w$]*\s*)?(?:<[^(]*>)?\s*\(/g)) {
      const name = item[1] ?? item[2];
      if (!out.has(name) || inClass(item.index)) continue;
      const open = item.index + item[0].length - 1, end = closes(code, open);
      const after = end > 0 && rest(code, end, Boolean(item[2]) && !/function/.test(item[0]));
      if (!after || !after.body) continue;
      propose(file, { name, at: item.index, signature: signature(code.slice(open + 1, end), types, given), ...after }, { out: out.get(name) });
    }
    // Methods of a class that the file exports, or of an instance that it exports.
    for (const { name: owner, open, end, abstract } of classes) {
      const instance = ready.get(owner), maker = makers.get(owner);
      if (abstract || !out.has(owner) && !instance && !maker) continue;
      const members = [];
      const body = code.slice(open + 1, end);
      for (const item of body.matchAll(/(?:^|[;}\n])\s*((?:(?:public|private|protected|static|override|async|readonly)\s+)*)([\w$]+)\s*(?:<[^(]*>)?\s*(?:=\s*(async\s*)?)?\(/g)) {
        const at = open + 1 + item.index + item[0].length - 1;
        let depth = 0;
        for (let i = open + 1; i < at; i++) depth += (code[i] === "{") - (code[i] === "}");
        if (depth || ["if", "for", "while", "switch", "catch", "return"].includes(item[2])) continue;
        const stop = closes(code, at), after = stop > 0 && rest(code, stop, /=\s*(?:async\s*)?\($/.test(item[0]));
        if (after && (after.body || item[2] === "constructor")) members.push({ name: item[2], words: item[1], at, params: code.slice(at + 1, stop), ...after });
      }
      const start = members.find((item) => item.name === "constructor");
      const made = start ? signature(start.params, types) : { ask: null, needs: [], args: "" };
      const build = instance || maker ? [] : [...(made.ask ? [made.ask] : []), ...made.needs];
      for (const item of members) {
        if (/private|protected/.test(item.words) || item.name === "constructor") continue;
        const fixed = /static/.test(item.words);
        if (!fixed && !out.has(owner) && !instance && !maker) continue;
        propose(file, { ...item, signature: signature(item.params, types, given) }, {
          owner, fixed, ready: fixed ? null : instance, maker: fixed || instance ? null : maker, out: out.get(owner), build: fixed ? [] : build,
          buildArgs: made.args.replace(/\bquestion\b/g, "TODO"),
          fills: members.filter((other) => /^(add|index|fit|build|load|ingest|upsert|insert|init|from)/.test(other.name)).map((other) => other.name).slice(0, 4),
        });
      }
    }
    // Tools of the AI SDK and of Mastra: an object whose execute takes the question.
    for (const item of code.matchAll(/\bconst\s+([\w$]+)(?:\s*:[^=;]+)?\s*=\s*(?:\w*[tT]ool)\s*(?:<[^(]*>)?\(\s*\{/g)) {
      if (!out.has(item[1])) continue;
      const open = item.index + item[0].length - 1, end = closes(code, open);
      const run = end > 0 && /\bexecute\s*(?::\s*(?:async\s*)?(?:function\s*)?)?\(/.exec(code.slice(open, end));
      if (!run) continue;
      const at = open + run.index + run[0].length - 1, stop = closes(code, at);
      const made = signature(parts(code.slice(at + 1, stop))[0] ?? "", types);
      propose(file, { name: item[1], tool: true, at: item.index, signature: { ...made, args: `${made.args}, {}` }, type: "", body: "", from: open, to: end }, { out: out.get(item[1]), method: "execute" });
    }
    // A LangChain or LlamaIndex retriever, or a vector store, that the file exports or that an exported function gives.
    if (!NOT_THE_APP.has(folders(place).at(-1))) {
      for (const [name, as] of out) {
        const safe = name.replace(/\$/g, "\\$");
        const item = new RegExp(`\\b(?:(const|let|var)\\s+${safe}(?:\\s*:[^=;]+)?\\s*=\\s*(async\\s*)?(\\(\\s*\\))?|function\\s+${safe}\\s*(\\(\\s*\\)))`).exec(code);
        if (!item) continue;
        const call = Boolean(item[3] ?? item[4]);
        const after = call ? rest(code, item.index + item[0].length - 1, Boolean(item[3])) : { body: code.slice(item.index + item[0].length, code.indexOf(";", item.index) + 1) };
        if (!after?.body) continue;
        const made = after.body.slice(call ? after.body.lastIndexOf("return") : 0), whole = after.body;
        const llama = /["'](?:llamaindex|@llamaindex)/.test(sources.get(file).raw);
        const method = /\.\s*asRetriever\s*\(|\bnew\s+\w+Retriever\s*\(/.test(made) || /\w*[rR]etriever\b/.test(made) && /asRetriever|new\s+\w+Retriever/.test(whole) ? (llama ? "retrieve" : "invoke")
          : STORES.test(whole) && (/store|index|vector|db/i.test(made) || STORES.test(made)) ? "similaritySearch" : null;
        if (!method) continue;
        found.push({
          score: 8 + 2 * (method !== "similaritySearch"), file, name, out: as, owner: null, fixed: false, ready: null, maker: null, build: [], buildArgs: "",
          seen: [], fills: [], needs: [], helps: [], limit: method === "similaritySearch" ? "k" : null, method, call,
          args: method === "retrieve" ? "{ query: question }" : method === "invoke" ? "question" : "question, Math.max(K, 10)",
          where: `${place}:${code.slice(0, item.index).split("\n").length}`,
        });
      }
    }
  }
  const seen = new Set();
  return found.sort((a, b) => b.score - a.score || (a.where < b.where ? -1 : 1)).filter((item) => !seen.has(item.where + item.name) && seen.add(item.where + item.name))
    .map((item) => ({ ...item, label: `${posix(root, item.file)}:${item.owner ? `${item.owner}.` : ""}${item.name}` }));
}

/** Lines where the app searches inside other code, to point at when there is no function to call. */
export function findCalls(root, files) {
  const places = [];
  for (const file of files) {
    const place = posix(root, file);
    if (!CODE.test(file) || folders(place).some((part) => NOT_THE_APP.has(part)) || /\.(test|spec|stories)\./.test(place)) continue;
    (read(file) ?? "").split("\n").forEach((line, i) => {
      if (/\.(similaritySearch\w*|asRetriever|asQueryEngine|queryPoints|searchPoints)\(|<=>|cosineDistance\(|\.rpc\(\s*["'`]\w*match|\.query\((\s*\{\s*(vector|queryEmbeddings|queryTexts|topK)|\w*(vec|vector|embedding)\w*\s*,)|\b\w*(index|search|vector|qdrant|orama|typesense|meili|algolia)\w*\.search\(/i.test(line)) places.push(`${place}:${i + 1}   ${line.trim().slice(0, 100)}`);
    });
  }
  return places;
}
