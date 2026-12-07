import { useEffect, type CSSProperties } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { mapViewerSettingsSearch, parseMapViewerDisplay, type MapViewerSettingsState } from '@/features/map-viewer/components/map-viewer-settings-search'
import type { MapViewerTitleLook } from '@/features/map-viewer/components/map-viewer-title-card'
import { parseMapViewerOptions } from '@/features/map-viewer/model/map-viewer-options'
import { cn } from '@/lib/utils'
import { PageShellA2 } from './viewer-look.a2'
import { PageShellA3 } from './viewer-look.a3'
import { EMBED_HEIGHT, MapViewerPrototypeShell } from './viewer-look.shell'

/** The published TEST map on the dev API: two group sets, three series, one grouped series. */
const TEST_MAP_ID = '73dyMJXG1FLg'
const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'
/** The embed variant alone, as the iframe page frames it. */
const BARE_EMBED_PATH = '/development/map-viewer/viewer-look?v=embed&bare=1'

// The router JSON-parses search values: `bare=1` arrives as a number, `bare=true` as a boolean.
const isOn = (value: unknown) => value === 1 || value === true || value === '1' || value === 'true'

export function VariantA() {
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <MapViewerPrototypeShell publicId={TEST_MAP_ID} mode="page" controls="head" details="side" />
    </div>
  )
}

/**
 * A map author's long description, for `&longdesc=1`: the TEST map's own is one line, too short to show the clamp.
 * Sample data in the author's language, not an interface text.
 */
const LONG_DESCRIPTION = `Harta arată cheltuielile primăriilor din zonele metropolitane, pe locuitor, în anul ales. Fiecare zonă adună primăriile membre care au raportat execuția bugetară; o primărie fără date nu este numărată ca zero.

## Cum se citește

- Culoarea unei zone vine din totalul membrilor ei împărțit la populația lor.
- Conturul gros desparte zonele; numele zonei stă deasupra conturului.
- Un clic pe o zonă îi arată membrii și câți dintre ei au date.

Valorile sunt nominale, în lei, fără ajustare la inflație. Populația este cea de la 1 ianuarie a anului, după INS.

Pentru metodă și surse, vezi [site-ul INS](https://insse.ro). Întrebările despre date le poți trimite echipei Transparenta.eu.`


/** The title look by `&card=`: 2 editorial (the owner's choice, the default), 1 refined. The router reads `card=1` as 1. */
function titleLookOf(value: unknown): MapViewerTitleLook {
  return String(value) === '1' ? 'refined' : 'editorial'
}

/**
 * The prototype's own bar for A3's title look (the harness's bar has no place for a prototype's options): a thin row
 * above the pane. Its height is part of `--viewer-top`.
 */
function TitleLookBar({ look }: Readonly<{ look: MapViewerTitleLook }>) {
  const options = [
    { card: 2, look: 'editorial', label: 'Card 2 · editorial' },
    { card: 1, look: 'refined', label: 'Card 1 · refined' },
  ] as const
  return (
    <div className="flex h-8 items-center gap-1.5 border-b px-3 text-xs">
      <span className="text-muted-foreground">Title</span>
      {options.map((option) => (
        <Link
          key={option.card}
          to="/development/$"
          params={{ _splat: 'map-viewer/viewer-look' }}
          search={(previous) => ({ ...previous, card: option.card })}
          className={cn('rounded border px-2 py-0.5', option.look === look ? 'bg-foreground text-background' : 'hover:bg-muted')}
        >
          {option.label}
        </Link>
      ))}
    </div>
  )
}

/**
 * The harness's own head and variant row above the pane (about 7rem with one variant shown; a constant, not measured),
 * and A3's title-look bar (2rem). The real page has no top bar.
 */
const HARNESS_TOP_A3: CSSProperties = { ['--viewer-top' as string]: '9rem' }

export function VariantA3() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const look = titleLookOf(search.card)
  // The settings panel's choices live in the address: `series` (read as the viewer's options read it), `outlines`, `labels`.
  const settings: MapViewerSettingsState = { seriesId: parseMapViewerOptions(search).seriesId, display: parseMapViewerDisplay(search) }
  const onSettingsChange = (next: MapViewerSettingsState) =>
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => ({ ...previous, ...mapViewerSettingsSearch(next) }),
      resetScroll: false,
      replace: true,
    })
  return (
    <div data-dev-marker={PROTOTYPE_MARKER} style={HARNESS_TOP_A3}>
      <TitleLookBar look={look} />
      <PageShellA3
        publicId={TEST_MAP_ID}
        description={isOn(search.longdesc) ? LONG_DESCRIPTION : undefined}
        titleLook={look}
        scrim={search.scrim === 'soft' ? 'soft' : 'strong'}
        dark={isOn(search.dark)}
        settings={settings}
        onSettingsChange={onSettingsChange}
      />
    </div>
  )
}

export function VariantA2() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <PageShellA2 publicId={TEST_MAP_ID} description={isOn(search.longdesc) ? LONG_DESCRIPTION : undefined} />
    </div>
  )
}

export function VariantB() {
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <MapViewerPrototypeShell publicId={TEST_MAP_ID} mode="page" controls="head" details="below" />
    </div>
  )
}

export function VariantC() {
  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <MapViewerPrototypeShell publicId={TEST_MAP_ID} mode="page" controls="float" details="side" />
    </div>
  )
}

/**
 * With `bare=1` the embed covers the whole window (the app's sidebar, header, footer, dock and the harness's own
 * head stay underneath, still loaded) and the document does not scroll: the iframe page's view of it. Its layer sits
 * above the dock and the feedback button (z-40) and under the portalled menus and the consent card (z-50).
 */
export function VariantEmbed() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const bare = isOn(search.bare)

  useEffect(() => {
    if (!bare) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
    }
  }, [bare])

  const embed = <MapViewerPrototypeShell publicId={TEST_MAP_ID} mode="embed" controls="head" details="link" options={{ title: true, description: false }} />
  if (bare) {
    return (
      <div data-dev-marker={PROTOTYPE_MARKER} className="fixed inset-0 z-45 overflow-hidden bg-background">
        {embed}
      </div>
    )
  }
  return (
    <div data-dev-marker={PROTOTYPE_MARKER} className="p-3">
      <div className="overflow-hidden rounded-md border">{embed}</div>
    </div>
  )
}

/** The embed in iframes, as another site would frame it: full width and a 360 px phone column, both 480 high. */
export function VariantIframe() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  // The page's language reaches the frame through its address, as the embed's will.
  const src = search.lang === 'en' ? `${BARE_EMBED_PATH}&lang=en` : BARE_EMBED_PATH
  return (
    <div data-dev-marker={PROTOTYPE_MARKER} className="space-y-6 p-4">
      <section className="space-y-1.5">
        <p className="text-xs text-muted-foreground">100 % × {EMBED_HEIGHT}</p>
        <div className="border">
          <iframe src={src} title="Embed, 100 % wide" width="100%" height={EMBED_HEIGHT} className="block w-full" />
        </div>
      </section>
      <section className="space-y-1.5">
        <p className="text-xs text-muted-foreground">360 × {EMBED_HEIGHT}</p>
        <div className="inline-block border">
          <iframe src={src} title="Embed, 360 px wide" width={360} height={EMBED_HEIGHT} className="block" />
        </div>
      </section>
    </div>
  )
}
