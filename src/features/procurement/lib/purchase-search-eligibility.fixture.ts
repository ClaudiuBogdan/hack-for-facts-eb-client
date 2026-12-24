import { aroundOf, type DirectPurchase, type DpContext, type DpOther, type DpParty } from './direct-purchase-model'
import { directPurchase, dpContext, NAMES } from './direct-purchase.fixture'
import { mapReleasePurchase } from './direct-purchase-release'
import { rawReleaseDetail, rawReleaseItem, SERVED_TEXT, servedItemText } from './direct-purchase-release.fixture'
import type { PurchaseRender } from './purchase-search-eligibility'

/**
 * Renders of a direct purchase's page, as the search rule sees them: one it
 * opens, and that one with a single thing wrong, each of which closes it.
 * Test backing data only.
 */

/** The disclosure publication (D6) the renders are read under. */
export const DISCLOSURE_AS_OF = rawReleaseDetail().dataAsOf

/** A release purchase with its text served, cleared by the API. */
export function clearedPurchase(fields: Partial<DirectPurchase> = {}): DirectPurchase {
  const raw = rawReleaseDetail({ ...SERVED_TEXT, indexing: 'OPEN', indexingKey: 'release/rule-1' }, [rawReleaseItem(servedItemText('Item'))])
  const meta = { disclosureKey: DISCLOSURE_AS_OF }
  return { ...mapReleasePurchase({ ...raw, meta }, NAMES, DISCLOSURE_AS_OF), ...fields }
}

export function clearedNeighbour(fields: Partial<DpOther> = {}): DpOther {
  return { id: 'b'.repeat(64), code: 'DA37709622', title: 'Alte aranjamente', value: 900, date: '2025-06-20', done: true, inLei: true, titlePublic: true, searchClearedUnder: 'release/rule-1', ...fields }
}

/** The purchase's own row between two neighbours, as the page lists them; the own row carries no clearance. */
export function contextAround(purchase: DirectPurchase, newer: Partial<DpOther> = {}, fields: Partial<DpContext> = {}): DpContext {
  const older = clearedNeighbour({ id: 'c'.repeat(64), code: 'DA37709620', date: '2025-05-11' })
  return dpContext({ others: aroundOf(purchase, [clearedNeighbour(newer)], [older]), searchSnapshot: true, ...fields })
}

/** A render the rule opens; `purchase` changes the purchase and the context read for it. */
export function clearedRender(purchase: Partial<DirectPurchase> = {}, fields: Partial<PurchaseRender> = {}): PurchaseRender & { readonly siteUrl: string } {
  const read = clearedPurchase(purchase)
  return { id: read.id, purchase: read, context: contextAround(read), disclosure: `on:${clearedPurchase().dataAsOf}:d6:${DISCLOSURE_AS_OF}`, siteUrl: 'https://transparenta.eu', ...fields }
}

const whole = clearedPurchase()
const release = whole.dataAsOf
const supplier = (fields: Partial<DpParty>) => clearedRender({ supplier: { ...whole.supplier, ...fields } })
const authority = (fields: Partial<DpParty>) => clearedRender({ authority: { ...whole.authority, ...fields } })
const withheld = (field: 'title' | 'description' | 'lines') => clearedRender({ withheldText: { title: false, description: false, lines: false, [field]: true } })

