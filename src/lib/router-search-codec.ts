import { parseSearchWith, stringifySearchWith } from "@tanstack/react-router";
import { normalizeSearchEncoding } from "@/lib/router-search";
import { packSearch, unpackSearch } from "@/lib/compressed-search";

/**
 * The app's search-param codec (the router's `parseSearch`/`stringifySearch`).
 * Each value is read as JSON first, as TanStack's default does, then — for
 * double-encoded JSON values used across routes — after URI-decoding with `+`
 * as a space; anything else stays the decoded string. Writing normalises the
 * encoding (`%20` for spaces) so `+` and `%20` cannot loop an SSR redirect.
 * See https://tanstack.com/router/v1/docs/framework/react/guide/custom-search-param-serialization
 */
const searchParser = (value: string) => {
  try {
    return JSON.parse(value);
  } catch {
    // Continue to URI-decoding fallback.
  }

  try {
    const normalized = value.replace(/\+/g, "%20");
    return JSON.parse(decodeURIComponent(normalized));
  } catch {
    throw new Error("Not JSON");
  }
};

const baseParseSearch = parseSearchWith(searchParser);

/**
 * The one key whose value is free text: a group's name, on the group page (`/entities/group/<CUIs>`) and on the page
 * that creates a group (`/entities/group`). The parser reads every value as JSON, so the name `2e3`
 * became the number 2000 before the route saw it. Any other route that wants this makes it a rule of the routes, not
 * a second entry here.
 */
const FREE_TEXT_KEY = "name";

/**
 * A name that reads as a number, true, false or null becomes the text as written; a JSON string keeps its reading
 * (`"2024"`, the form the app writes). A list or an object stays as parsed: the redirect check
 * (src/features/privacy/lib/safe-redirect.ts) relies on reading them to find a personal code hidden inside.
 */
const withFreeText = (searchStr: string, search: Record<string, unknown>): Record<string, unknown> => {
  const value = search[FREE_TEXT_KEY];
  if (value !== null && typeof value !== "number" && typeof value !== "boolean") return search;
  const written = new URLSearchParams(searchStr).getAll(FREE_TEXT_KEY);
  return written.length === 1 ? { ...search, [FREE_TEXT_KEY]: written[0] } : search;
};

/** Values listed in src/lib/compressed-search.ts travel compressed in the address and are read back here. */
export const parseAppSearch = (searchStr: string): Record<string, unknown> =>
  unpackSearch(withFreeText(searchStr, baseParseSearch(searchStr)));

/**
 * `parseAppSearch` for the router itself. It compares addresses by asking each object for its `constructor.prototype`,
 * so a key of that name holding null (`?constructor=null`, at any depth) made every page a 500: such a key is left out.
 * Only here: the redirect check (src/features/privacy/lib/safe-redirect.ts) reads the address whole.
 */
export const parseRouterSearch = (searchStr: string): Record<string, unknown> => {
  const search = parseAppSearch(searchStr);
  const pending: unknown[] = [search];
  while (pending.length > 0) {
    const value = pending.pop();
    if (typeof value !== "object" || value === null) continue;
    Reflect.deleteProperty(value, "constructor");
    for (const held of Object.values(value)) pending.push(held);
  }
  return search;
};

const baseStringifySearch = stringifySearchWith(JSON.stringify, searchParser);

export const stringifyAppSearch = (search: Record<string, unknown>): string =>
  normalizeSearchEncoding(baseStringifySearch(packSearch(search)));
