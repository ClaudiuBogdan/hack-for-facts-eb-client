import { readdirSync } from "node:fs";
import { join } from "node:path";

const uuid = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const runtimePatterns = [
  new RegExp(`sentry-dbid-(${uuid})`, "gi"),
  new RegExp(`_sentryDebugIds\\s*\\[[^\\]\\n]+\\]\\s*=\\s*["'](${uuid})["']`, "gi"),
];
const commentPattern = new RegExp(`^//[#@]\\s*debugId=(${uuid})\\s*$`, "gim");

export function walkFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    return entry.isDirectory() ? walkFiles(file) : entry.isFile() ? [file] : [];
  });
}

export const isJavaScript = (file) => /\.(?:[cm]?js)$/.test(file);
export const isJavaScriptMap = (file) => isJavaScript(file.slice(0, -4)) && file.endsWith(".map");

export function runtimeDebugId(js, file) {
  const ids = new Set(runtimePatterns.flatMap((pattern) =>
    [...js.matchAll(pattern)].map((match) => match[1].toLowerCase())));
  if (ids.size !== 1) {
    throw new Error(`Expected one runtime Sentry Debug ID in ${file}; found ${ids.size}`);
  }
  const [id] = ids;
  for (const [, commentId] of js.matchAll(commentPattern)) {
    if (commentId.toLowerCase() !== id) {
      throw new Error(`Runtime/comment Debug ID mismatch in ${file}`);
    }
  }
  return id;
}
