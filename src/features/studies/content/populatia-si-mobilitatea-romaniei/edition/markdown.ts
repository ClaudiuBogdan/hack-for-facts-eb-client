// Small, non-executable Markdown subset shared by the reader and the print handoff.
// The existing BlockText renderer owns typography, lists, tables and citation popovers.
export type Passage = {
  text: string
  refs: string[][]
  method?: string
  before?: 'explore' | 'pop' | 'metro'
}

export function readSection(raw: string, id: string, values?: ReadonlyMap<string, string>) {
  const [heading, ...paragraphs] = raw.trim().replace(/\r\n/g, '\n').split(/\n[ \t]*\n+/)
  if (!heading.startsWith('# ') || heading.includes('\n') || !heading.slice(2).trim()) throw new Error(`${id}: expected # Title`)
  const items: Passage[] = []
  let before: Passage['before']
  for (const paragraph of paragraphs) {
    const marker = paragraph === '<Explore />' ? 'explore' : paragraph === '<Comparison id="pop" />' ? 'pop' : paragraph === '<Comparison id="metro" />' ? 'metro' : undefined
    if (marker) {
      if (!values || before) throw new Error(`${id}: misplaced illustration`)
      before = marker
      continue
    }
    const [body, ...sources] = paragraph.split('\n> ')
    const item: Passage = { text: '', refs: [] }
    if (before) item.before = before
    before = undefined
    for (const source of sources) {
      if (source.startsWith('Metodă: ') && !item.method) {
        item.method = source.slice(8).trim()
        if (!item.method) throw new Error(`${id}: missing method`)
        continue
      }
      const link = /^\[([^\]]+)\]\((.+)\)$/u.exec(source)
      if (!link || /^(?!(?:https?):)[a-z][\w+.-]*:|^\/\//i.test(link[2].trim())) throw new Error(`${id}: invalid citation ${source}`)
      item.refs.push([link[1], link[2]])
    }
    if (body === '<References />') {
      if (!item.refs.length) throw new Error(`${id}: empty reference list`)
    } else {
      item.text = body.replace(/\n<br \/>\n/g, '\n\n').replace(/<Claim id="([^"]+)" display="([^"]+)" \/>/g, (_: string, key: string, preview: string) => {
        const value = values?.get(key)
        if (!value || value !== preview) throw new Error(`${id}: check claim ${key} against the register`)
        return value
      })
      if (/^>|<\/?[A-Za-z]/mu.test(item.text)) throw new Error(`${id}: unsupported markup in ${body.slice(0, 60)}`)
    }
    items.push(item)
  }
  if (!items.length || before) throw new Error(`${id}: expected a paragraph`)
  return { id, title: heading.slice(2), items }
}
