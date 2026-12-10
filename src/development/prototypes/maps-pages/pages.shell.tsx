import { useEffect, useRef } from 'react'
import { useLocation } from '@tanstack/react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { flushHeldDeletes } from './pages.held-delete'
import { Hub } from './pages.hub'
import { MapEditorScreen, MissingScene } from './pages.map'
import { SwitchBar, isOn, useProtoSearch, type Screen as ScreenKey } from './pages.nav'
import { SeriesScreen } from './pages.series'
import { StoreProvider, useStore } from './pages.store'

const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

const HUB_SCREENS: readonly ScreenKey[] = ['maps', 'series']

export function MapsPages() {
  const { search, screen } = useProtoSearch()
  const framed = isOn(search.cadru)
  const phone = isOn(search.telefon) && !framed

  // Decision 2: held deletes go at once when the page is left, by closing the tab or by moving off the hub.
  useEffect(() => {
    window.addEventListener('pagehide', flushHeldDeletes)
    return () => window.removeEventListener('pagehide', flushHeldDeletes)
  }, [])
  const previousScreen = useRef(screen)
  useEffect(() => {
    if (screen === previousScreen.current) return
    previousScreen.current = screen
    if (!HUB_SCREENS.includes(screen)) flushHeldDeletes()
  }, [screen])

  return (
    <StoreProvider>
      <TooltipProvider delayDuration={300}>
        <div data-dev-marker={PROTOTYPE_MARKER}>
          {framed ? null : <Switch />}
          {phone ? <PhoneFrame /> : <Screen />}
        </div>
      </TooltipProvider>
    </StoreProvider>
  )
}

function Switch() {
  const store = useStore()
  return <SwitchBar onReset={store.reset} />
}

/** From A: the same address in a 360 × 780 frame, so the breakpoints, the portals and the touch sizes are the phone's own. */
function PhoneFrame() {
  const location = useLocation()
  const params = new URLSearchParams(location.searchStr)
  params.delete('telefon')
  params.set('cadru', '1')
  return (
    <div className="flex justify-center bg-muted/40 py-6">
      <iframe title="Telefon, 360 × 780" src={`${location.pathname}?${params.toString()}`} width={360} height={780} className="rounded-lg border bg-background" />
    </div>
  )
}

function Screen() {
  const { screen } = useProtoSearch()
  switch (screen) {
    case 'maps':
      return <Hub tab="maps" />
    case 'series':
      return <Hub tab="series" />
    case 'series-new':
      return <SeriesScreen mode="new" />
    case 'series-edit':
      return <SeriesScreen mode="edit" />
    case 'map':
      return <MapEditorScreen />
    case 'map-missing':
      return <MissingScene kind="map" />
    case 'series-missing':
      return <MissingScene kind="series" />
  }
}
