/**
 * Lingui macros that answer from the live English catalogue, for the Parliament pages' English render tests.
 *
 * The suite-wide macro mocks return the Romanian source. A test that loads these instead (inside `vi.hoisted`, then
 * `vi.mock('@lingui/core/macro', …)` and `vi.mock('@lingui/react/macro', …)`) reads the page in English:
 * - `t` / `msg` match each call to its live `msgid` (placeholders as slots, `context` honoured) and answer with the
 *   `msgstr`;
 * - `plural` matches its Romanian forms to the live ICU entry and picks the English form for the count;
 * - `<Trans>` flattens its children the way the extractor writes them (text, `<n>…</n>` for each element, values in
 *   their slots), finds that `msgid` and rebuilds the English `msgstr` with the same elements.
 * A string left outside Lingui never reaches the catalogue, so it would still render Romanian, and a wrapped string
 * whose English entry is missing or still holds the Romanian source would too.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as React from 'react'
import type { ReactNode } from 'react'

/**
 * Short Romanian words any Parliament page could leave behind, in any case: none of them is an English word. A page's
 * own guard adds its terms to these.
 */
const COMMON_ROMANIAN_WORDS = [
  'de', 'la', 'din', 'pentru', 'sau', 'si', 'al', 'ale', 'nu', 'se', 'pe', 'cu', 'mai', 'etape', 'zile', 'voturi', 'proiecte', 'membri', 'rezultate',
  'ianuarie', 'februarie', 'martie', 'aprilie', 'iunie', 'iulie', 'septembrie', 'octombrie', 'noiembrie', 'decembrie',
] as const

/**
 * The Romanian an English page must not show: any Romanian letter or opening quote, or one of `words` (regular
 * expression parts) or the common words, as a whole word in any case.
 */
export function romanianGuard(words: readonly string[]): RegExp {
  return new RegExp(`[ăâîșțşţ„]|\\b(${[...words, ...COMMON_ROMANIAN_WORDS].join('|')})\\b`, 'iu')
}

type Descriptor = { readonly message?: string; readonly context?: string }

type Options = {
  /**
   * The origin lines (`#: …`) of the files under test. A template call cannot see its placeholders' names, so
   * `din ${from}` fits `din {from}` and `din {year}` alike: the entry those files are recorded against wins.
   */
  readonly own: RegExp
}

