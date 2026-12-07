/**
 * MapLibre makes its credits compact, an (i) button, in a frame up to 640 px wide, but opens them as it does, so on a
 * phone they cover the map's bottom in two lines until the first drag. This closes them each time they become compact
 * (the map's first load, a frame narrowed past 640 px); the (i) button opens them. Credits the reader opened stay open
 * while the frame stays narrow. Returns whether they are compact now, to pass back as `wasCompact` next time.
 */
export function collapseNewCompactAttribution({ root, wasCompact }: { readonly root: ParentNode; readonly wasCompact: boolean }): boolean {
  const credits = root.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
  if (credits && !wasCompact) credits.classList.remove('maplibregl-compact-show')
  return credits !== null
}
