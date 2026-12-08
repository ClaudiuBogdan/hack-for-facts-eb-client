import { TooltipProvider } from '@/components/ui/tooltip'
import { Hub } from './pages.hub'
import { MapHeadScreen, MissingScene } from './pages.map'
import { SwitchBar, useProtoSearch } from './pages.nav'
import { SeriesScreen } from './pages.series'
import { StoreProvider, useStore } from './pages.store'

const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

export function MapsPagesC() {
  return (
    <StoreProvider>
      <TooltipProvider delayDuration={300}>
        <div data-dev-marker={PROTOTYPE_MARKER}>
          <Switch />
          <Screen />
        </div>
      </TooltipProvider>
    </StoreProvider>
  )
}

function Switch() {
  const store = useStore()
  return <SwitchBar onReset={store.reset} />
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
      return <MapHeadScreen />
    case 'map-missing':
      return <MissingScene kind="map" />
    case 'series-missing':
      return <MissingScene kind="series" />
  }
}
