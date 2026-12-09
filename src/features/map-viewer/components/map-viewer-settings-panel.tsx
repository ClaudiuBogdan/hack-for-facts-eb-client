import { forwardRef, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import { plural, t } from '@lingui/core/macro'
import { Check, ChevronRight, Info, SlidersHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { MapViewerDisplay } from '../map/map-viewer-layers'
import type { MapViewerModel } from '../model/map-viewer-model'
import { seriesPeriodText } from '../model/map-viewer-series-period'

/**
 * The map's settings (owner rounds 5 and 6): the series to show, the group set drawn and what is drawn of it, and the
 * way to „About this map". From `md` a panel on the map's right side, opened by a button beside Map | Table; on a
 * phone the same settings sit in the options sheet.
 *
 * - The panel is not modal: the map stays usable beside it. It takes the focus when it opens (its heading), Esc while
 *   the focus is inside it and its close button (the panel's only ✕) close it, and the focus then goes back to the
 *   button that opened it.
 * - The selection, while there is one, leads the panel with no label; the details' „Deselect" ends it.
 * - The About row bleeds its padding past the content's edge (`-mx-3`), so its icon lines up with the section labels
 *   while its hover ground reaches the sides.
 * - The series are the main control: a quiet radio list (the owner's choice in round 7), each option with its period,
 *   unit and whether it is drawn per UAT or per group (the list mixes both). Past 8, a search box above.
 * - Groups: the set the map was saved with, as a fact (its name and how many groups), and the outlines and names
 *   switches. The map's other sets are not listed: switching sets needs other values from the server (the set is part
 *   of the values' request) and is a separate owner decision.
 * - Everything comes from the model: no series, set or period is made up.
 */

/** Past this many series, a search box above the list (DESIGN.md's filter-panel rule). */
const SERIES_WITHOUT_SEARCH = 8

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('ro-RO')

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  )
}

function SwitchRow({ label, checked, onChange }: Readonly<{ label: string; checked: boolean; onChange: (checked: boolean) => void }>) {
  const id = useId()
  return (
    <div className="flex min-h-10 items-center justify-between gap-3">
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

const FOCUS_RING = 'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'

/** The arrow keys' step: down and right to the next option, up and left to the previous. */
const ARROW_STEP: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

/**
 * The series, the owner's quiet list (round 7, look A): hairlines between rows, no ground, no dot; the active row's label
 * in full colour and a check. The meta line ends with the scope: „2025 · RON · per UAT".
 *
 * One Radix radio group (one tab stop, `aria-checked`), but the arrow keys are handled here: Radix moves the focus on a
 * timer after the key goes down and makes the choice only if the key is still held then, so a quick press (a script's,
 * or a fast typist's) moved the focus without the choice. Here an arrow moves both at once, and wraps at the ends.
 */
function SeriesList({ model, onSeriesChange }: Readonly<{ model: MapViewerModel; onSeriesChange: (seriesId: string) => void }>) {
  const [query, setQuery] = useState('')
  const searchable = model.series.length > SERIES_WITHOUT_SEARCH
  const wanted = fold(query.trim())
  const shown = searchable && wanted ? model.series.filter((series) => fold(series.label).includes(wanted)) : model.series
  const domains = model.tableData.domainsBySeriesId
  const metaOf = (seriesId: string, unit: string | undefined) => {
    const domain = domains.get(seriesId)?.type
    const scope = domain === 'uat' ? t`per UAT` : domain === 'group' ? t`per group` : undefined
    return [seriesPeriodText(seriesId, model.mapState.series), unit?.trim(), scope].filter(Boolean).join(' · ')
  }
  const onArrow = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = ARROW_STEP[event.key]
    if (step === undefined) return
    const options = [...(event.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])]
    const next = options[(options.indexOf(event.currentTarget) + step + options.length) % options.length]
    const nextId = next ? shown[options.indexOf(next)]?.id : undefined
    if (!next || !nextId) return
    // Handled: Radix's own (timed) arrow handling is skipped.
    event.preventDefault()
    next.focus()
    onSeriesChange(nextId)
  }

  const list = (
    <RadioGroupPrimitive.Root value={model.activeSeriesId ?? ''} onValueChange={onSeriesChange} aria-label={t`Data series`} className="divide-y">
      {shown.map((series) => {
        const on = series.id === model.activeSeriesId
        const meta = metaOf(series.id, series.unit)
        return (
          <RadioGroupPrimitive.Item
            key={series.id}
            value={series.id}
            onKeyDown={onArrow}
            className={cn('group flex min-h-11 w-full items-center gap-3 rounded-sm py-2.5 text-left', FOCUS_RING)}
          >
            <span className="min-w-0 flex-1">
              <span className={cn('block text-sm break-words', on ? 'font-medium text-foreground' : 'text-muted-foreground group-hover:text-foreground')}>{series.label}</span>
              {meta ? <span className="block text-xs text-muted-foreground/80 tabular-nums">{meta}</span> : null}
            </span>
            {on ? <Check className="size-4 shrink-0 text-foreground" aria-hidden="true" /> : null}
          </RadioGroupPrimitive.Item>
        )
      })}
    </RadioGroupPrimitive.Root>
  )
  if (!searchable) return list
  return (
    <div className="space-y-2">
      {/* 16 px on a phone: a smaller field makes iOS zoom the page when it takes the focus. */}
      <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t`Search`} placeholder={t`Search`} className="h-9 text-base sm:text-sm" />
      {/* Out and in by 4 px: the scroll box would otherwise clip the focus ring at the sides. */}
      <div className="-mx-1 max-h-80 overflow-y-auto overscroll-contain px-1 py-1">
        {list}
        {shown.length === 0 ? <p className="py-2 text-sm text-muted-foreground">{t`No results`}</p> : null}
      </div>
    </div>
  )
}

