import { plural, t } from '@lingui/core/macro'
import { EU, type MetricId } from '@/features/eurostat/model'
import { COMPARISON_CODES } from '../hub/address'
import { differenceUnitShort, signedNumber, type FlaggedYears } from './chart/math'

/**
 * How a comparison writes what it shows: values, differences, places and periods. The views take nothing else from an
 * indicator, so they serve the gallery and any dataset alike.
 */
export type Measure = {
  /** Empty when the source names none. */
  readonly unit: string
  /** A whole figure, with its sign where the unit is a percentage. */
  readonly format: (value: number) => string
  /** The same where there is little room: an axis, a margin, a colour key. */
  readonly formatShort: (value: number) => string
  /** The size of a difference in words, without its direction. */
  readonly gapText: (difference: number) => string
  /** A difference as a signed number, without `gapUnit`. */
  readonly signedGap: (difference: number) => string
  /** Short enough for a table or a tooltip. Empty when a difference needs none. */
  readonly gapUnit: string
  /** A public balance: below zero it is a deficit, and two deficits are compared by size. */
  readonly isBalance: boolean
  /** What limits a comparison of two periods. */
  readonly timeNote?: string
  readonly placeName: (geo: string) => string
  /** A period as read in a sentence. */
  readonly periodName: (year: number) => string
  /** A period as the source spells it, for an axis. */
  readonly periodCode: (year: number) => string
  /** The periods are calendar years. */
  readonly isAnnual: boolean
}

type MetricEntry = {
  readonly id: MetricId
  readonly title: string
  readonly unit: string
  readonly description: string
  /** The Eurostat dataset the metric is read from. */
  readonly code: string
}

/** A reviewed indicator of the gallery. */
export type Metric = MetricEntry & Measure

type Group<Item> = {
  readonly label: string
  readonly metrics: readonly Item[]
}

/** A gap between percentages is not a percentage. */
export const percentagePoints = (size: number): string =>
  plural(size, {
    one: '# punct procentual',
    few: '# puncte procentuale',
    other: '# de puncte procentuale',
  })

export const indexPoints = (size: number): string =>
  plural(size, {
    one: '# punct de indice',
    few: '# puncte de indice',
    other: '# de puncte de indice',
  })

function metricOf(entry: MetricEntry): Metric {
  const isIndex = entry.id === 'PPS'
  const format = (value: number) => formatValue(value, entry.id)
  return {
    ...entry,
    format,
    formatShort: format,
    gapText: (difference) => (isIndex ? indexPoints : percentagePoints)(Math.abs(difference)),
    signedGap: signedNumber,
    gapUnit: differenceUnitShort(entry.id),
    isBalance: entry.id === 'B9',
    timeNote: isIndex
      ? t`Potrivit Eurostat, indicele este destinat în principal comparațiilor între țări, nu celor în timp.`
      : undefined,
    placeName: countryName,
    periodName: String,
    periodCode: String,
    isAnnual: true,
  }
}

/** Functions, not constants: `t` reads the active locale, which is not set at module scope on the server. */
export const metricGroups = (): readonly Group<Metric>[] =>
  entryGroups().map(({ label, metrics }) => ({ label, metrics: metrics.map(metricOf) }))

function entryGroups(): readonly Group<MetricEntry>[] {
  const gdp = t`% din PIB`
  return [
    {
      label: t`Finanțe publice`,
      metrics: [
        {
          id: 'B9',
          title: t`Deficit sau excedent public`,
          unit: gdp,
          description: t`Valorile negative arată deficit, cele pozitive excedent. Soldul Eurostat diferă de execuția bugetară în numerar.`,
          code: COMPARISON_CODES.B9.toLowerCase(),
        },
        {
          id: 'GD',
          title: t`Datoria publică brută`,
          unit: gdp,
          description: t`Datoria brută consolidată a administrației publice.`,
          code: COMPARISON_CODES.GD.toLowerCase(),
        },
        {
          id: 'TR',
          title: t`Venituri publice`,
          unit: gdp,
          description: t`Veniturile totale ale administrației publice.`,
          code: COMPARISON_CODES.TR.toLowerCase(),
        },
        {
          id: 'TE',
          title: t`Cheltuieli publice`,
          unit: gdp,
          description: t`Cheltuielile totale ale administrației publice.`,
          code: COMPARISON_CODES.TE.toLowerCase(),
        },
      ],
    },
    {
      label: t`Cheltuieli pe domenii`,
      metrics: [
        {
          id: 'GF09',
          title: t`Cheltuieli publice pentru educație`,
          unit: gdp,
          description: t`Cheltuielile administrației publice cu funcția educație (COFOG GF09).`,
          code: COMPARISON_CODES.GF09.toLowerCase(),
        },
        {
          id: 'GF07',
          title: t`Cheltuieli publice pentru sănătate`,
          unit: gdp,
          description: t`Cheltuielile administrației publice cu funcția sănătate (COFOG GF07).`,
          code: COMPARISON_CODES.GF07.toLowerCase(),
        },
        {
          id: 'GF10',
          title: t`Cheltuieli publice pentru protecție socială`,
          unit: gdp,
          description: t`Cheltuielile administrației publice cu funcția protecție socială (COFOG GF10).`,
          code: COMPARISON_CODES.GF10.toLowerCase(),
        },
        {
          id: 'GF02',
          title: t`Cheltuieli publice pentru apărare`,
          unit: gdp,
          description: t`Cheltuielile administrației publice cu funcția apărare (COFOG GF02).`,
          code: COMPARISON_CODES.GF02.toLowerCase(),
        },
      ],
    },
    {
      label: t`Populație și economie`,
      metrics: [
        {
          id: 'AROPE',
          title: t`Risc de sărăcie sau excluziune socială`,
          unit: t`% din populație`,
          description: t`Persoane cu risc de sărăcie, în deprivare materială și socială severă sau în gospodării cu intensitate foarte redusă a muncii. Estimări din ancheta EU-SILC, pentru toate vârstele.`,
          code: COMPARISON_CODES.AROPE.toLowerCase(),
        },
        {
          id: 'UNE',
          title: t`Rata șomajului`,
          unit: t`% din populația activă`,
          description: t`Persoane de 15–74 de ani, ambele sexe.`,
          code: COMPARISON_CODES.UNE.toLowerCase(),
        },
        {
          id: 'PPS',
          title: t`PIB pe locuitor în PPS`,
          unit: t`indice, UE-27 = 100`,
          description: t`Volumul PIB pe locuitor, ajustat cu diferențele de preț dintre țări.`,
          code: COMPARISON_CODES.PPS.toLowerCase(),
        },
      ],
    },
  ]
}

