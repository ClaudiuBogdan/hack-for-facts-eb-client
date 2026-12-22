import type { ParliamentSpeechExcerpt } from '@/schemas/parliament'

/** A piece of an excerpt, in order; `marked` is a searched word. */
export type ExcerptPart = { readonly text: string; readonly marked: boolean }

/** Words that say nothing about the subject. The search counts them, but marking each „și" hides the words that matter. */
const FUNCTION_WORDS: ReadonlySet<string> = new Set(
  (
    'a ai al ale am ar are as asupra au ca care ce cei cel cele cu cum da dar de deci despre din dintre dupa ea ei el ele este eu fi fie fost iar ii il ' +
    'in insa intr intre isi la le lor lui mai ne ni noi nu o ori pana pe pentru prin sa sale sau se si spre sub sunt tot un una unde unei unor unui va vor'
  ).split(' '),
)

/** Lower case, no marks: „Şi" (cedilla) and „și" (comma) are one word. */
function plain(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/**
 * The excerpt cut at the server's matches (JavaScript string offsets, the end not included). Function words stay
 * unmarked, unless nothing else matched. An offset out of order or out of the text is dropped: every character is
 * printed once, whatever the offsets say.
 */
export function excerptParts({ text, matches }: ParliamentSpeechExcerpt): readonly ExcerptPart[] {
  const spans: { start: number; end: number }[] = []
  let from = 0
  for (const { start, end } of [...matches].sort((a, b) => a.start - b.start)) {
    if (start < from || end <= start || end > text.length) continue
    spans.push({ start, end })
    from = end
  }
  const telling = spans.filter(({ start, end }) => !FUNCTION_WORDS.has(plain(text.slice(start, end))))
  const parts: ExcerptPart[] = []
  let at = 0
  for (const { start, end } of telling.length > 0 ? telling : spans) {
    if (start > at) parts.push({ text: text.slice(at, start), marked: false })
    parts.push({ text: text.slice(start, end), marked: true })
    at = end
  }
  if (at < text.length) parts.push({ text: text.slice(at), marked: false })
  return parts
}
