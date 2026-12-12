import '@/lib/install-url-state-codec'
import { describe, expect, it } from 'vitest'
import { stringifyAppSearch } from './router-search-codec'
import { shareableUrl } from './shareable-url'

/**
 * A link to share is the page's address with its big values compressed (src/lib/compressed-search.ts), whether it
 * is copied as it is (no account) or kept behind a short link (signed in).
 */
const chart = {
  id: '2e954269',
  title: 'Cheltuieli',
  series: Array.from({ length: 11 }, (_, index) => ({ id: `s${index}`, filter: { entity_cuis: Array.from({ length: 100 }, (_, n) => String(4266669 + n)) } })),
  annotations: [],
}

describe('a shareable link', () => {
  it('compresses a chart still written as JSON in the address', () => {
    const long = `https://transparenta.eu/charts/2e954269?chart=${encodeURIComponent(JSON.stringify(chart))}&view=overview`
    const short = shareableUrl(long)
    expect(short.length).toBeLessThan(long.length / 5)
    expect(new URL(short).searchParams.get('chart')).toBeNull()
    expect(new URL(short).searchParams.get('z')).toMatch(/^v1\./)
    expect(short.startsWith('https://transparenta.eu/charts/2e954269?')).toBe(true)
  })

  it('keeps an address that is already compressed as it is', () => {
    const address = `https://transparenta.eu/charts/2e954269${stringifyAppSearch({ chart, view: 'overview' })}`
    expect(shareableUrl(address)).toBe(address)
  })

  it('keeps every other address exactly as it is, hash included', () => {
    for (const address of [
      'https://transparenta.eu/entities/4305857?year=2025&lang=ro#cheltuieli',
      'https://transparenta.eu/?q=Ia%C8%99i+Nord',
      'https://transparenta.eu/entity-analytics?chart=%7B%22title%22%3A%22bar%22%7D&z=compact&tag=a&tag=b',
      'not a url',
    ]) {
      expect(shareableUrl(address)).toBe(address)
    }
  })
})
