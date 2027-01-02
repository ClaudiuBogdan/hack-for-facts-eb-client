import { Trans } from '@lingui/react/macro'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import type { Explorer } from './explorer.state'
import { countryName, formatDay, type Metric } from './labels'
import { usePublication } from './publication'
import { ReleaseControls } from './release-controls'

const sourcePage = (code: string) =>
  `https://ec.europa.eu/eurostat/databrowser/view/${encodeURIComponent(code)}/default/table?lang=en`

function seriesCsv(series: Series, metric: Metric, publication: string | undefined): string {
  const header = [
    'dataset',
    'indicator',
    'title',
    'geo',
    'country',
    'year',
    'value',
    'flag',
    'unit',
    'eurostat_updated',
    'retrieved',
    'publication',
    'source',
  ]
  const rows = series.observations.map((row) => [
    metric.code,
    metric.id,
    metric.title,
    row.geo,
    countryName(row.geo),
    row.year,
    row.value ?? '',
    row.flag,
    metric.unit,
    series.updated,
    series.retrieved,
    publication ?? 'saved',
    series.url,
  ])
  const lines = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
  // The mark makes Excel read the file as UTF-8, so the diacritics survive.
  return `\uFEFF${lines.join('\r\n')}`
}

function downloadCsv(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

const LINK =
  'rounded-sm font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** This indicator in the release shown, which the file names: every state and the EU, in every year. */
export function CsvButton({ metric, series }: Pick<Explorer, 'metric' | 'series'>) {
  const publication = usePublication()
  return (
    <Button
      type="button"
      variant="outline"
      className="h-11 sm:h-9"
      onClick={() => downloadCsv(`eurostat-${metric.id}.csv`, seriesCsv(series, metric, publication))}
    >
      <Download className="size-4" aria-hidden />
      <Trans>Descarcă CSV</Trans>
    </Button>
  )
}

type SourceProps = Pick<Explorer, 'metric' | 'series'> & {
  /** The figures now come from another release. */
  readonly onReleaseOpened: () => void
}

/** What the indicator measures, where it comes from and which release is shown. */
export function SourceActions({ metric, series, onReleaseOpened }: SourceProps) {
  const publication = usePublication()
  const updated = formatDay(series.updated)
  const retrieved = formatDay(series.retrieved)

  return (
    <div className="max-w-2xl space-y-4 text-sm">
      <div className="space-y-2">
        <p className="text-pretty">
          {metric.description}
          {metric.id === 'PPS' ? (
            <>
              {' '}
              <Trans>PIB-ul nu măsoară direct bunăstarea gospodăriilor.</Trans>
            </>
          ) : null}
        </p>
        <p>
          <Trans>
            Date anuale Eurostat, setul{' '}
            <a
              href={sourcePage(metric.code)}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(LINK, 'font-mono')}
            >
              {metric.code}
            </a>
            , actualizat la {updated}.
          </Trans>{' '}
          <a href={series.url} target="_blank" rel="noopener noreferrer" className={LINK}>
            <Trans>Cererea API (date curente)</Trans>
          </a>
        </p>
        <p className="text-xs text-muted-foreground">
          <Trans>
            Denumirile sunt traduse, iar diferențele și clasamentele sunt calculate de Transparenta.eu. Eurostat nu
            răspunde pentru aceste prelucrări.
          </Trans>
        </p>
      </div>

      {publication === undefined ? (
        <p>
          <Trans>Vezi copia salvată la {retrieved}.</Trans>
        </p>
      ) : (
        <ReleaseControls
          publication={publication}
          metric={metric.id}
          retrieved={retrieved}
          onOpened={onReleaseOpened}
        />
      )}
    </div>
  )
}
