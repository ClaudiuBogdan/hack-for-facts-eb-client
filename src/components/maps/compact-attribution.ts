/**
 * MapLibre makes its credits compact, an (i) button, in a frame up to 640 px wide, but opens them as it does, so on a
 * phone they cover the map's bottom in two lines until the first drag. This folds them each time they become compact:
 * as soon as the map is made (its options give the credits, so they are there by then), and when a resize narrows its
 * frame past 640 px. The (i) button opens them, and credits the reader opened stay open while the frame stays narrow.
 */
export function foldCompactAttribution(map: { on(type: 'resize', listener: () => void): unknown }, root: ParentNode): void {
  let wasCompact = false
  const fold = () => {
    const credits = root.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
    if (credits && !wasCompact) credits.classList.remove('maplibregl-compact-show')
    wasCompact = credits !== null
  }
  fold()
  map.on('resize', fold)
}
