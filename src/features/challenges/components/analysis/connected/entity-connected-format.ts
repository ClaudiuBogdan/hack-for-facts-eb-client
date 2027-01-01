import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import { getPaidMonth } from '@/features/pnrr/lib/paid-month'
import { sourceTallies } from '@/features/public-enterprises/lib/authority-portfolio-model'
import { listTallyLabel } from '@/features/public-enterprises/lib/authority-portfolio-text'
import { formatLei } from '@/features/public-enterprises/lib/hub-format'
import { orderStatuses, pnrrStatusLabel, pnrrTone, SEVERAL_STATES, type EnterprisesModel, type PnrrModel } from './entity-connected-data'

/** The connected cards' and views' numbers, tones and words, in the page's language (no components here). */

export type PageLocale = 'ro' | 'en'

// ─────────────────────────────────────────────────────────── numbers ──

const numberLocale = (locale: PageLocale) => (locale === 'en' ? 'en-GB' : 'ro-RO')

export const formatCount = (value: number, locale: PageLocale) => new Intl.NumberFormat(numberLocale(locale)).format(value)

export const formatPercent = (ratio: number, locale: PageLocale) => new Intl.NumberFormat(numberLocale(locale), { style: 'percent', maximumFractionDigits: 0 }).format(ratio)

/** A source date („2026-10-15", or a timestamp) as „15 octombrie 2026" (or „15 October 2026"). */
export function formatDay(value: string | null, locale: PageLocale): string | null {
  if (!value) return null
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(numberLocale(locale), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

// ────────────────────────────────────────────────────────────── tones ──

export type Tone = 'active' | 'warning' | 'struck-off' | 'unknown' | 'done' | 'running' | 'early'

export const TONE_CLASS: Readonly<Record<Tone, string>> = {
  active: 'bg-status-live-fg',
  done: 'bg-status-live-fg',
  running: 'bg-chart-1',
  early: 'bg-status-partial-fg',
  warning: 'bg-status-partial-fg',
  'struck-off': 'bg-destructive',
  unknown: 'bg-muted-foreground/40',
}

export type TallyPart = { readonly key: string; readonly label: string; readonly count: number; readonly tone: Tone }

export type Fact = { readonly key: string; readonly value: ReactNode; readonly label: ReactNode; readonly note?: ReactNode }

/** ANAF's list's word on each enterprise, as the authority page's panel tallies it. */
export function listParts(model: EnterprisesModel): readonly TallyPart[] {
  return sourceTallies(model.rows, model.portfolio.authority.cui, model.down).list.map((segment) => ({
    key: segment.key,
    label: listTallyLabel(segment.key as Parameters<typeof listTallyLabel>[0]),
    count: segment.count,
    tone: segment.tone,
  }))
}

function projectWord(count: number): string {
  if (count === 1) return t`proiect`
  const rest = count % 100
  return count === 0 || (rest >= 1 && rest <= 19) ? t`proiecte` : t`de proiecte`
}

/** „1 proiect", „12 proiecte", „23 de proiecte". */
export function projectsPhrase(count: number, locale: PageLocale): string {
  return `${formatCount(count, locale)} ${projectWord(count)}`
}

export function statusParts(model: PnrrModel): readonly TallyPart[] {
  return orderStatuses(model.statuses).map((status) => ({
    key: status.value,
    label: status.value === SEVERAL_STATES ? t`Stări diferite` : (pnrrStatusLabel(status.value) ?? t`Fără stare`),
    count: status.count,
    tone: pnrrTone(status.value),
  }))
}

/** The value as read: a floor („≥") where some projects were not read or carry no value. */
export function valueText(model: PnrrModel, locale: PageLocale): string | null {
  if (!model.value) return null
  const lei = formatLei(model.value.value, locale)
  return model.value.complete ? lei : t`≥ ${lei}`
}

/** The date beside every financial percentage, which is older than the list: the PNRR pages' own sentence. */
export function paidDateText(): string {
  const paidMonth = getPaidMonth()
  return `${t`Paid: financial progress, end of ${paidMonth}`}.`
}
