/**
 * One firm per winner across a contract's award rows. SEAP publishes a row per
 * consortium member, and some awards twice, from two sources — one of them
 * often without the firm's CUI. A row without a CUI is the firm of that name;
 * two firms of one name with different CUIs stay two firms.
 *
 * A shortened name (`isShortenedName`) names no one for certain: a row with one and no CUI joins no other row, in
 * either direction, and stands by its position. The same party published twice may then stand twice.
 */

interface Firm {
  readonly cui: string | null
  readonly name: string
}

const LEGAL_FORMS = /\b(s\.?\s?r\.?\s?l|s\.?\s?a|a\.?\s?g|s\.?\s?c|gmbh|ltd|spa)\b\.?/giu

/** A name given with `*` for some of its letters: two different names can read the same. */
export const isShortenedName = (name: string | null): boolean => name?.includes('*') ?? false

/** A firm's name without its legal form, letters and digits only: to match a row that carries no CUI to one that does. */
export const nameKey = (name: string) =>
  name
    .toLocaleLowerCase('ro-RO')
    .replace(LEGAL_FORMS, '')
    .replace(/[^\p{L}\p{N}]/gu, '')

/** A firm's key in a list: its CUI when a row has it (two firms of one name are two firms); else its name, or its position for a shortened one. */
export const firmKey = (firm: Firm, position: number) => (firm.cui ? `cui:${firm.cui}` : isShortenedName(firm.name) ? `row:${position}` : `name:${nameKey(firm.name)}`)

/** Whether two names are one firm's: never told by a shortened one. */
const sameName = (a: string, b: string): boolean => !isShortenedName(a) && !isShortenedName(b) && nameKey(a) === nameKey(b)

/** A firm's key among the firms a page lists: as `firmKey`, but by its name as written, so two spellings stand as two. */
export const listedFirmKey = (firm: Firm, position: number) => (firm.cui || isShortenedName(firm.name) ? firmKey(firm, position) : `name:${firm.name}`)

/** Each firm of a list once; a shortened name alone is a firm of its own. */
export const distinctFirms = <T extends Firm>(firms: readonly T[]): readonly T[] => [...new Map(firms.map((firm, position) => [listedFirmKey(firm, position), firm])).values()]

/**
 * Adds a firm to a list keyed by `firmKey`: a row without a CUI joins the
 * firm of that name; a row with one takes the place of the name-only entry.
 * Returns the key the firm is under.
 */
export function addFirm<T extends Firm>(firms: Map<string, T>, firm: T): string {
  const byName = [...firms.entries()].find(([, known]) => sameName(known.name, firm.name) && (!known.cui || !firm.cui || known.cui === firm.cui))
  // Entries are only added, or replaced one for one: the size is a position no earlier row holds.
  const key = firmKey(firm, firms.size)
  if (!firm.cui) {
    if (byName) return byName[0]
    firms.set(key, firm)
    return key
  }
  if (firms.has(key)) return key
  if (byName && !byName[1].cui) firms.delete(byName[0])
  firms.set(key, { ...(byName?.[1] ?? {}), ...firm })
  return key
}
