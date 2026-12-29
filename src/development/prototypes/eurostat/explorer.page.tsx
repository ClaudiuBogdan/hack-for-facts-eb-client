import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChartColumn, ChevronDown, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { selectTriggerClassName } from '@/components/ui/select'
import { EU, MEMBERS, type MetricId } from '@/features/eurostat/model'
import { cn } from '@/lib/utils'
import { Comparison } from './chart/comparison'
import { SourceActions } from './explorer.source'
import { useExplorer } from './explorer.state'
import { countryName, formatDay, metricGroups, type Metric } from './labels'

// Loaded on the way to the search button: most visits never open it.
const loadCatalog = () => import('./search/catalog')
const Catalog = lazy(async () => ({ default: (await loadCatalog()).Catalog }))

export function ExplorerPage() {
  const { metric, series, peer, year, years, missingYear, setMetric, setPeer, setYear, live } = useExplorer()
  const retrieved = formatDay(series.retrieved)

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-4 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-sm">
          <ChartColumn className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="font-medium">
            <Trans>România în Europa</Trans>
          </span>
          <span className="text-muted-foreground">
            <Trans>Date Eurostat</Trans>
          </span>
        </p>
        <CatalogSearch onSelect={setMetric} />
      </div>

      <div className="mt-6 grid gap-x-10 gap-y-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-end">
        <MetricTitle metric={metric} onSelect={setMetric} />
        <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
          <Field label={t`România față de`} value={peer} onChange={setPeer}>
            {peerOptions().map(({ geo, name }) => (
              <option key={geo} value={geo}>
                {name}
              </option>
            ))}
          </Field>
          <Field label={t`Anul`} value={String(year)} onChange={(next) => setYear(Number(next))}>
            {[...years].reverse().map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Field>
        </div>
      </div>

      {missingYear === undefined ? null : (
        <p className="mt-3 text-sm">
          <Trans>
            Anul {missingYear} nu există în datele acestui indicator. Este afișat {year}.
          </Trans>
        </p>
      )}

      <p className="mt-3 text-sm">
        <span className="font-medium">{metric.unit}.</span>{' '}
        <span className="text-muted-foreground">{metric.description}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        <Trans>Date anuale, la nivel național, pentru cele 27 de state UE.</Trans>{' '}
        {live.shown ? (
          <Trans>Preluate direct din Eurostat la {retrieved}.</Trans>
        ) : (
          <Trans>Copie salvată la {retrieved}.</Trans>
        )}
      </p>

      <div className="mt-6 border-t pt-6">
        <Comparison
          series={series}
          peer={peer}
          year={year}
          metric={metric}
          onYear={setYear}
          onPeer={setPeer}
        />
      </div>

      <SourceActions metric={metric} series={series} live={live} />
    </div>
  )
}

/** The EU first, then the other member states by their Romanian name. */
function peerOptions() {
  const states = MEMBERS.filter((geo) => geo !== 'RO')
    .map((geo) => ({ geo, name: countryName(geo) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ro'))
  return [{ geo: EU, name: countryName(EU) }, ...states]
}

type MetricTitleProps = { readonly metric: Metric; readonly onSelect: (id: MetricId) => void }

/** The title is the indicator picker: a native list lies over it, so the name is not printed a second time in a field. */
function MetricTitle({ metric, onSelect }: MetricTitleProps) {
  return (
    <div className="relative w-fit max-w-full">
      <select
        aria-label={t`Schimbă indicatorul`}
        value={metric.id}
        onChange={(event) => {
          const picked = metricGroups()
            .flatMap(({ metrics }) => metrics)
            .find(({ id }) => id === event.target.value)
          if (picked) onSelect(picked.id)
        }}
        className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none text-base opacity-0"
      >
        {metricGroups().map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.metrics.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <div className="flex items-center gap-2 rounded-sm py-1 peer-hover:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
        <h1 className="min-w-0 text-balance text-2xl font-semibold tracking-tight">{metric.title}</h1>
        <ChevronDown className="size-5 shrink-0" aria-hidden />
      </div>
    </div>
  )
}

type FieldProps = {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
  readonly children: ReactNode
}

function Field({ label, value, onChange, children }: FieldProps) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      <span className="relative block">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          // 16px on a phone, so iOS does not zoom the page when the field takes focus.
          className={cn(
            selectTriggerClassName,
            'h-11 appearance-none py-0 pr-9 text-base tabular-nums sm:h-9 sm:text-sm'
          )}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 opacity-50"
          aria-hidden
        />
      </span>
    </label>
  )
}

function CatalogSearch({ onSelect }: { readonly onSelect: (id: MetricId) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [requested, setRequested] = useState(false)

  const show = () => {
    setRequested(true)
    setOpen(true)
  }
  const change = (next: boolean) => {
    if (next) return show()
    setOpen(false)
    // The dialog has no trigger of its own to give the focus back to.
    setTimeout(() => button.current?.focus({ preventScroll: true }), 0)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey)
        return
      const { target } = event
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select'))
      )
        return
      if (document.querySelector('[role="dialog"][data-state="open"]')) return
      event.preventDefault()
      setRequested(true)
      setOpen(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <Button
        ref={button}
        variant="outline"
        aria-haspopup="dialog"
        aria-keyshortcuts="/"
        onClick={show}
        onPointerEnter={() => void loadCatalog()}
        onFocus={() => void loadCatalog()}
        className="h-11 w-full justify-start font-normal text-muted-foreground sm:h-9 sm:w-80"
      >
        <Search className="size-4" aria-hidden />
        <Trans>Caută indicatori și seturi Eurostat</Trans>
        <kbd className="ml-auto hidden font-mono text-xs sm:inline" aria-hidden>
          /
        </kbd>
      </Button>
      {requested ? (
        <Suspense fallback={null}>
          <Catalog open={open} onOpenChange={change} onSelect={onSelect} />
        </Suspense>
      ) : null}
    </>
  )
}