export function englishLingui({ own }: Options) {
  const unquote = (lines: string) =>
    [...lines.matchAll(/^"(.*)"$/gm)].map(([, part]) => part.replace(/\\"/g, '"').replace(/\\n/g, '\n').replace(/\\\\/g, '\\')).join('')
  const entries = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    .split('\n\n')
    // A live entry; obsolete `#~` entries are history, not the catalogue.
    .filter((block) => /^msgid /m.test(block))
    .map((block) => ({
      context: /^msgctxt /m.test(block) ? unquote(/^msgctxt ((?:".*"\n?)+)/m.exec(block)?.[1] ?? '') : undefined,
      id: unquote(/^msgid ((?:".*"\n?)+)/m.exec(block)?.[1] ?? ''),
      str: unquote(/^msgstr ((?:".*"\n?)+)/m.exec(block)?.[1] ?? ''),
      own: own.test(block) ? 1 : 0,
    }))
    .filter((entry) => entry.str)
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const SLOT = /\{([^},]+)\}/g

  /** An element with no children of its own is one tag in the catalogue (`<0/>`), and a pair here. */
  const paired = (text: string) => text.replace(/<(\d+)\/>/g, '<$1></$1>')

  /** The entry whose msgid `text` fills (placeholders as slots), the most specific first, with each slot's value. */
  const lookup = (text: string, context: string | undefined) => {
    let best: { readonly str: string; readonly values: Record<string, string>; readonly literal: number } | undefined
    for (const entry of entries) {
      if (entry.context !== context) continue
      const id = paired(entry.id)
      const names = [...id.matchAll(SLOT)].map(([, name]) => name)
      const shape = new RegExp(`^${id.split(SLOT).map((part, index) => (index % 2 === 1 ? '([\\s\\S]*?)' : escape(part))).join('')}$`, 'u')
      const match = shape.exec(text)
      if (!match) continue
      const literal = id.replace(SLOT, '').length * 2 + entry.own
      if (best && best.literal >= literal) continue
      best = { str: paired(entry.str), values: Object.fromEntries(names.map((name, index) => [name, match[index + 1] ?? ''])), literal }
    }
    return best
  }
  const fill = (str: string, values: Record<string, string>) => str.replace(SLOT, (slot: string, name: string) => values[name] ?? slot)

  const t = (strings: TemplateStringsArray | Descriptor, ...values: unknown[]): string => {
    if (!Array.isArray(strings)) {
      const descriptor = strings as Descriptor
      const found = lookup(descriptor.message ?? '', descriptor.context)
      return found ? fill(found.str, found.values) : (descriptor.message ?? '')
    }
    const parts = strings as readonly string[]
    // The call's own text, with each value standing in its slot.
    const text = parts.reduce((acc, part, index) => acc + part + (index < values.length ? String(values[index]) : ''), '')
    let best: { readonly str: string; readonly literal: number; readonly names: readonly string[] } | undefined
    for (const entry of entries) {
      if (entry.context !== undefined) continue
      const shape = new RegExp(`^${parts.map(escape).join('\\{([^}]+)\\}')}$`, 'u')
      const match = shape.exec(entry.id)
      if (!match) continue
      const literal = entry.own
      if (best && best.literal >= literal) continue
      best = { str: entry.str, literal, names: match.slice(1) }
    }
    if (!best) return text
    const names = best.names
    return best.str.replace(SLOT, (slot: string, name: string) => {
      const index = names.indexOf(name)
      return index === -1 ? slot : String(values[index])
    })
  }

  const plural = (value: number, forms: Readonly<Record<string, string>>): string => {
    const body = ['zero', 'one', 'two', 'few', 'many', 'other']
      .filter((form) => forms[form] !== undefined)
      .map((form) => `${form} {${forms[form]}}`)
      .join(' ')
    const entry = entries.find((candidate) => candidate.context === undefined && new RegExp(`^\\{[^,]+, plural, ${escape(body)}\\}$`, 'u').test(candidate.id))
    const english = Object.fromEntries([...(entry?.str ?? '').matchAll(/(\w+) \{([^{}]*)\}/g)].map(([, form, text]) => [form, text]))
    const form = entry ? (english[new Intl.PluralRules('en').select(value)] ?? english.other ?? '') : (forms[new Intl.PluralRules('ro').select(value)] ?? forms.other ?? '')
    return form.split('#').join(String(value))
  }

  /** `<Trans>` children as the extractor writes them: elements numbered in the order they open. */
  const flatten = (node: ReactNode, elements: React.ReactElement[]): string => {
    if (node === null || node === undefined || typeof node === 'boolean') return ''
    if (typeof node === 'string' || typeof node === 'number') return String(node)
    if (Array.isArray(node)) return node.map((child: ReactNode) => flatten(child, elements)).join('')
    if (React.isValidElement(node)) {
      const index = elements.length
      elements.push(node)
      return `<${index}>${flatten((node.props as { readonly children?: ReactNode }).children, elements)}</${index}>`
    }
    return ''
  }
  const rebuild = (text: string, elements: readonly React.ReactElement[]): ReactNode[] => {
    const out: ReactNode[] = []
    const tag = /<(\d+)>([\s\S]*?)<\/\1>/g
    let last = 0
    for (const match of text.matchAll(tag)) {
      if (match.index > last) out.push(text.slice(last, match.index))
      const element = elements[Number(match[1])]
      if (element) out.push(React.cloneElement(element, { key: `${match[1]}-${match.index}` }, ...rebuild(match[2] ?? '', elements)))
      last = match.index + match[0].length
    }
    if (last < text.length) out.push(text.slice(last))
    return out
  }
  const Trans = ({ children }: { readonly children?: ReactNode }) => {
    const elements: React.ReactElement[] = []
    const found = lookup(flatten(children, elements), undefined)
    return React.createElement(React.Fragment, null, ...(found ? rebuild(fill(found.str, found.values), elements) : [children]))
  }

  return { t, plural, Trans }
}
