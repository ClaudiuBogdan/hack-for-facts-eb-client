import raw from '../errata.ro.md?raw'

export function parseRevisions(markdown: string) {
  const text = markdown.trim().replace(/\r\n/g, '\n')
  if (!text) return []

  return text.split(/\n\n(?=## )/).map((entry) => {
    const match = /^## (.+)\n\n(.+)\n\n(.+)\n\n> (\d+) \| (.+)$/u.exec(entry)
    if (!match) throw new Error(`Invalid correction: ${entry.slice(0, 60)}`)
    const [, title, date, text, chapter, note] = match
    return { title, date, text, n: Number(chapter), note }
  })
}

export const revisions = parseRevisions(raw)
