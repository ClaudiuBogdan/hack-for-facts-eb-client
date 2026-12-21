import type { Page } from './links'

export const kinds = { studiu: 'article', vizual: 'visuals', play: 'play', demografie: 'demography', metoda: 'methodology', erata: 'editions' } as const

// These keys are part of the reviewed source snapshot. Resolve them at the rendering boundary.
export function referenceUrl(ref: string, url: (page: Page, id?: string) => string) {
  if (ref === '?v=play') return url('play')
  if (ref === '?v=vizual') return url('vizual')
  if (ref === '?v=demografie' || ref.startsWith('?v=demografie#')) return url('demografie', ref.split('#')[1])
  if (ref.startsWith('?v=metoda#')) return url('metoda', ref.slice(10))
  if (ref.startsWith('?v=studiu#')) return url('studiu', ref.slice(10))
  if (ref.startsWith('?v=vizual#')) return url('vizual', ref.slice(10))
  return ref
}
