import { Trans, useLingui } from '@lingui/react/macro'
import { formatStudyPercent } from '@/features/studies/lib/study-format'
import { NationalFigure } from './national'
import { number, value } from './national-values'

function census(year: number) {
  const urban = value(`R101.${year}.urban`)
  const rural = value(`R101.${year}.rural`)
  const total = value(`R101.${year}.total`)
  const share = (n: number) => formatStudyPercent((n / total) * 100, 'ro')
  return { year, urban, rural, total, urbanShare: share(urban), ruralShare: share(rural) }
}
const earlier = census(1966)
const later = census(2021)
const rows = [earlier, later]
const difference = number(earlier.total - later.total)

export function CensusHistory() {
  const { t } = useLingui()
  return (
    <NationalFigure
      title={t`Aproape aceeași populație, altă împărțire între urban și rural`}
      intro={
        <Trans>
          În 2021, România avea cu <strong>{difference} de locuitori</strong> mai puțini decât în 1966. Majoritatea trăia acum în
          mediul urban.
        </Trans>
      }
      claims={rows.flatMap(({ year }) => [`R101.${year}.total`, `R101.${year}.urban`, `R101.${year}.rural`])}
      note={t`Fiecare bandă reprezintă întreaga populație recenzată în acel an. Încadrarea localităților și metodele de recenzare s-au schimbat. Din diferențe nu aflăm câți oameni s-au mutat.`}
      table={{
        caption: t`Populația recenzată în România`,
        columns: [t`An`, t`Total`, t`Urban`, t`Pondere urbană`, t`Rural`, t`Pondere rurală`],
        rows: rows.map((r) => [String(r.year), number(r.total), number(r.urban), r.urbanShare, number(r.rural), r.ruralShare]),
      }}
    >
      <div className="max-w-4xl space-y-8">
        {rows.map((r) => (
          <div key={r.year}>
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <span className="flex flex-col gap-1 @xl/figure:flex-row @xl/figure:items-baseline @xl/figure:gap-2">
                <strong className="text-3xl font-semibold tracking-tight @xl/figure:text-4xl">{r.year}</strong>
                <span className="text-sm text-muted-foreground">{r.year === 1966 ? t`15 martie` : t`1 decembrie`}</span>
              </span>
              <span className="text-sm text-muted-foreground tabular-nums @md/figure:text-base">
                {r.year === 1966 ? t`${number(r.total)} de locuitori` : t`${number(r.total)} locuitori`}
              </span>
            </div>
            <div
              className="grid items-center text-lg font-semibold tabular-nums @sm/figure:text-2xl @xl/figure:text-3xl"
              style={{ gridTemplateColumns: `${r.urban}fr ${r.rural}fr` }}
            >
              <span className="bg-choropleth-5 px-3 py-3 text-background @xl/figure:p-5">{r.urbanShare}</span>
              <span className="bg-foreground/10 px-3 py-3 text-right @xl/figure:p-5">{r.ruralShare}</span>
            </div>
            <div className="mt-2 flex justify-between gap-2 text-sm tabular-nums @md/figure:text-base">
              <span className="text-choropleth-5">
                <Trans>Urban</Trans> · {number(r.urban)}
              </span>
              <span className="text-right">
                <Trans>Rural</Trans> · {number(r.rural)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </NationalFigure>
  )
}
