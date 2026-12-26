/**
 * The group page's map: the entity page's map card, every locality coloured by its own value (neighbours included), with
 * the group's outline on top, in every measure. The map never shows a group total. Spec:
 * docs/superpowers/specs/2026-12-05-entity-groups-design.md; reference: the prototype's `entity-group.map.tsx`.
 */
import { lazy, Suspense, useCallback, useId, useMemo, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { useNavigate } from '@tanstack/react-router'
import { Minus, Plus } from 'lucide-react'
import { useInView } from 'react-intersection-observer'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport'
import type { MapEntitySelection } from '@/features/advanced-map-analytics/types/map-entity-selection'
import { CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { MAP_START_MARGIN } from '@/features/challenges/components/analysis/challenge-entity-deferred-section-gate'
import { getLocalizedMapPreviewLabel, MAP_PREVIEW_MISC_COPY } from '@/features/challenges/components/analysis/challenge-entity-analysis-copy'
import {
  CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS,
  getChallengeEntityMapPreviewDefinition,
  type ChallengeEntityMapPreviewKey,
} from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { toReportTypeValue, type ReportPeriodInput } from '@/schemas/reporting'
import type { GroupIdentity } from '../api/group-queries'
import { localizedMapName, localizeMapState } from '../lib/group-map-copy'
import { geoJsonSirutaCodes, GROUP_WORKSPACE_ID, groupMapState, groupViewport, isMapUat, splitMembersByMap, VIEWPORT_WIDTH } from '../lib/group-map'
import type { GroupView } from '../lib/group-search'
import { GroupSectionError } from './group-messages'

/** The entity page's map card, loaded only when the section renders (as the entity page's deferred card). */
const DeferredMapCard = lazy(() =>
  import('@/features/advanced-map-analytics/components/map-analytics-public-preview-card').then((module) => ({ default: module.MapAnalyticsPublicPreviewCard })),
)

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'
/** Off-map members named in the line; the rest are counted. */
const OFF_MAP_NAMED = 3

type Locale = 'ro' | 'en'

// ───────────────────────────────────────────────────────────── section ──

/** As tall as the map card (its 84px header and the map), so nothing below moves when the map arrives. */
function MapFallback({ description }: { readonly description?: string }) {
  // Its first line, a sentence; the settings and lists after it are Markdown, for the card's own description window.
  const text = description?.split('\n', 1).join('').replace(/\*\*/g, '').trim()
  return (
    <Card className="overflow-hidden rounded-[28px] border-border/50">
      <CardContent className="flex h-[504px] flex-col items-center justify-center gap-1 p-6 sm:h-[544px]">
        <LoadingSpinner />
        {text ? <p className="line-clamp-3 max-w-md text-center text-sm text-muted-foreground">{text}</p> : <span className="sr-only">{t`Loading map...`}</span>}
      </CardContent>
    </Card>
  )
}

/** „Municipiul București", „A, B, C și încă 2". */
function offMapNames(off: readonly GroupIdentity[], locale: Locale): string {
  const names = off.map((member) => formatEntityDisplayName(member.name, locale))
  if (names.length <= OFF_MAP_NAMED) return names.join(', ')
  return t`${names.slice(0, OFF_MAP_NAMED).join(', ')} și încă ${names.length - OFF_MAP_NAMED}`
}

/** „1 din 7 instituții nu are un teritoriu pe hartă: …", „2 din 25 de instituții nu au …": the members the map cannot show. */
function OffMapLine({ off, total, locale }: { readonly off: readonly GroupIdentity[]; readonly total: number; readonly locale: Locale }) {
  const offCount = off.length
  const names = offMapNames(off, locale)
  // Both numbers agree: the total as the members' badge words it („7 instituții", „25 de instituții").
  const count = total
  const institutions = plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })
  return (
    <p className="text-sm text-muted-foreground" data-testid="entity-group-map-off">
      {plural(offCount, {
        one: `# din ${institutions} nu are un teritoriu pe hartă: ${names}`,
        // Romanian's „few" reads as „other" here: „2 din 7 instituții nu au …".
        other: `# din ${institutions} nu au un teritoriu pe hartă: ${names}`,
      })}
    </p>
  )
}

/** The keys `/entities/$cui` reads for the period, the report kind and the measure (as the member links carry them). */
function entityPageSearch(view: GroupView, locale: Locale) {
  return {
    year: view.year,
    period: view.periodType,
    ...(view.periodType === 'QUARTER' ? { quarter: view.quarter } : {}),
    ...(view.periodType === 'MONTH' ? { month: view.month } : {}),
    report_type: view.reportType,
    normalization: view.measure,
    ...(locale === 'en' ? { lang: 'en' as const } : {}),
  }
}

type GroupMapSectionProps = {
  readonly members: readonly GroupIdentity[]
  readonly title: string
  readonly view: GroupView
  /** Memoised by the page: the card resets its state whenever this changes identity. */
  readonly reportPeriod: ReportPeriodInput
  readonly periodLabel: string
  /** The page's language (its `lang` key), the one source for every text and link the section builds. */
  readonly locale: Locale
  readonly onMapKeyChange: (key: ChallengeEntityMapPreviewKey) => void
}

