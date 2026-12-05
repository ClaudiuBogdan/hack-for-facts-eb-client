import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { OUTSIDE_API_URLS } from '@/test/outside-api-urls'
import { clientSourceUrl, isOutsideDataApiUrl, outsideSourceName } from './outside-source-url'
import { clientSourceUrlSchema } from './outside-source-url-schema'

/** Pages and documents the rule keeps as links. */
const PAGES_AND_DOCUMENTS = [
  'https://e-licitatie.ro/pub/notices/ca-notices/view-c/100245309',
  'http://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3',
  'http://statistici.insse.ro:8077/tempo-online/',
  'https://mfe.gov.ro/pnrr-dashboard',
  'https://data.gov.ro/dataset/achizitii-directe',
  'https://data.gov.ro/dataset/x/resource/y/download/achizitii-t2-2025.xlsx',
  'https://eur-lex.europa.eu/legal-content/RO/TXT/PDF/?uri=CELEX:32021R0241',
  'https://ted.europa.eu/ro/notice/-/detail/123-2025',
  'https://legislatie.just.ro/Public/DetaliiDocument/1',
  // A document stays a document wherever the publisher keeps it (Codex review, 5 Dec 2026).
  'https://publisher.example/rest/reports/2026.pdf',
  'https://example.gov.ro/api/files/raport-anual.pdf',
] as const

describe('isOutsideDataApiUrl', () => {
  it.each(OUTSIDE_API_URLS)('reads %s as an outside API', (url) => {
    expect(isOutsideDataApiUrl(url)).toBe(true)
  })

  it.each(PAGES_AND_DOCUMENTS)('reads %s as a page or document', (url) => {
    expect(isOutsideDataApiUrl(url)).toBe(false)
  })

  it('leaves our own JSON routes alone: they are not an outside source', () => {
    expect(isOutsideDataApiUrl('/ai/entities-parameters.json')).toBe(false)
    expect(isOutsideDataApiUrl('https://transparenta.eu/ai/entities-parameters.json')).toBe(false)
    expect(isOutsideDataApiUrl('https://dev-chronos.transparenta.eu/public-enterprises/authorities/1/portfolio.json')).toBe(false)
  })
})

describe('clientSourceUrl', () => {
  it('turns the two known e-licitatie api-pub shapes into their /pub/ page, whatever the spelling', () => {
    expect(clientSourceUrl('https://e-licitatie.ro/api-pub/PublicDirectAcquisition/getView/119138224')).toBe(
      'https://e-licitatie.ro/pub/direct-acquisition/view/119138224',
    )
    expect(clientSourceUrl('//www.e-licitatie.ro./api-pub/C_PUBLIC_CANotice/get/100245309')).toBe(
      'https://e-licitatie.ro/pub/notices/ca-notices/view-c/100245309',
    )
  })

  it.each(OUTSIDE_API_URLS)('gives no address for %s', (url) => {
    expect(clientSourceUrl(url)).toBeNull()
  })

  it.each(PAGES_AND_DOCUMENTS)('keeps %s', (url) => {
    expect(clientSourceUrl(url)).toBe(url)
  })

  it('gives no address, and never throws, for a malformed api-pub id: the record still loads with SEAP named', () => {
    expect(clientSourceUrl('https://e-licitatie.ro/api-pub/PublicDirectAcquisition/getView/%ZZ')).toBeNull()
  })

  it('gives no address for an empty value or a scheme that is not a web page', () => {
    expect(clientSourceUrl(null)).toBeNull()
    expect(clientSourceUrl('  ')).toBeNull()
    expect(clientSourceUrl('javascript:alert(1)')).toBeNull()
  })

  it('drops the address in the schema, before the data reaches the query cache', () => {
    const schema = z.object({ sourceUrl: clientSourceUrlSchema })
    expect(schema.parse({ sourceUrl: OUTSIDE_API_URLS[0] }).sourceUrl).toBeNull()
    expect(schema.parse({ sourceUrl: PAGES_AND_DOCUMENTS[0] }).sourceUrl).toBe(PAGES_AND_DOCUMENTS[0])
    expect(schema.parse({ sourceUrl: null }).sourceUrl).toBeNull()
  })
})

describe('outsideSourceName', () => {
  it('names the source by its site, for the text that replaces a link', () => {
    expect(outsideSourceName('https://sicap-prod.e-licitatie.ro/api-pub/x')).toBe('e-licitatie.ro')
    expect(outsideSourceName('//www.e-licitatie.ro./api-pub/x')).toBe('e-licitatie.ro')
    expect(outsideSourceName('https://proiecte.pnrr.gov.ro/api/x')).toBe('proiecte.pnrr.gov.ro')
    expect(outsideSourceName('not a url')).toBeNull()
  })
})
