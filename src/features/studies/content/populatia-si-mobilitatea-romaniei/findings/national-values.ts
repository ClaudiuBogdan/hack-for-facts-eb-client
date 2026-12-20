import { findClaim } from '@/features/studies/components/use-study'
import { STUDY_DISPLAY } from '@/features/studies/components/study-theme'
import { CLAIMS } from '..'
import { formatStudyClaim, formatStudyCount } from '@/features/studies/lib/study-format'

export const number = (value: number) => formatStudyCount(value, 'ro')
export const trend = (n: number) => (n < 0 ? 'down' : n > 0 ? 'up' : 'flat')
export const signed = (n: number) => (n < 0 ? '−' : n > 0 ? '+' : '') + number(Math.abs(n))
export const changeCell = (n: number, label = signed(n)) => ({ label, trend: trend(n) })
export const value = (id: string) => findClaim(CLAIMS, id).value
export const figureNumber = `${STUDY_DISPLAY} text-4xl font-semibold leading-none tabular-nums tracking-tight @lg/figure:text-5xl @3xl/figure:text-6xl`

export function fraction(id: string) {
  const claim = findClaim(CLAIMS, id)
  if (claim.numerator === undefined || !claim.denominator) throw new Error(`Missing counts for ${id}`)
  return {
    share: formatStudyClaim(claim, 'ro'),
    width: (100 * claim.numerator) / claim.denominator,
    part: number(claim.numerator),
    total: number(claim.denominator),
  }
}