/** With no member on the map, the line naming them stands in its place; the GeoJSON is read only when one could be, once the section is near the screen. */
export function GroupMapSection({ members, title, view, reportPeriod, periodLabel, locale, onMapKeyChange }: GroupMapSectionProps) {
  const navigate = useNavigate()
  const possible = members.some(isMapUat)
  const { ref: nearRef, inView: near } = useInView({ rootMargin: MAP_START_MARGIN, triggerOnce: true })
  const geo = useGeoJsonData('UAT', { enabled: possible && near })
  const codes = useMemo(() => geoJsonSirutaCodes(geo.data), [geo.data])
  const { on, off } = useMemo(() => splitMembersByMap(members, codes), [members, codes])
  const sirutaKey = on.map((member) => member.territorialSirutaCode).join(',')
  const sirutaCodes = useMemo(() => (sirutaKey === '' ? [] : sirutaKey.split(',')), [sirutaKey])

  // The section's own width, read once it is in the page: the frame the group is fitted to.
  const [mapWidth, setMapWidth] = useState<number | null>(null)
  const sectionRef = useCallback((node: HTMLDivElement | null) => {
    nearRef(node)
    if (node) setMapWidth(node.clientWidth > 0 ? node.clientWidth : VIEWPORT_WIDTH)
  }, [nearRef])
  const fitted = useMemo(() => (mapWidth === null ? null : groupViewport(geo.data, sirutaCodes, mapWidth)), [geo.data, sirutaCodes, mapWidth])
  // The fitted frame until the reader pans or zooms; theirs then wins (the section remounts per group).
  const [readerViewport, setReaderViewport] = useState<PublicMapViewport | null>(null)
  const viewport = readerViewport ?? fitted
  const onViewportChange = (next: PublicMapViewport) =>
    setReaderViewport((previous) => {
      const base = previous ?? fitted
      const merged = { mapZoom: next.mapZoom ?? base?.mapZoom, mapCenter: next.mapCenter ?? base?.mapCenter }
      const same = previous && previous.mapZoom === merged.mapZoom && previous.mapCenter?.[0] === merged.mapCenter?.[0] && previous.mapCenter?.[1] === merged.mapCenter?.[1]
      return same ? previous : merged
    })
  const onEntityCuiSelect = (selection: MapEntitySelection) =>
    void navigate({ to: '/entities/$cui', params: { cui: selection.entityCui }, search: entityPageSearch(view, locale) })

  const [expanded, setExpanded] = useState(false)
  const switcherId = useId()
  const definition = getChallengeEntityMapPreviewDefinition(view.mapKey)
  const copy = definition.buildPreviewCopy({
    selectedPeriodLabel: periodLabel,
    normalization: view.measure,
    currency: 'RON',
    inflationAdjusted: false,
    reportType: view.reportType,
  })
  const mapState = useMemo(() => groupMapState(localizeMapState(definition.key, definition.mapState, locale), title, sirutaCodes), [definition, locale, title, sirutaCodes])
  // As the entity page: the description stands in for the loading map only in Romanian, the language it is written in.
  const fallbackDescription = locale === 'ro' ? copy.mapDescription : undefined

  // No member could be on the map (none is a UAT with a code), or none has a shape there: the line says so, no map.
  if (!possible || (geo.data !== undefined && on.length === 0)) return <OffMapLine off={off} total={members.length} locale={locale} />
  // Only once near: a failure left by another page's map is read again when the reader comes here.
  if (near && geo.isError) return <GroupSectionError text={t`Nu am putut încărca harta.`} onRetry={() => void geo.refetch()} />

  // The borders may be here already, from another page's map: the map itself still waits.
  const ready = near && geo.data !== undefined && viewport !== null
  // Until the borders say who is off the map, the members known to be hold the line's place, unseen: nothing below moves.
  const waiting = geo.data === undefined
  const offLine = waiting ? members.filter((member) => !isMapUat(member)) : off
  const visible = expanded ? CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS : [definition]

  return (
    <div
      ref={sectionRef}
      className="space-y-3"
      data-testid="entity-group-map"
      data-map-zoom={viewport?.mapZoom ?? ''}
      data-map-center={viewport?.mapCenter ? viewport.mapCenter.join(',') : ''}
      data-map-members={sirutaKey}
    >
      {ready ? (
        <Suspense fallback={<MapFallback description={fallbackDescription} />}>
          <DeferredMapCard
            mapKey={`entity-group-${definition.key}`}
            mapDescription={copy.mapDescription}
            mapStateDefinition={mapState}
            reportPeriodOverride={reportPeriod}
            selectedYearOverride={view.year}
            reportTypeOverride={toReportTypeValue(view.reportType)}
            normalizationOverride={view.measure}
            currencyOverride="RON"
            inflationAdjustedOverride={false}
            mapNameOverride={localizedMapName(definition.key, locale, periodLabel)}
            mapZoomOverride={viewport.mapZoom}
            mapCenterOverride={viewport.mapCenter}
            mapViewType="UAT"
            onMapViewportChange={onViewportChange}
            onEntityCuiSelect={onEntityCuiSelect}
            outlineGroupWorkspaceId={GROUP_WORKSPACE_ID}
          />
        </Suspense>
      ) : (
        <MapFallback description={fallbackDescription} />
      )}

      {offLine.length > 0 ? (
        <div className={waiting ? 'invisible' : undefined}>
          <OffMapLine off={offLine} total={members.length} locale={locale} />
        </div>
      ) : null}

      <div id={switcherId} className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
        {visible.map((entry) => (
          <Button key={entry.key} type="button" variant={entry.key === definition.key ? 'default' : 'outline'} size="sm" className={PILL} onClick={() => onMapKeyChange(entry.key)}>
            {getLocalizedMapPreviewLabel(entry.key, locale)}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="w-full rounded-full sm:w-9"
          onClick={() => setExpanded(!expanded)}
          aria-controls={switcherId}
          aria-expanded={expanded}
          aria-label={expanded ? MAP_PREVIEW_MISC_COPY[locale].hideMapPreviewOptions : MAP_PREVIEW_MISC_COPY[locale].showMapPreviewOptions}
        >
          {expanded ? <Minus /> : <Plus />}
        </Button>
      </div>
    </div>
  )
}
