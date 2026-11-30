import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { decodeUrlState, encodeUrlState, isUrlStateToken } from './url-state-codec'

/**
 * A JSON value for an address, as raw DEFLATE in base64url behind a version prefix. The case that needs it: a chart
 * travels in its page's address, and as JSON „Vezi graficul” on /entity-analytics with 100 entities made a 28 KB
 * address that the server refused (431 past 16 KiB of request headers) on any reload.
 */

/** What /entity-analytics builds for 100 entities: 11 series, each repeating the page's whole filter. */
function entityAnalyticsChart() {
  const entity_cuis = Array.from({ length: 100 }, (_, index) => String(4266669 + index * 7919))
  return {
    id: '2e954269',
    title: 'Trend for Cheltuieli — Primăria Municipiului București, Iași și Țăndărei',
    config: { chartType: 'line', color: '#000000', showLegend: true, showGridLines: true, showTooltip: true, showDiffControl: true, editAnnotations: false, showAnnotations: false },
    series: Array.from({ length: 11 }, (_, index) => ({
      id: `${50 + index}-2e954269`,
      type: 'line-items-aggregated-yearly',
      label: `Capitolul ${50 + index}: învățământ, sănătate`,
      filter: {
        report_period: { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } },
        account_category: 'ch',
        report_type: 'Executie bugetara agregata la nivel de ordonator principal',
        entity_cuis,
        functional_prefixes: [String(50 + index)],
        normalization: 'total',
        currency: 'RON',
        inflation_adjusted: false,
      },
      enabled: true,
      config: { color: '#0062ff', showDataLabels: false },
      unit: 'RON',
      createdAt: '2026-11-30T12:00:00.000Z',
      updatedAt: '2026-11-30T12:00:00.000Z',
    })),
    annotations: [],
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-11-30T12:00:00.000Z',
  }
}

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

describe('the address state codec', () => {
  it('gives back the chart it was given, Romanian letters included', () => {
    const chart = entityAnalyticsChart()
    expect(decodeUrlState(encodeUrlState(chart))).toEqual(chart)
  })

  it('writes a versioned token of address-safe characters only', () => {
    const token = encodeUrlState(entityAnalyticsChart())
    expect(token).toMatch(/^v1\.[A-Za-z0-9_-]+$/)
    expect(isUrlStateToken(token)).toBe(true)
    expect(isUrlStateToken('{"id":"x"}')).toBe(false)
  })

  it('takes any JSON value, not only a chart', () => {
    for (const value of [{ filter: { entity_cuis: ['4305857'] } }, ['a', 'ă'], 'Iași', 42, null]) expect(decodeUrlState(encodeUrlState(value))).toEqual(value)
  })

  it('turns the 28 KB address of the 100-entity chart into a token of under 2,500 characters', () => {
    const chart = entityAnalyticsChart()
    expect(encodeURIComponent(JSON.stringify(chart)).length).toBeGreaterThan(25_000)
    expect(encodeUrlState(chart).length).toBeLessThan(2_500)
  })

  it('is plain raw DEFLATE: it reads what the platform writes, and the platform reads what it writes', () => {
    const chart = entityAnalyticsChart()
    // node:zlib's raw DEFLATE is the format of the browser's CompressionStream('deflate-raw').
    const fromPlatform = `v1.${base64url(deflateRawSync(Buffer.from(JSON.stringify(chart))))}`
    expect(decodeUrlState(fromPlatform)).toEqual(chart)
    const ours = encodeUrlState(chart).slice('v1.'.length).replace(/-/g, '+').replace(/_/g, '/')
    expect(JSON.parse(inflateRawSync(Buffer.from(ours, 'base64')).toString('utf8'))).toEqual(chart)
  })

  it('refuses a token of another version, with characters outside base64url, or of an impossible length', () => {
    const token = encodeUrlState(entityAnalyticsChart())
    expect(() => decodeUrlState(`v2.${token.slice(3)}`)).toThrow()
    expect(() => decodeUrlState(token.slice(3))).toThrow()
    expect(() => decodeUrlState(`${token}+`)).toThrow()
    expect(() => decodeUrlState('v1.')).toThrow()
    expect(() => decodeUrlState('v1.A')).toThrow()
  })

  it('refuses a cut-off token, as a link pasted short would be', () => {
    const token = encodeUrlState(entityAnalyticsChart())
    expect(() => decodeUrlState(token.slice(0, Math.floor(token.length / 2)))).toThrow()
  })

  it('refuses compressed bytes that are not UTF-8 JSON', () => {
    expect(() => decodeUrlState(`v1.${base64url(deflateRawSync(Buffer.from('{not json')))}`)).toThrow()
    // A byte that is not UTF-8 inside a JSON string: without a strict decoder it would read as a replacement character.
    expect(() => decodeUrlState(`v1.${base64url(deflateRawSync(Buffer.from([0x22, 0xff, 0x22])))}`)).toThrow()
  })

  it('refuses to write what it would refuse to read: a value past 1 MiB of JSON', () => {
    expect(() => encodeUrlState({ description: 'a'.repeat(1024 * 1024) })).toThrow(/1 MiB/)
  })

  it('stops a token that would expand past 1 MiB instead of building it in memory', () => {
    const bomb = `v1.${base64url(deflateRawSync(Buffer.from(`"${'a'.repeat(4 * 1024 * 1024)}"`)))}`
    expect(bomb.length).toBeLessThan(10_000)
    expect(() => decodeUrlState(bomb)).toThrow(/1 MiB/)
  })
})