/** The open render with one thing wrong. */
export const CLOSED_RENDERS: Readonly<Record<string, PurchaseRender>> = {
  // The reads.
  'nothing read (a client-side navigation)': { id: whole.id },
  'a read that failed': clearedRender({}, { recordUnread: true }),
  'the release switched off': clearedRender({}, { releaseOff: true }),
  'no such purchase': clearedRender({}, { purchase: null }),
  'another purchase’s address': clearedRender({}, { id: 'd'.repeat(64) }),
  'a partial purchase': clearedRender({ partial: true }),
  'the context not read': clearedRender({}, { context: undefined }),
  'a partial context': clearedRender({}, { context: contextAround(whole, {}, { partial: true }) }),
  // The publication.
  'an unknown publication': clearedRender({}, { disclosure: null }),
  'no publication said': clearedRender({}, { disclosure: undefined }),
  'a publication with the release off': clearedRender({}, { disclosure: `off:${release}:d6:${DISCLOSURE_AS_OF}` }),
  'D6 not enforced': clearedRender({}, { disclosure: `on:${release}:nod6:${DISCLOSURE_AS_OF}` }),
  'D6 under no known version': clearedRender({}, { disclosure: `on:${release}:d6:-` }),
  'different publications': clearedRender({}, { disclosure: `on:${release}:d6:2026-11-18T02:00:00.654321Z` }),
  'unknown timestamps': clearedRender({ dataAsOf: 'unknown' }, { disclosure: 'on:unknown:d6:unknown' }),
  'a release with no date': clearedRender({ dataAsOf: '-' }, { disclosure: `on:-:d6:${DISCLOSURE_AS_OF}` }),
  'data of an older release': clearedRender({ dataAsOf: '2026-11-17T03:10:00.123456Z' }),
  'data a microsecond off the release': clearedRender({ dataAsOf: '2026-11-18T03:10:00.123457Z' }),
  'data of no release': clearedRender({ dataAsOf: null }),
  // The API's clearance.
  'no clearance said': clearedRender({ searchClearedUnder: undefined }),
  'a neighbour under another rule': clearedRender({}, { context: contextAround(whole, { searchClearedUnder: 'release/rule-2' }) }),
  'a neighbour under a different exact key': clearedRender({}, { context: contextAround(whole, { searchClearedUnder: 'release/rule-1 ' }) }),
  'a purchase with a blank key': clearedRender({ searchClearedUnder: ' ' }),
  'a neighbour with no clearance said': clearedRender({}, { context: contextAround(whole, { searchClearedUnder: undefined }) }),
  'a neighbour not cleared': clearedRender({}, { context: contextAround(whole, { searchClearedUnder: ' ' }) }),
  'its own row in other words': clearedRender({}, { context: contextAround(whole, {}, { others: [clearedNeighbour({ id: whole.id, code: whole.code, title: 'Alt titlu', searchClearedUnder: undefined })] }) }),
  'neighbours of a publication not said to be its own': clearedRender({}, { context: contextAround(whole, {}, { searchSnapshot: undefined }) }),
  'no neighbours, in a publication not said to be its own': clearedRender({}, { context: contextAround(whole, {}, { others: [], searchSnapshot: undefined }) }),
  // The record.
  'a purchase no longer listed': clearedRender({ listedNow: false }),
  'a listing not known': clearedRender({ listedNow: null }),
  'a legacy record': clearedRender({ ...directPurchase(), searchClearedUnder: 'release/rule-1' }),
  'no release money': clearedRender({ money: null }),
  'no detail': clearedRender({ detail: null }),
  'a detail unavailable now': clearedRender({ availability: 'TEMPORARILY_UNAVAILABLE' }),
  'a redacted detail': clearedRender({ detail: whole.detail && { ...whole.detail, redacted: true } }),
  'a withheld title': withheld('title'),
  'a withheld description': withheld('description'),
  'a withheld line': withheld('lines'),
  // The parties.
  'a natural person': supplier({ cui: null, name: '', withheld: 'natural-person' }),
  'a withheld supplier with a name left on it': supplier({ name: 'TEST-SUPPLIER-FORBIDDEN', withheld: 'natural-person' }),
  'no supplier': supplier({ cui: null, name: '', withheld: 'none' }),
  'a masked supplier': supplier({ name: 'TEST-SUPPLIER-MASKED', unlinked: true }),
  'a supplier not said to be linked': supplier({ unlinked: undefined }),
  'a supplier listed by its code only': supplier({ listedOnly: true }),
  'a supplier without a code': supplier({ cui: null }),
  'a supplier without a name': supplier({ name: '' }),
  'an authority without a code': authority({ cui: null }),
  'an authority said by a dash': authority({ name: '—' }),
  'an authority said by its code': authority({ name: '361684' }),
}