export interface MapViewerSettingsProps {
  readonly model: MapViewerModel
  readonly display: MapViewerDisplay
  readonly onSeriesChange: (seriesId: string) => void
  readonly onDisplayChange: (display: MapViewerDisplay) => void
  /** Opens „About this map"; left out, no About row (the phone's sheet shows the description itself). */
  readonly onAbout?: (opener: HTMLElement) => void
  /** The page's own rows (copy the link, an editable copy), above „About this map" and in its style. */
  readonly actions?: ReactNode
}

/** The settings themselves: the panel's body, and part of the phone's sheet. */
export function MapViewerSettings({ model, display, onSeriesChange, onDisplayChange, onAbout, actions }: Readonly<MapViewerSettingsProps>) {
  const hasSets = model.mapState.groupWorkspaces.length > 0
  const workspace = model.activeGroupWorkspace
  const groupCount = workspace?.groups.length ?? 0
  return (
    <div className="space-y-7">
      {model.series.length > 0 ? (
        <Section title={t`Data series`}>
          <SeriesList model={model} onSeriesChange={onSeriesChange} />
        </Section>
      ) : null}

      <Section title={hasSets ? t`Groups` : t`On the map`}>
        {hasSets ? (
          <div className="mb-2">
            {workspace ? (
              <>
                <p className="text-sm font-medium break-words">{workspace.label || workspace.id}</p>
                <p className="text-xs text-muted-foreground tabular-nums">{plural(groupCount, { one: '# group', other: '# groups' })}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t`No groups`}</p>
            )}
          </div>
        ) : null}
        {workspace ? <SwitchRow label={t`Outlines`} checked={display.outlines} onChange={(outlines) => onDisplayChange({ ...display, outlines })} /> : null}
        <SwitchRow label={t`Names on the map`} checked={display.labels} onChange={(labels) => onDisplayChange({ ...display, labels })} />
      </Section>

      {onAbout || actions ? (
        <div className="border-t pt-3">
          {actions}
          {onAbout ? (
            <div className="-mx-3">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(event) => onAbout(event.currentTarget)}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Info className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 flex-1">{t`About this map`}</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** The button beside Map | Table: floating on the map like the switch, it opens and closes the panel. */
export const MapViewerSettingsButton = forwardRef<HTMLButtonElement, Readonly<{ open: boolean; panelId: string; onToggle: () => void; className?: string }>>(
  function MapViewerSettingsButton({ open, panelId, onToggle, className }, ref) {
    return (
      <Button
        ref={ref}
        type="button"
        variant="outline"
        size="icon"
        aria-label={t`Map settings`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className={cn(
          'size-8 rounded-none border-border bg-background shadow-sm hover:bg-background hover:text-foreground',
          open ? 'bg-foreground text-background hover:bg-foreground hover:text-background' : 'text-muted-foreground',
          className,
        )}
      >
        <SlidersHorizontal className="size-4" aria-hidden="true" />
      </Button>
    )
  },
)

export interface MapViewerSettingsPanelProps extends MapViewerSettingsProps {
  readonly id: string
  readonly onClose: () => void
  /** Where the focus goes back on close: the button that opened the panel. */
  readonly returnFocusTo?: RefObject<HTMLElement | null>
  /** The selection's details (`placement="inline"`): at the panel's top while it is open, so they never overlap it. */
  readonly selection?: ReactNode
}

/** The panel from `md`: the frame's full height on its right side, its own scroll, over the map (which does not move). */
export function MapViewerSettingsPanel({ id, onClose, returnFocusTo, selection, ...settings }: Readonly<MapViewerSettingsPanelProps>) {
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])
  const close = () => {
    onClose()
    returnFocusTo?.current?.focus()
  }
  return (
    <aside
      id={id}
      aria-labelledby={headingId}
      data-settings-panel=""
      onKeyDown={(event) => {
        // A layer opened inside the panel (the details' notes popover) takes its own Esc first, and marks it handled.
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.stopPropagation()
        close()
      }}
      className="flex h-full w-90 max-w-full flex-col border-l bg-background shadow-lg"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b py-2 pr-2 pl-4">
        <h2 ref={headingRef} id={headingId} tabIndex={-1} className="text-sm font-semibold outline-none">
          {t`Map settings`}
        </h2>
        <Button type="button" variant="ghost" size="icon" className="size-8" onClick={close} aria-label={t`Close`}>
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {/* pb-20: the last row scrolls clear of the app's Feedback button, which floats over the bottom right. */}
      <div data-settings-body="" className="min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-4 pt-4 pb-20">
        {selection ? (
          <div data-settings-selection="" className="border-b pb-5">
            {selection}
          </div>
        ) : null}
        <MapViewerSettings {...settings} />
      </div>
    </aside>
  )
}
