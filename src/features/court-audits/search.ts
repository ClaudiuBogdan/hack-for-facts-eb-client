import { z } from 'zod'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'
import { ROMANIA_COUNTIES } from '@/lib/territory-counties'

/** What a reader can ask for: a first audit of one type, or the check of an earlier audit's measures. The few audits of no type stand among all. */
export const REPORT_KINDS = ['financial', 'compliance', 'performance', 'follow-up'] as const
export type ReportKind = (typeof REPORT_KINDS)[number]
export const FIRST_YEAR = 2011
export const MAX_SEARCH_LENGTH = 100

export function auditCounties() {
  return ROMANIA_COUNTIES.map(({ nameRo }) => ({
    label: nameRo,
    value: nameRo.normalize('NFD').replace(/\p{M}/gu, '').replace(' ', '-'),
  }))
}

const JOINING = new Set(['a', 'al', 'ale', 'cu', 'de', 'din', 'in', 'la', 'lui', 'pentru', 'si'])

/** A name's words, folded as the API folds them: no marks, lower case, letters apart from digits, initials joined. */
export function wordsOf(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase()
    // "s.c.": a run of initials; its last dot stays before a word ("s.c.apa"). No lookbehind: Safari before 16.4 cannot read one.
    .replace(/(^|[^a-z0-9])((?:[a-z]\.)+)(?=([a-z]{2})?)/gu, (_, before: string, initials: string, word?: string) =>
      `${before}${initials.replace(/\./gu, '')}${word ? '.' : ''}`)
    .match(/[a-z]+|[0-9]+/gu) ?? []
}

/** The API's own rule: two letters or digits in different words that are more than joints. With less, the whole list stays. */
export function canSearch(text: string | undefined): text is string {
  const words = [...new Set(wordsOf(text ?? ''))]
  const telling = words.filter(word => !JOINING.has(word))
  return (telling.length > 0 ? telling : words).join('').length >= 2
}

/** Only text and numbers are read: a list or an object in the address is no filter. */
const plainText = () => z.union([z.string(), z.number()]).transform(value => String(value).replace(/\s+/gu, ' '))
const plainNumber = () => z.union([z.string(), z.number()]).transform(Number)

export const auditSearchSchema = lazySchema(() => z.object({
  q: plainText().pipe(z.string().trim().min(1).max(MAX_SEARCH_LENGTH)).optional(),
  kind: z.enum(REPORT_KINDS).optional(),
  // No bound from a clock: around New Year the server's and the browser's differ.
  year: plainNumber().pipe(z.number().int().min(FIRST_YEAR).max(2100)).optional(),
  county: z.enum(auditCounties().map(({ value }) => value)).optional(),
  page: plainNumber().pipe(z.number().int().positive().max(2147483647)).optional(),
}), { dropUnreadableKeys: true })

export type AuditSearch = LazyOutput<typeof auditSearchSchema>