export function metricList(): readonly Metric[] {
  return metricGroups().flatMap((group) => group.metrics)
}

/** Written out, not read from `Intl.DisplayNames`: Node and the browser can ship different names and break hydration. */
export function countryName(geo: string): string {
  const names: Readonly<Record<string, string>> = {
    [EU]: t`UE-27`,
    AT: t`Austria`,
    BE: t`Belgia`,
    BG: t`Bulgaria`,
    CY: t`Cipru`,
    CZ: t`Cehia`,
    DE: t`Germania`,
    DK: t`Danemarca`,
    EE: t`Estonia`,
    EL: t`Grecia`,
    ES: t`Spania`,
    FI: t`Finlanda`,
    FR: t`Franța`,
    HR: t`Croația`,
    HU: t`Ungaria`,
    IE: t`Irlanda`,
    IT: t`Italia`,
    LT: t`Lituania`,
    LU: t`Luxemburg`,
    LV: t`Letonia`,
    MT: t`Malta`,
    NL: t`Țările de Jos`,
    PL: t`Polonia`,
    PT: t`Portugalia`,
    RO: t`România`,
    SE: t`Suedia`,
    SI: t`Slovenia`,
    SK: t`Slovacia`,
  }
  return names[geo] ?? geo
}

/** „2015–2025", or „2015-01 – 2025-12" where the periods have hyphens of their own. */
export const periodSpan = ({ periodCode, isAnnual }: Measure, first: number, last: number): string =>
  [periodCode(first), periodCode(last)].join(isAnnual ? '–' : ' – ')

/** „Belgia (2017)", „Spania (2021–2025)": three or more consecutive years are printed as a span. */
export function flaggedYearsText(flagged: readonly FlaggedYears[], measure: Measure): string {
  return flagged
    .map(({ geo, years }) => {
      const first = years[0]
      const last = years[years.length - 1]
      const isSpan = years.length > 2 && last - first === years.length - 1
      const text = isSpan ? periodSpan(measure, first, last) : years.map(measure.periodCode).join(', ')
      return `${measure.placeName(geo)} (${text})`
    })
    .join(' · ')
}

const NUMBER = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2 })

export function formatValue(value: number | null, id: MetricId): string {
  if (value === null) return '—'
  const digits = NUMBER.format(Math.abs(value))
  // A true minus, as in the chart's differences; a value that rounds to zero has no sign.
  const sign = value < 0 && /[1-9]/u.test(digits) ? '−' : ''
  return id === 'PPS' ? `${sign}${digits}` : `${sign}${digits}%`
}

const DAY = {
  long: new Intl.DateTimeFormat('ro-RO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }),
  numeric: new Intl.DateTimeFormat('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }),
} as const

/**
 * The day a timestamp names, printed in UTC so the server and every browser agree: „29 decembrie 2026", or
 * „29.12.2026" where the month's name has no room.
 */
export function formatDay(stamp: string, style: keyof typeof DAY = 'long'): string {
  const day = new Date(`${stamp.slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(day.getTime()) ? stamp : DAY[style].format(day)
}

/** Eurostat joins flags in one string (`bp`); a letter we do not know is shown as published. */
export function flagLabel(flag: string): string {
  const labels: Readonly<Record<string, string>> = {
    b: t`ruptură în serie`,
    c: t`confidențial`,
    d: t`definiție diferită`,
    e: t`estimat`,
    f: t`prognoză`,
    n: t`nesemnificativ`,
    p: t`provizoriu`,
    r: t`revizuit`,
    s: t`estimare Eurostat`,
    u: t`fiabilitate redusă`,
    z: t`nu se aplică`,
  }
  return [...flag.replace(/[\s,]/gu, '')].map((letter) => labels[letter] ?? letter).join(', ')
}
