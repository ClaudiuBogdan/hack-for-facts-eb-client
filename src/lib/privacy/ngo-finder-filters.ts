/**
 * The NGO registry's advanced filters, out of telemetry. Their keys stand in
 * the page's address (`/ngos/registry?county=CLUJ&activity=active`); an
 * address leaves for telemetry without them, whether it stands on its own or
 * is nested in another (the cookie settings' `redirect`), escaped whole, in
 * part or several times, or written in HTML (`&amp;`).
 */
export const FINDER_KEYS = ['cui', 'neighbours', 'locality', 'income', 'trend', 'activity'] as const

const KEYS: ReadonlySet<string> = new Set(FINDER_KEYS)

/** The page's address up to its `?`, each slash and the `?` plain or escaped any number of times, then its query. */
const ADDRESS = /((?:\/|%(?:25)*2F)ngos(?:\/|%(?:25)*2F)registry(?:\/|%(?:25)*2F)?)(\?|%((?:25)*)3F)([^\s"'<>#]*)/giu

/** A parameter's name as the router reads it. */
function nameOf(pair: string): string {
  let name = pair.split(/=|%(?:25)*3D/iu)[0] ?? ''
  for (let round = 0; round < 4 && name.includes('%'); round += 1) {
    try {
      name = decodeURIComponent(name)
    } catch {
      break
    }
  }
  return name.trim().toLowerCase()
}

/** A query without the advanced filters, each parameter that stays keeping the separator before it. */
function keptOf(query: string, separator: RegExp): string {
  // Split with the separators kept: pair, separator, pair, separator, pair…
  const parts = query.split(separator)
  let kept = ''
  for (let at = 0; at < parts.length; at += 2) {
    const pair = parts[at] ?? ''
    if (KEYS.has(nameOf(pair))) continue
    kept += (kept === '' ? '' : (parts[at - 1] ?? '')) + pair
  }
  return kept
}

export function withoutFinderFilters(value: string): string {
  if (!/ngos/iu.test(value)) return value
  return value.replace(ADDRESS, (_match, page: string, mark: string, depth: string | undefined, rest: string) => {
    // An escaped query ends where the address around it goes on: at a plain `&`.
    const end = mark === '?' ? -1 : rest.indexOf('&')
    const query = end === -1 ? rest : rest.slice(0, end)
    const kept = keptOf(query, mark === '?' ? /(&(?:amp;)?)/iu : new RegExp(`(%${depth ?? ''}26(?:amp%${depth ?? ''}3B)?)`, 'iu'))
    return page + (kept === '' ? '' : mark + kept) + (end === -1 ? '' : rest.slice(end))
  })
}
