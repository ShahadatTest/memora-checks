// SPDX-License-Identifier: Apache-2.0
// Runs in its own process, inside your app: loads retrieval-check/search.mjs and asks it questions one at a time.
import net from "node:net";
import { pathToFileURL } from "node:url";
import { readIds, readSources, shape } from "./read.js";

// Note the services on this machine that the search talks to. GitHub will not have them.
const reached = new Set();
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const [options] = Array.isArray(args[0]) ? args[0] : args;
  const to = typeof options === "object" && options ? options : { port: options, host: typeof args[1] === "string" ? args[1] : undefined };
  if (to.port && /^(localhost|127\.|::1$|0\.0\.0\.0)/.test(to.host ?? "localhost")) reached.add(`port ${to.port} on this machine`);
  return connect.apply(this, args);
};

// Note which settings your code and its packages read, by name, so that the workflow can ask for them.
const used = new Set();
let listed; // Copying all of them, as { ...process.env } does, says nothing about which ones matter.
process.env = new Proxy(process.env, {
  getOwnPropertyDescriptor: (env, name) => Reflect.getOwnPropertyDescriptor(env, listed = name),
  get(env, name) {
    if (typeof name === "string" && name !== listed) used.add(name);
    listed = undefined;
    return Reflect.get(env, name);
  },
});

const failure = (error) => {
  const said = error instanceof Error ? error : Error(String(error));
  const frame = (said.stack ?? "").split("\n").slice(1).find((line) => !/node_modules|node:|[/\\]cli[/\\]ask\.js/.test(line));
  const where = /([^/\\(]+:\d+):\d+\)?$/.exec(frame ?? "")?.[1];
  const inner = said.cause instanceof Error ? ` (${said.cause.message})` : "";
  return { name: said.name, code: said.code, message: String(said.message).split("\n")[0] + inner, where };
};

let app;
process.on("message", async (job) => {
  try {
    if (job.load) {
      app = await import(pathToFileURL(job.load).href);
      if (typeof app.search !== "function") throw Error("it does not export a function called search");
      return process.send({ k: app.K, used: [...used] });
    }
    let found = await app.search(job.question);
    if (job.probe) {
      const reading = readIds(found, 3, job.gold);
      return process.send({ reading, shape: shape(found), empty: !reading && (() => { try { return !readSources(found).length; } catch { return false; } })(), reached: [...reached], used: [...used] });
    }
    if (!Array.isArray(found) || found.some((value) => value !== null && typeof value === "object")) found = readSources(found);
    found = found.map((value) => (value === null || value === undefined ? "" : String(value)));
    process.send({ ids: found, reached: [...reached], used: [...used] });
  } catch (error) {
    process.send({ error: failure(error), reached: [...reached] });
  }
});
process.on("disconnect", () => process.exit(0));
process.send({ ready: true });
