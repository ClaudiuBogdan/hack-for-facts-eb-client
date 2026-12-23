/** The API's citation for a `doc` act, which names nothing („Doc nr. 41627"; LEG-PDYY). */
const BARE_DOC = /^Doc nr\.\s/u

/** A word of capitals only (two letters or more), with the comma after it, which the Portal uses at the head of an act's name. */
const CAPITALS = /^[\p{Lu}][\p{Lu}\p{M}'’-]+,?$/u

/**
 * The Portal's name in sentence case: the head of the name in capitals (its kind, „AMENDAMENTE", „COD DE ETICĂ")
 * lowered, the rest as written, so the acronyms and names after it keep their capitals („…al CNAS").
 */
export function portalNameCase(name: string): string {
  const words = name.trim().split(/(\s+)/u)
  let head = true
  const out = words.map((word) => {
    if (!head || /^\s+$/u.test(word)) return word
    if (CAPITALS.test(word)) return word.toLocaleLowerCase('ro')
    head = false
    return word
  })
  const joined = out.join('')
  return joined.charAt(0).toLocaleUpperCase('ro') + joined.slice(1)
}

/** How an act is named: its citation, or the Portal's name where the citation is a bare „Doc nr.". */
export function actName(citation: string, portalName: string | null): string {
  return BARE_DOC.test(citation) && portalName ? portalNameCase(portalName) : citation
}
