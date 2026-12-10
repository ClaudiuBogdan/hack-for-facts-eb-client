import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'

/** „Toate seriile tale de date”, under the map's series and in the series dialog; the list then leads back to the map. */
export function MapEditorSeriesLink({ mapId }: Readonly<{ mapId?: string }>) {
  const lang = useMapsLangSearch()
  return (
    <Link
      to="/maps/datasets"
      search={mapId ? { from: mapId, ...lang } : lang}
      className="inline-flex min-h-11 w-fit items-center rounded-sm text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8 md:text-xs"
    >
      {t`All your data series`}
    </Link>
  )
}
