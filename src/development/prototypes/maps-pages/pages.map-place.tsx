import { useEffect, useRef } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { EditorState } from './pages.map-state'
import { IconAction } from './pages.parts'

/**
 * The place details (today's „UAT selectat” panel, on the map's right), redesigned (iteration 10). Today it opens with
 * identifiers, uses tracked capitals for every label, says „Inspectează valorile live…” and ends on an empty „Detalii
 * profil”. Here the value comes first:
 *
 * - the place's name and county;
 * - the series on the map, large, and its group's value under it;
 * - the other series that are on, one line each, name and value;
 * - the group it belongs to, members in plain words;
 * - profile details only when there are some;
 * - SIRUTA and CUI in one quiet line; the name links to the UAT page (new tab), „Deschide pagina UAT-ului” at the foot too.
 *
 * Wide screens: a column inside the map area (the bar stays visible). Phone: a sheet from the bottom, above the dock.
 *
 * Closing (owner, 9 Dec): a click anywhere outside the panel closes it, unless it lands on another UAT on the map,
 * which replaces it. ✕ and Esc close it too. Menus and dialogs opened from inside it do not count as outside.
 */

interface PlaceValue {
  readonly seriesId: string
  readonly place: string
  readonly group: string | null
}

export type PlaceId = 'cluj' | 'floresti'

interface Place {
  readonly name: string
  readonly county: string
  /** Only what the API has for the place is shown: no row for a missing one. */
  readonly ids: string | null
  readonly cui: string | null
  readonly website: string | null
  readonly values: readonly PlaceValue[]
}

const GROUP = { title: 'Cluj-Napoca și vecinii', space: 'Zone metropolitane', members: ['Cluj-Napoca', 'Florești', 'Apahida', 'Baciu'] } as const

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  cluj: {
    name: 'Municipiul Cluj-Napoca',
    county: 'Județul Cluj',
    ids: 'SIRUTA 54975 · CUI 4305857',
    cui: '4305857',
    website: 'primariaclujnapoca.ro',
    values: [
      { seriesId: 'e-plati', place: '4.812 lei/locuitor', group: '4.135 lei/locuitor' },
      { seriesId: 'e-biblioteci', place: '3,1', group: '2,4' },
      { seriesId: 'e-populatie', place: '286.598 persoane', group: '411.379 persoane' },
    ],
  },
  floresti: {
    name: 'Comuna Florești',
    county: 'Județul Cluj',
    ids: null,
    cui: null,
    website: null,
    values: [
      { seriesId: 'e-plati', place: '2.207 lei/locuitor', group: '4.135 lei/locuitor' },
      { seriesId: 'e-biblioteci', place: '0,6', group: '2,4' },
      { seriesId: 'e-populatie', place: '52.735 persoane', group: '411.379 persoane' },
    ],
  },
}

export function PlacePanel({ placeId, state, onClose }: Readonly<{ placeId: PlaceId; state: EditorState; onClose: () => void }>) {
  const place = PLACES[placeId]
  const panelRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (panelRef.current?.contains(target)) return
      // Another UAT replaces the panel (its own click handler does that); a menu, popover or dialog is not „outside”.
      if (target.closest('[data-uat], [data-radix-popper-content-wrapper], [role="dialog"], [role="alertdialog"]')) return
      closeRef.current()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"], [role="menu"]')) closeRef.current()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])
  const groupOn = state.activeGroupId === 'g-metro' && state.boundaries === 'UAT'
  const shown = state.series.filter((series) => series.enabled)
  const main = shown.find((series) => series.id === state.activeSeriesId) ?? shown[0]
  const others = shown.filter((series) => series !== main)
  const valueOf = (seriesId: string) => place.values.find((value) => value.seriesId === seriesId)

  return (
    <section
      ref={panelRef}
      aria-labelledby="maps-place-name"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 flex max-h-[70dvh] flex-col rounded-t-xl border-t bg-background text-left text-sm text-foreground shadow-lg',
        'lg:absolute lg:inset-y-0 lg:right-0 lg:left-auto lg:max-h-none lg:w-[360px] lg:rounded-none lg:border-t-0 lg:border-l lg:shadow-sm',
      )}
    >
      <header className="flex items-start gap-2 border-b px-5 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 id="maps-place-name" className="text-lg leading-tight font-semibold">
            {place.cui ? (
              // The UAT's page, from its name (owner, 9 Dec): a new tab, so an unsaved map stays open here.
              <a
                href={`/entities/${place.cui}`}
                target="_blank"
                rel="noreferrer"
                className="group/name inline-flex items-baseline gap-1.5 rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {place.name}
                <ExternalLink className="size-3.5 shrink-0 self-center text-muted-foreground group-hover/name:text-foreground" aria-hidden="true" />
                <span className="sr-only">(pagina UAT-ului, se deschide într-o filă nouă)</span>
              </a>
            ) : (
              place.name
            )}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{place.county}</p>
        </div>
        <IconAction label="Închide detaliile locului" tooltip="Închide" className="-mt-1 -mr-2" onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </IconAction>
      </header>

      <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-4 text-left">
        {main ? (
          <div>
            <p className="text-sm text-muted-foreground">{main.title}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{valueOf(main.id)?.place ?? '—'}</p>
            {groupOn ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Grupul „{GROUP.title}”: <span className="text-foreground tabular-nums">{valueOf(main.id)?.group ?? '—'}</span>
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Pornește o serie din panou ca să vezi valorile locului.</p>
        )}

        {others.length > 0 ? (
          <dl className="grid gap-2 border-t pt-4 text-sm">
            {others.map((series) => (
              <div key={series.id} className="flex items-baseline justify-between gap-4">
                <dt className="min-w-0 text-muted-foreground">{series.title}</dt>
                <dd className="shrink-0 tabular-nums">{valueOf(series.id)?.place ?? '—'}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {groupOn ? (
          <div className="border-t pt-4 text-sm">
            <p>
              În grupul <span className="font-medium">„{GROUP.title}”</span>
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {GROUP.space} · {GROUP.members.join(', ')}
            </p>
          </div>
        ) : null}

        {place.website ? (
          <dl className="grid gap-2 border-t pt-4 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted-foreground">Site</dt>
              <dd className="min-w-0 truncate">
                <a href={`https://${place.website}`} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  {place.website}
                </a>
              </dd>
            </div>
          </dl>
        ) : null}

        {place.ids ? <p className="text-xs text-muted-foreground tabular-nums">{place.ids}</p> : null}
      </div>

      {place.cui ? (
        <footer className="border-t px-5 py-3">
          <Button asChild variant="outline" className="h-11 w-full sm:h-9">
            <a href={`/entities/${place.cui}`} target="_blank" rel="noreferrer">
              Deschide pagina UAT-ului
            </a>
          </Button>
        </footer>
      ) : null}
    </section>
  )
}
