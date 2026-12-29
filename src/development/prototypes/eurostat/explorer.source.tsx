import { useRef } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Download, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Series } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import type { Explorer } from './explorer.state'
import { countryName, formatDay, type Metric } from './labels'

const sourcePage = (code: string) =>
  `https://ec.europa.eu/eurostat/databrowser/view/${encodeURIComponent(code)}/default/table?lang=en`

function seriesCsv(series: Series, metric: Metric, isLive: boolean): string {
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
    'copy',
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
    isLive ? 'live' : 'saved',
    series.url,
  ])
  const lines = [header, ...rows].map((row) =>
    row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
  )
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

function refreshMessage({ shown, pending, error, changes }: Explorer['live']): string {
  if (pending) return t`Se cer datele de la Eurostat…`
  if (error !== undefined) return t`${error} Datele afișate au rămas neschimbate.`
  if (!shown) return ''
  if (changes === 0) return t`Date preluate direct din Eurostat. Nicio diferență față de copia salvată.`
  return plural(changes, {
    one: 'Date preluate direct din Eurostat. # valoare sau marcaj diferă față de copia salvată.',
    few: 'Date preluate direct din Eurostat. # valori sau marcaje diferă față de copia salvată.',
    other: 'Date preluate direct din Eurostat. # de valori sau marcaje diferă față de copia salvată.',
  })
}

const LINK =
  'rounded-sm font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export function SourceActions({ metric, series, live }: Pick<Explorer, 'metric' | 'series' | 'live'>) {
  const refreshButton = useRef<HTMLButtonElement>(null)
  const updated = formatDay(series.updated)
  const message = refreshMessage(live)

  return (
    <section aria-label={t`Sursa datelor`} className="mt-8 border-t pt-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
        <div className="min-w-0 max-w-2xl space-y-1">
          <p className="text-sm">
            <Trans>
              Sursa: Eurostat, setul{' '}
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
              <Trans>Cererea API</Trans>
            </a>
          </p>
          <p className="text-xs text-muted-foreground">
            <Trans>
              Denumirile sunt traduse, iar diferențele și clasamentele sunt calculate de Transparenta.eu.
              Eurostat nu răspunde pentru aceste prelucrări.
            </Trans>
          </p>
        </div>

        <div className="grid shrink-0 gap-2 sm:flex">
          <Button
            ref={refreshButton}
            variant="outline"
            className="h-11 sm:h-9"
            // Not `disabled`: that would drop the keyboard focus from the button while it works.
            aria-disabled={live.pending}
            onClick={() => {
              if (!live.pending) live.refresh()
            }}
          >
            <RefreshCw className={cn('size-4', live.pending && 'motion-safe:animate-spin')} aria-hidden />
            <Trans>Actualizează din Eurostat</Trans>
          </Button>
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            onClick={() => downloadCsv(`eurostat-${metric.id}.csv`, seriesCsv(series, metric, live.shown))}
          >
            <Download className="size-4" aria-hidden />
            <Trans>Descarcă CSV</Trans>
          </Button>
        </div>
      </div>

      <div className={cn('flex flex-wrap items-center gap-x-3', message && 'mt-3')}>
        <p role="status" className="text-sm">
          {message}
        </p>
        {live.shown && !live.pending ? (
          <Button
            variant="link"
            className="h-11 px-0 sm:h-9"
            onClick={() => {
              live.restore()
              // This button leaves with the live data; the focus goes to the one that brings it back.
              refreshButton.current?.focus({ preventScroll: true })
            }}
          >
            <Trans>Revino la copia salvată</Trans>
          </Button>
        ) : null}
      </div>
    </section>
  )
}
