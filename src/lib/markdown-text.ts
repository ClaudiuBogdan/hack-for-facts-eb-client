/**
 * Text and links from the data, made inert in an agent's markdown (`src/server/agent/`): the entity and company
 * renderers share them, so a name holding `|`, `]` or `<script>` reads the same everywhere.
 */

/**
 * A table cell of the page's own text (a label, an amount): no `|` that would split it, no line break. Text from the
 * data goes through `mdText` alone, which escapes `|` too: `cell(mdText(…))` escapes it twice, and GFM reads `\\|` as
 * a backslash then a column break.
 */
export function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

/** Text from the data (a name, a county): inert in markdown, whatever characters it holds. */
export function mdText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]<>|#]/g, '\\$&')
}

/** A link target from the data: http(s) only, with nothing that could end the link early. */
export function mdUrl(url: string): string | null {
  if (!/^https?:\/\//iu.test(url)) return null
  return url.replace(/[\s()<>[\]`]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)
}
