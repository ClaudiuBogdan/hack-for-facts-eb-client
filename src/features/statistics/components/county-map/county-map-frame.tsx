import { lazy, Suspense, useId, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { ErrorBoundary } from '@/components/errors/ErrorBoundary'
import { quietImport, reloadForFreshCode } from '@/lib/chunk-recovery'
import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { CountyHatchPattern } from '@/components/maps/county/county-hatch-pattern'
import type { CountyMapSelection } from '@/components/maps/county/county-choropleth'
import type { CountyShapes } from '../../lib/county-shapes'
import { HubLoadError } from '../hub/hub-chrome'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import type { StatisticsHubCountyLayer, StatisticsHubCountyValue } from '@/schemas/statistics'
import { STEP_BG, layerDecimals, layerScale, type CountyScale } from '../../lib/county-map'
import { formatHubPeriod } from '../../lib/period'
import { formatHubValue, hubUnitWord, isAdditiveUnit } from '../../lib/units'

export interface CountyMapProps {
  readonly layer: StatisticsHubCountyLayer
  readonly legend: string
  readonly className?: string
  readonly activeCode?: string
  readonly onActiveChange?: (code: string | undefined) => void
  readonly selection: CountyMapSelection
}

export interface CountyDrawingProps extends CountyMapProps {
  readonly geometry: CountyShapes | null
  readonly scale: CountyScale
  readonly digits: number
  readonly fallback: ReactNode
}

const DeferredDrawing = lazy(() => quietImport(() => import('./county-map')).then(({ CountyMapDrawing }) => ({ default: CountyMapDrawing })))

/** Only the drawing loads on approach. Its national reading and legend keep their DOM and position. */
export function CountyMapFrame(props: CountyMapProps & { readonly loadedDrawing?: ComponentType<CountyDrawingProps> }) {
  const { layer, legend, className, loadedDrawing } = props
  const Drawing = loadedDrawing ?? DeferredDrawing
  const hasCounties = layer.values.length > 0
  const geo = useCountyMapGeometry({ enabled: hasCounties })
  const [localActive, setLocalActive] = useState<string>()
  const controlled = 'activeCode' in props
  const activeCode = controlled ? props.activeCode : localActive
  const onActiveChange = (code: string | undefined) => {
    if (!controlled) setLocalActive(code)
    props.onActiveChange?.(code)
  }
  const scale = useMemo(() => layerScale(layer), [layer])
  const digits = layerDecimals(layer)
  const period = layer.period ? formatHubPeriod(layer.period) : ''
  const national = layer.national === null ? null : formatHubValue(layer.national, layer.unit, layer.unitLabel, { digits })
  const unitWord = hubUnitWord(layer.unit, layer.unitLabel)
  const pending = <div className="absolute inset-0 animate-pulse rounded-sm bg-muted/60" aria-hidden="true" />
  let drawing = pending
  if (!hasCounties) {
    drawing = (
      <p className="text-sm text-muted-foreground">
        <Trans>INS nu a publicat încă valorile pe județe pentru {period}.</Trans>
      </p>
    )
  } else if (geo.isError) {
    drawing = geo.fallback
  } else if (geo.near || (loadedDrawing && geo.data)) {
    drawing = (
      <ErrorBoundary fallback={() => <HubLoadError onRetry={() => void reloadForFreshCode()} />}>
        <Suspense fallback={pending}>
          <Drawing
            layer={layer}
            legend={legend}
            selection={props.selection}
            activeCode={activeCode}
            onActiveChange={onActiveChange}
            geometry={geo.data ?? null}
            fallback={pending}
            scale={scale}
            digits={digits}
          />
        </Suspense>
      </ErrorBoundary>
    )
  }
  return (
    <figure className={cn('w-full', className)}>
      <div className="flex min-h-20 flex-col justify-start">
        {national && (
          <>
            <MonoLabel className="block leading-relaxed text-muted-foreground">{layer.period ? t`România · ${formatHubPeriod(layer.period)}` : t`România`}</MonoLabel>
            <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">
              {national.value} <span className="text-base font-medium tracking-normal text-muted-foreground">{national.unit}</span>
            </p>
          </>
        )}
      </div>
      <div ref={geo.ref} className="relative mt-4 aspect-[640/454] w-full">
        {drawing}
      </div>
      {hasCounties && (
        <figcaption className="mt-6">
          <CountyLegend
            layer={layer}
            scale={scale}
            digits={digits}
            active={layer.values.find((county) => county.code === activeCode)}
            title={unitWord && unitWord !== '%' ? `${legend} · ${unitWord}` : legend}
          />
        </figcaption>
      )}
    </figure>
  )
}

/**
 * Five equal-width steps with their bounds beneath, the country's value as
 * a dashed tick and the active county as a solid one. Equal-count steps
 * have unequal ranges, so the bounds are printed, not implied.
 */
function CountyLegend({
  layer,
  scale,
  title,
  active,
  digits,
}: {
  readonly layer: StatisticsHubCountyLayer
  readonly scale: CountyScale
  readonly title: string
  readonly active: StatisticsHubCountyValue | undefined
  readonly digits: number
}) {
  const hatchId = useId()
  const bounds = [...scale.thresholds, scale.max]
  const tick = (value: number) => formatHubValue(value, layer.unit, layer.unitLabel, { compact: true, digits }).value
  const labels = bounds.map(tick)
  // Seven-figure bounds collide on a phone; there every other one drops a line.
  const stagger = Math.max(...labels.map((label) => label.length)) > 6
  const national = layer.national !== null && !isAdditiveUnit(layer.unit) ? scale.positionOf(layer.national) : null
  const activeAt = active ? scale.positionOf(active.value) : null
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <MonoLabel className="leading-relaxed text-muted-foreground">{title}</MonoLabel>
        {layer.missingCounties.length > 0 ? (
          <span className="flex items-center gap-2">
            <svg width="16" height="10" className="block shrink-0" aria-hidden="true">
              <CountyHatchPattern id={hatchId} />
              <rect width="16" height="10" fill={`url(#${hatchId})`} />
            </svg>
            <MonoLabel className="leading-relaxed text-muted-foreground">
              {plural(layer.missingCounties.length, {
                one: 'un județ fără valoare',
                few: '# județe fără valoare',
                other: '# de județe fără valoare',
              })}
              :{' '}
              {layer.missingCounties
                .map((code) => countyNameRo(code) ?? code)
                .sort((a, b) => a.localeCompare(b, 'ro'))
                .join(', ')}
            </MonoLabel>
          </span>
        ) : null}
      </div>
      <div className="max-w-lg" aria-hidden="true">
        {national !== null ? (
          <div className="relative mb-1.5 h-2.5">
            <MonoLabel
              className={cn(
                'absolute top-0 text-foreground',
                // A national value past the counties' range sits at an end; its label stays over the bar.
                national < 0.03 ? 'translate-x-0' : national > 0.97 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${(national * 100).toFixed(2)}%` }}
            >
              RO
            </MonoLabel>
          </div>
        ) : null}
        <div className="relative">
          <div className="flex h-2.5 gap-px">
            {STEP_BG.map((step) => (
              <span key={step} className={cn('flex-1', step)} />
            ))}
          </div>
          {national !== null ? <span className="absolute -inset-y-1 border-l border-dashed border-foreground" style={{ left: `${(national * 100).toFixed(2)}%` }} /> : null}
          {activeAt !== null ? (
            <span className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-foreground transition-[left] duration-150" style={{ left: `${(activeAt * 100).toFixed(2)}%` }} />
          ) : null}
        </div>
        <div className={cn('relative mt-2 h-3', stagger && 'max-sm:h-7')}>
          {labels.map((label, index) => (
            <MonoLabel
              key={index}
              className={cn(
                // Normal tracking: six bounds share a phone's width.
                'absolute top-0 whitespace-nowrap tabular-nums tracking-normal text-muted-foreground',
                index === 0 ? 'translate-x-0' : index === labels.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
                stagger && index % 2 === 1 && 'max-sm:top-4',
              )}
              style={{ left: `${(index / (labels.length - 1)) * 100}%` }}
            >
              {label}
            </MonoLabel>
          ))}
        </div>
      </div>
    </div>
  )
}
