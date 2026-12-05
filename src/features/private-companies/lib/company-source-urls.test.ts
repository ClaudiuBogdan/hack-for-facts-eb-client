import { describe, expect, it } from 'vitest'
import { isAnafWebServiceUrl } from './company-source-urls'

// Owner, 5 December 2026: ANAF's web service answers the API, not readers — the client links no address on it.
describe('isAnafWebServiceUrl', () => {
  it('knows the service by its host, however a link would spell it', () => {
    for (const url of [
      'https://webservicesp.anaf.ro/bilant?an=2025&cui=14399840',
      'https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva',
      'http://WEBSERVICESP.ANAF.RO/bilant',
      '//webservicesp.anaf.ro/bilant',
      'https:webservicesp.anaf.ro/bilant',
      'webservicesp.anaf.ro/bilant',
      'https://webservicesp.anaf.ro./bilant',
      'https://webservicesp%2Eanaf.ro/bilant',
      ' https://webservicesp.anaf.ro:443/bilant ',
    ]) {
      expect(isAnafWebServiceUrl(url), url).toBe(true)
    }
  })

  it('leaves every other address alone, ANAF’s own documents and site included', () => {
    for (const url of [
      'https://data.gov.ro/dataset/x/resource/y/download/web_bl_bs_sl_an2011.txt',
      'https://static.anaf.ro/static/10/Anaf/Informatii_R/doc_WS_Bilant_V1.txt',
      'https://www.anaf.ro/',
      'https://example.org/?next=webservicesp',
      null,
      undefined,
      '',
    ]) {
      expect(isAnafWebServiceUrl(url), String(url)).toBe(false)
    }
  })
})
