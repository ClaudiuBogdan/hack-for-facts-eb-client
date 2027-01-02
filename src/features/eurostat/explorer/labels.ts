import { t } from '@lingui/core/macro'
import { EU, type MetricId } from '@/features/eurostat/model'
import { COMPARISON_CODES } from '../hub/address'
import type { FlaggedYears } from './chart/math'

export type Metric = {
  readonly id: MetricId
  readonly title: string
  readonly unit: string
  readonly description: string
  /** The Eurostat dataset the metric is read from. */
  readonly code: string
}

type MetricGroup = {
  readonly label: string
  readonly metrics: readonly Metric[]
}

/** Functions, not constants: `t` reads the active locale, which is not set at module scope on the server. */
export function metricGroups(): readonly MetricGroup[] {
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

/** „Belgia (2017)", „Spania (2021–2025)": three or more consecutive years are printed as a span. */
export function flaggedYearsText(flagged: readonly FlaggedYears[]): string {
  return flagged
    .map(({ geo, years }) => {
      const first = years[0]
      const last = years[years.length - 1]
      const span = years.length > 2 && last - first === years.length - 1
      return `${countryName(geo)} (${span ? `${first}–${last}` : years.join(', ')})`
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
