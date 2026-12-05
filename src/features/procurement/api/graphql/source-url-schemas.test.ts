import { describe, expect, it } from 'vitest'
import type { z } from 'zod'
import { OUTSIDE_API_URLS } from '@/test/outside-api-urls'
import { contractAwardResponseSchema } from './procurement-contract-award-queries'
import { contractPageSchema } from './procurement-contract-queries'
import { rawDaPurchaseSchema } from './procurement-da-release-queries'
import { procedurePageSchema } from './procurement-procedure-queries'
import { rawContractSchema, rawDaDetailSchema, rawDaItemSchema, rawDirectAcquisitionSchema, rawModificationSchema, rawProcedureSchema } from './procurement-queries'

type Walkable = z.ZodType & { readonly shape?: Record<string, z.ZodType>; unwrap?: () => z.ZodType }

/** The schema of one field, through the objects and the nullable / optional wrappers on the way. */
function field(schema: z.ZodType, path: readonly string[]): z.ZodType {
  let node = schema as Walkable
  for (const key of path) {
    while (!node.shape && node.unwrap) node = node.unwrap() as Walkable
    const next = node.shape?.[key]
    if (!next) throw new Error(`no field ${key}`)
    node = next as Walkable
  }
  return node
}

/**
 * Owner, 5 Dec 2026: an outside API's address never reaches the page — not as a link, and not in the query cache the
 * server-rendered HTML carries. Every procurement source address is cleaned where the response is parsed.
 */
const SOURCE_FIELDS: ReadonlyArray<readonly [string, z.ZodType, readonly string[]]> = [
  ['DA release purchase', rawDaPurchaseSchema, ['sourceUrl']],
  ['contract page', contractPageSchema, ['procurementContract', 'contract', 'sourceUrl']],
  ['contract page title', contractPageSchema, ['procurementContract', 'contract', 'displayTitle', 'sourceUrl']],
  ['contract award', contractAwardResponseSchema, ['award', 'record', 'sourceUrl']],
  ['procedure page', procedurePageSchema, ['procurementProcedure', 'procedure', 'sourceUrl']],
  ['procedure row', rawProcedureSchema, ['sourceUrl']],
  ['contract row', rawContractSchema, ['sourceUrl']],
  ['contract row title', rawContractSchema, ['displayTitle', 'sourceUrl']],
  ['direct acquisition row', rawDirectAcquisitionSchema, ['sourceUrl']],
  ['modification', rawModificationSchema, ['sourceUrl']],
  ['DA item', rawDaItemSchema, ['sourceUrl']],
  ['DA detail', rawDaDetailSchema, ['sourceUrl']],
  ['contract page SEAP page', contractPageSchema, ['procurementContract', 'contract', 'elicitatiePage', 'url']],
  ['procedure page SEAP page', procedurePageSchema, ['procurementProcedure', 'procedure', 'elicitatiePage', 'url']],
]

describe('procurement response schemas: source addresses as the page may show them', () => {
  it.each(SOURCE_FIELDS)('%s: an api-pub read with a page becomes that page; any other API becomes null', (_name, schema, path) => {
    const sourceUrl = field(schema, path)
    expect(sourceUrl.parse('https://e-licitatie.ro/api-pub/PublicDirectAcquisition/getView/119138224')).toBe(
      'https://e-licitatie.ro/pub/direct-acquisition/view/119138224',
    )
    for (const url of OUTSIDE_API_URLS) expect(sourceUrl.parse(url)).toBeNull()
    expect(sourceUrl.parse('https://ted.europa.eu/ro/notice/-/detail/123-2025')).toBe('https://ted.europa.eu/ro/notice/-/detail/123-2025')
  })
})
