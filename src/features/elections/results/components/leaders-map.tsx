import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CountyChoropleth } from '@/components/maps/county/county-choropleth'
import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { useCountyReading } from '@/components/maps/county/use-county-reading'
import { cn } from '@/lib/utils'
import { countyCodes, countyName, shareSteps } from '../../analytics/components/harta-shared'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { SHADES } from '../../analytics/lib/map-shades'
import { shadeOf } from '../../analytics/lib/party-map'
import { figureOf } from '../lib/contender-words'
import { strengths, type Contender } from '../lib/contenders'
import type { CountyResults } from '../lib/view-counties'
import { Swatch } from './result-marks'

/**
 * Each county in the colour of whoever had the most there, with how many counties each led under it. Where one name leads
 * everywhere the colour would say nothing, so the counties are shaded by how much it took. The list of counties beside the
 * map is the keyboard's and the small screen's way in, and the table under it says every county in words.
 */

const TIE = 'fill-muted-foreground/40'
const DARKER_HALF = 3

const reasonOf = (leader: 'tie' | null) => (leader === 'tie' ? t`egalitate` : t`nu e stabilit din date`)
const countiesText = (count: number) => plural(count, { one: '# județ', few: '# județe', other: '# de județe' })

export function LeadersMap({ results, country, chosen, onChoose, label }: {
  readonly results: CountyResults
  /** The country's rows: a name keeps its strength of colour from there. */
  readonly country: readonly Contender[]
  readonly chosen?: string
  readonly onChoose: (code: string | undefined) => void
  readonly label: string
}) {
  const format = useAnalyticsFormat()
  const geometry = useCountyMapGeometry()
  const reading = useCountyReading()
  const strength = strengths(country)
  const strengthOf = (row: Contender) => strength.get(country.find((item) => item.name === row.name)?.key ?? row.key)

  const led = new Map<string, { readonly row: Contender; count: number }>()
  for (const { leader } of results.values()) {
    if (leader === null || leader === 'tie') continue
    const own = led.get(leader.name)
    if (own) own.count += 1
    else led.set(leader.name, { row: leader, count: 1 })
  }
  const alone = led.size === 1 ? [...led.values()][0] : undefined
  const shares = alone ? [...results.values()].flatMap(({ leader }) => (leader && leader !== 'tie' && leader.share !== null ? [leader.share] : [])) : []
  const steps = shares.length > 1 ? shareSteps(shares, (share) => format.pct(share)) : null

  const words = (code: string): string => {
    const result = results.get(code)
    if (!result) return t`${countyName(code)}: nu e în date`
    const { leader } = result
    return leader === null || leader === 'tie' ? `${countyName(code)}: ${reasonOf(leader)}` : `${countyName(code)}: ${leader.name}, ${figureOf(leader, format)}`
  }
  const paintAt = (code: string): { readonly fillClass?: string; readonly labelClass?: string } => {
    const leader = results.get(code)?.leader
    if (leader == null) return {}
    if (leader === 'tie') return { fillClass: TIE }
    if (steps && leader.share !== null) {
      const shade = shadeOf(leader.share, steps.edges)
      return { fillClass: SHADES[shade] ?? SHADES[0], labelClass: shade >= DARKER_HALF ? 'fill-white' : 'fill-black' }
    }
    return { fillClass: cn(leader.paint.fill, strengthOf(leader)), labelClass: leader.paint.light ? 'fill-black' : 'fill-white' }
  }
  const codes = countyCodes(geometry.data)
  const without = codes.filter((code) => results.get(code)?.leader == null).length
  const ties = [...results.values()].filter(({ leader }) => leader === 'tie').length

  return (
    <div className="min-w-0 space-y-5">
      {geometry.data ? (
        <div ref={reading.figureRef} className="relative min-w-0">
          <CountyChoropleth
            geometry={geometry.data}
            label={label}
            reading={reading}
            minimumTargetPixels={24}
            {...(chosen ? { chosen } : {})}
            onActivate={(code) => onChoose(code === chosen ? undefined : code)}
            missingClass="fill-background stroke-muted-foreground [stroke-dasharray:2_1]"
            countyAt={(code) => ({ name: words(code), readingName: countyName(code), ...paintAt(code) })}
            renderReading={(code) => <p className="text-sm font-medium leading-snug text-foreground">{words(code)}</p>}
          />
        </div>
      ) : (
        geometry.fallback
      )}
      {steps && alone ? (
        <div className="text-sm">
          <p className="font-medium">{t`Partea din voturi: ${alone.row.name}`}</p>
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
            {steps.legend.map((step) => (
              <li key={step.text} className="inline-flex items-center gap-1.5">
                <span className={cn('size-2.5 rounded-[2px]', step.swatch)} aria-hidden="true" />
                <span className="tabular-nums text-muted-foreground">{step.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {[...led.values()]
            .sort((a, b) => b.count - a.count)
            .map(({ row, count }) => (
              <li key={row.name} className="inline-flex items-center gap-1.5">
                <Swatch row={row} className={strengthOf(row)} />
                <span className="text-foreground">{row.name}</span>
                <span className="text-muted-foreground">{countiesText(count)}</span>
              </li>
            ))}
          {ties > 0 ? (
            <li className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-muted-foreground/40" aria-hidden="true" />
              <span className="text-foreground">{t`egalitate`}</span>
              <span className="text-muted-foreground">{countiesText(ties)}</span>
            </li>
          ) : null}
          {without > 0 ? (
            <li className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] border border-dashed border-muted-foreground" aria-hidden="true" />
              <span className="text-foreground">{t`fără un prim loc în date`}</span>
              <span className="text-muted-foreground">{countiesText(without)}</span>
            </li>
          ) : null}
        </ul>
      )}
      <details className="text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-foreground underline-offset-4 hover:underline">
          <Trans>Toate județele, în tabel</Trans>
        </summary>
        <div className="mt-2 max-h-96 overflow-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{label}</caption>
            <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">{t`Județ`}</th>
                <th scope="col" className="py-2 pr-4 font-medium">{t`Pe primul loc`}</th>
                <th scope="col" className="py-2 text-right font-medium">{t`Rezultat`}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {codes.map((code) => {
                const result = results.get(code)
                const leader = result?.leader
                const named = leader && leader !== 'tie' ? leader : null
                return (
                  <tr key={code}>
                    <th scope="row" className="py-2 pr-4 font-normal">
                      <button type="button" onClick={() => onChoose(code)} className="text-left underline-offset-4 hover:underline focus-visible:underline">
                        {countyName(code)}
                      </button>
                    </th>
                    <td className="py-2 pr-4">{named ? named.name : <span className="text-muted-foreground">{result ? reasonOf(result.leader === 'tie' ? 'tie' : null) : t`nu e în date`}</span>}</td>
                    <td className="py-2 text-right tabular-nums text-muted-foreground">{named ? figureOf(named, format) : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
