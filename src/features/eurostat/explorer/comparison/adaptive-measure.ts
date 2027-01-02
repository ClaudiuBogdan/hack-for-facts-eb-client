import type { I18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { codeName } from '@/features/eurostat/dataset/explore/codes'
import { formatDecimal, formatShort } from '@/features/eurostat/dataset/explore/numbers'
import { formatPeriod } from '@/features/eurostat/dataset/explore/periods'
import { GEO } from '@/features/eurostat/dataset/explore/read'
import type { Filters } from '@/features/eurostat/dataset/series'
import { indexPoints, percentagePoints, type Measure } from '../labels'
import type { Compared } from './adaptive-series'

/** What the unit says about a value and, above all, about the difference between two of them. */
type Kind = 'percent' | 'points' | 'index' | 'amount'

/** `PC_GDP`, `PCH_PRE`, `RCH_A_AVG`: shares and rates of change. */
const PERCENT_CODE = /^(?:PC|PCH|RCH)(?:_|$)/u

/** Read from the code and, where that says nothing, from the name in either language. */
function kindOf(code: string, name: string): Kind {
  if (/^(?:PP|PC_PNT)$/u.test(code) || /percentage point|punct(?:e)? procentual/iu.test(name)) return 'points'
  if (PERCENT_CODE.test(code)) return 'percent'
  if (/=\s*100(?!\d)/u.test(name)) return 'index'
  return /%|^(?:percent|procent)/iu.test(name) ? 'percent' : 'amount'
}

/** „mil. €" for `MIO_EUR` and `CP_MEUR`. Any other amount has its unit printed in full beside the figures. */
function moneyOf(code: string): string {
  const [match, scale = '', perHead] = /(?:^|_)(THS_|MIO_|MRD_|M)?EUR(_HAB)?$/u.exec(code) ?? []
  if (match === undefined) return ''
  if (perHead) return scale ? '' : t`€/locuitor`
  if (scale === '') return '€'
  if (scale === 'THS_') return t`mii €`
  return scale === 'MRD_' ? t`mld. €` : t`mil. €`
}

const LONGEST_NOUN = 20
const ROMANIAN_PLURAL = new Intl.PluralRules('ro')

/**
 * A size with its unit as a noun: „12 nopți", „1.234 de nopți". The size alone where the name cannot follow a number:
 * a bare code, „Număr", „Pe km²", an English singular, or exactly one of something.
 */
function amountOf(figure: string, size: number, { unit, code, locale }: Record<'unit' | 'code' | 'locale', string>) {
  const isNoun =
    unit !== code && unit.length <= LONGEST_NOUN && /^[\p{L}\s-]+$/u.test(unit) && !/^(?:număr|number)$/iu.test(unit)
  if (!isNoun || size === 1 || (locale !== 'ro' && !unit.endsWith('s'))) return figure
  const link = locale === 'ro' && ROMANIAN_PLURAL.select(size) === 'other' ? ' de ' : ' '
  return `${figure}${link}${unit.charAt(0).toLowerCase()}${unit.slice(1)}`
}

interface MeasureRequest {
  readonly i18n: I18n
  /** The codes of the series shown. */
  readonly dimensions: Filters
  /** The name of the unit, in the reader's language. */
  readonly unit: string
  readonly compared: Compared
}

/** How a series of any dataset is written, from its own codes: nothing here knows the dataset. */
export function measureOf({ i18n, dimensions, unit, compared }: MeasureRequest): Measure {
  const { periods, isAnnual, series } = compared
  const code = dimensions.unit ?? ''
  const kind = kindOf(code, unit)
  const number = (value: number) => formatDecimal(i18n, String(value))
  const format = (value: number) => (kind === 'percent' ? `${number(value)}%` : number(value))
  const gapUnit = { percent: t`pp`, points: t`pp`, index: t`pct. indice`, amount: moneyOf(code) }[kind]
  const periodCode = (year: number) => periods.get(year) ?? String(year)
  // The plural forms print three decimals at most.
  const inWords =
    kind === 'amount' || (series.digits ?? 0) > 3 ? null : kind === 'index' ? indexPoints : percentagePoints

  return {
    unit,
    format,
    formatShort: (value) => (kind === 'percent' ? format(value) : formatShort(i18n, value)),
    gapText: (difference) => {
      const size = Math.abs(difference)
      if (inWords) return inWords(size)
      return gapUnit ? `${number(size)} ${gapUnit}` : amountOf(number(size), size, { unit, code, locale: i18n.locale })
    },
    signedGap: (difference) => {
      const size = number(Math.abs(difference))
      return difference === 0 ? size : `${difference > 0 ? '+' : '−'}${size}`
    },
    gapUnit,
    // Net lending or borrowing of general government, in any dataset that has it.
    isBalance: dimensions.na_item === 'B9' && dimensions.sector === 'S13',
    placeName: (geo) => codeName(GEO, geo, i18n.locale) ?? geo,
    periodName: (year) => formatPeriod(i18n, periodCode(year)),
    periodCode,
    isAnnual,
  }
}
