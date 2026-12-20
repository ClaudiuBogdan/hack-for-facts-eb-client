const REPLACEMENTS: Array<[RegExp, string]> = [
  [/ /g, "%20"],
  [/\+/g, "%20"],
  [/%21/gi, "!"],
  [/%28/gi, "("],
  [/%29/gi, ")"],
  [/%7e/gi, "~"],
];

export const normalizeSearchEncoding = (search: string): string => {
  if (!search) return search;

  return REPLACEMENTS.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    search,
  );
};

/**
 * A month search value back to its two digits. The router reads each value as
 * JSON, so `?month=10` (11, 12) arrives as a number while `?month=09` stays the
 * string "09"; schemas that expect "MM" use this as their preprocess.
 */
export const monthSearchValue = (value: unknown): unknown =>
  typeof value === 'number' && Number.isInteger(value) ? String(value).padStart(2, '0') : value

/**
 * A text search value (a CUI, a search term) back to its text: the router reads
 * `?main_creditor_cui=4267117` as the number 4267117. Whole numbers only, where
 * the text is exact; a code like "65.10" written unquoted has already lost its 0.
 */
export const textSearchValue = (value: unknown): unknown =>
  typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value

export const parseSearchParamJson = (value: unknown): unknown => {
  if (typeof value !== "string") return value;

  const trimmed = value.trim();
  if (!trimmed) return value;

  try {
    return JSON.parse(trimmed);
  } catch {
    // Fallback for encoded JSON values
  }

  try {
    const normalized = trimmed.replace(/\+/g, "%20");
    return JSON.parse(decodeURIComponent(normalized));
  } catch {
    return value;
  }
};

export const normalizeHrefSearch = (href: string): string => {
  if (!href) return href;

  const hashIndex = href.indexOf("#");
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const searchIndex = withoutHash.indexOf("?");

  if (searchIndex < 0) return href;

  const path = withoutHash.slice(0, searchIndex);
  const search = withoutHash.slice(searchIndex);
  const normalizedSearch = normalizeSearchEncoding(search);

  return `${path}${normalizedSearch}${hash}`;
};

/** For translated destinations only. Carry the homepage language without forwarding its search term or map state. */
export function linkLanguage(previous: Readonly<Record<string, unknown>>): { readonly lang?: 'en' } {
  return previous.lang === 'en' ? { lang: 'en' } : {}
}
