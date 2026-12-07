/**
 * A Markdown description as one plain line, for the title card: no headings, lists, links, emphasis, code marks, raw
 * HTML or images (an image is its alt text, as in the viewer's Markdown). A paragraph's wrapped lines join with a space;
 * its parts (paragraphs, headings, list items, quotes) join with „ · ". `parts` says how many there were: more than one
 * means the line leaves something out even when it fits.
 */

const FENCE = /^\s*(```|~~~)/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/
const QUOTE = /^\s*>\s?(.*)$/

function inline(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/<(https?:\/\/[^>\s]+)>/g, '$1')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(?<![\w*])\*(?=\S)(.+?)(?<=\S)\*(?![\w*])/g, '$1')
    .replace(/(?<![\w_])_(?=\S)(.+?)(?<=\S)_(?![\w_])/g, '$1')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, '$1')
    .replace(/\|/g, ' ')
}

export function flattenMarkdownLine(markdown: string): { readonly text: string; readonly parts: number } {
  const parts: string[] = []
  let paragraph: string[] = []
  const flush = () => {
    const text = paragraph.join(' ').replace(/\s+/g, ' ').trim()
    if (text) parts.push(text)
    paragraph = []
  }
  const own = (text: string) => {
    flush()
    paragraph = [text]
    flush()
  }

  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (raw.trim() === '') {
      flush()
      continue
    }
    if (FENCE.test(raw) || RULE.test(raw) || TABLE_RULE.test(raw)) continue
    const heading = HEADING.exec(raw)
    if (heading) {
      own(inline(heading[1] ?? ''))
      continue
    }
    const item = LIST_ITEM.exec(raw)
    if (item) {
      own(inline(item[1] ?? ''))
      continue
    }
    const quote = QUOTE.exec(raw)
    paragraph.push(inline(quote ? (quote[1] ?? '') : raw))
  }
  flush()
  return { text: parts.join(' · '), parts: parts.length }
}
