import { hslToHex } from '@/components/charts/components/chart-renderer/color-utils'
import { buildRenderKeys, colourByKey, noDataColorOf, FILL_OPACITY } from '@/features/map-viewer/map/map-viewer-layers'
import { modelColouringGroupWorkspace } from '@/features/map-viewer/model/map-viewer-model'
import { parseMapViewerOptions } from '@/features/map-viewer/model/map-viewer-options'
import { useMapViewerData } from '@/features/map-viewer/model/use-map-viewer-data'
import type { Boundary } from './map-boundaries'

// Only palette colours can reach SVG attributes. Never accept paint server URLs.
function paint(color: string) {
  const hex = hslToHex(color.trim())
  return /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(hex) ? hex : null
}

export function MapDrawing({ publicId, units, counties }: {
  readonly publicId: string
  readonly units: Boundary[]
  readonly counties: Boundary[]
}) {
  const model = useMapViewerData({ kind: 'public', publicId }, parseMapViewerOptions({}))
  if (model.status !== 'ready') return null
  const activeGroupWorkspace = modelColouringGroupWorkspace(model)
  const keys = buildRenderKeys(activeGroupWorkspace)
  const colors = colourByKey({ ...model, activeGroupWorkspace })
  const paths = new Map<string, string[]>()
  let matched = false
  for (const { code, path } of units) {
    const color = colors.get(keys.size ? keys.get(code) ?? '' : code)
    if (color) matched = true
    const fill = paint(color ?? noDataColorOf(model.bins))
    if (!fill) return null
    if (!paths.has(fill)) paths.set(fill, [])
    paths.get(fill)!.push(path)
  }
  if (!matched) return null
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="687" height="516" viewBox="0 0 687 516">
      <g opacity={FILL_OPACITY} stroke="#ffffff" strokeWidth="0.35" fillRule="evenodd">
        {Array.from(paths, ([fill, parts]) => <path key={fill} fill={fill} d={parts.join('')} />)}
      </g>
      <path d={counties.map(item => item.path).join('')} stroke="#415271" strokeWidth="0.75" fill="none" strokeLinejoin="round" />
    </svg>
  )
}
