/**
 * The NGO registry's advanced filters, out of telemetry. Their keys stand in
 * the page's address (`/ngos/registry?county=CLUJ&activity=active`); an
 * address leaves for telemetry without them, whether it stands on its own or
 * is nested in another (the cookie settings' `redirect`), escaped whole, in
 * part or several times, or written in HTML (`&amp;`).
 */
export const FINDER_KEYS = ['cui', 'neighbours', 'locality', 'income', 'trend', 'activity', 'relation', 'groups'] as const

const KEYS: ReadonlySet<string> = new Set(FINDER_KEYS)

/** The page's address up to its `?`, each slash and the `?` plain or escaped any number of times, then its query. */
const ADDRESS = /((?:\/|%(?:25)*2F)ngos(?:\/|%(?:25)*2F)registry(?:\/|%(?:25)*2F)?)(\?|%(?:25)*3F)([^\s"'<>#]*)/giu
/** Between two parameters: `&`, plain, HTML-escaped, URL-escaped any number of times, or both. */
const SEPARATOR = /(&(?:amp;)?|%(?:25)*26(?:amp%(?:25)*3B)?)/iu
const EQUALS = /=|%(?:25)*3D/iu

/** A parameter's name as the router reads it. */
function nameOf(pair: string): string {
  let name = pair.split(EQUALS)[0] ?? ''
  for (let round = 0; round < 4 && name.includes('%'); round += 1) {
    try {
      name = decodeURIComponent(name)
    } catch {
      break
    }
  }
  return name.trim().toLowerCase()
}

/**
 * A query without the advanced filters, each parameter that stays keeping
 * the separator before it. A part without a `=` is the rest of the value
 * before it (an escaped `&` inside it) and goes or stays with it.
 */
function keptOf(query: string): string {
  // Split with the separators kept: pair, separator, pair, separator, pair…
  const parts = query.split(SEPARATOR)
  let kept = ''
  let dropping = false
  for (let at = 0; at < parts.length; at += 2) {
    const pair = parts[at] ?? ''
    if (at === 0 || EQUALS.test(pair)) dropping = KEYS.has(nameOf(pair))
    if (!dropping) kept += (kept === '' ? '' : (parts[at - 1] ?? '')) + pair
  }
  return kept
}

export function withoutFinderFilters(value: string): string {
  if (!/ngos/iu.test(value)) return value
  return value.replace(ADDRESS, (_match, page: string, mark: string, rest: string) => {
    // An escaped query ends where the address around it goes on: at a plain `&`.
    const end = mark === '?' ? -1 : rest.indexOf('&')
    const kept = keptOf(end === -1 ? rest : rest.slice(0, end))
    return page + (kept === '' ? '' : mark + kept) + (end === -1 ? '' : rest.slice(end))
  })
}
