export const percent = (x: number, places = 1) => x.toFixed(places).replace('.', ',') + '%'
export const cssPct = (n: number, decimals = 3) => n.toFixed(decimals) + '%'

export function playUrl(base: string, id: string) {
  return base + (base.includes('?') ? '&' : '?') + 'loc=' + encodeURIComponent(id)
}
