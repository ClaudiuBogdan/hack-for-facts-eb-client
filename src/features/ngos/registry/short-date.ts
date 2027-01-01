import { activeNumberLocale } from '@/features/statistics/lib/format'

/** A date in the registry's lists: „24 mai 2012”; a dash where there is none. */
export function shortDate(iso: string | null): string {
  if (iso === null) return '—'
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(activeNumberLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}
