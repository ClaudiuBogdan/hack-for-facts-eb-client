let available = false

/** WebGL 2, which MapLibre 6 draws with. Without it, MapLibre hands back a half-built map that throws when removed. */
export function supportsWebGl2(): boolean {
  if (available) return true
  try {
    available = Boolean(document.createElement('canvas').getContext('webgl2'))
    return available
  } catch {
    return false
  }
}
