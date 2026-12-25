// SPDX-License-Identifier: Apache-2.0
// Loads the TypeScript of your app as ES modules, as Next.js does, when its package.json does not say which kind it is.
import { register } from "node:module";
import { isMainThread } from "node:worker_threads";

export async function resolve(specifier, context, next) {
  const found = await next(specifier, context);
  return found.format !== "module" && /\.tsx?(\?|$)/.test(found.url) && !found.url.includes("/node_modules/") ? { ...found, format: "module" } : found;
}

if (isMainThread) register(import.meta.url); // Node runs the function above in a thread of its own.
