import { numberAsText } from '@/schemas/parliament-search'
import { AGENDA_ITEM_FILTERS, type AgendaItemFilter } from './agenda-format'
import { BILL_STAGES, type BillStage } from './bills-list-question'

/**
 * What a record's page keeps in its own address: the choice a reader makes inside it, so that a shared or reloaded link
 * opens on what was on screen. Read tolerantly, as the lists' addresses are: a value the page cannot read is dropped.
 * The key is always given, `undefined` when dropped, so that the root's raw copy of it does not survive.
 */

/** `/parlament/agenda/$agendaKey?puncte=urgenta`: the points shown; all of them write nothing. */
export type AgendaPointsSearch = { readonly puncte?: Exclude<AgendaItemFilter, 'toate'> }

export function parseAgendaPointsSearch(search: Readonly<Record<string, unknown>>): AgendaPointsSearch {
  const filter = AGENDA_ITEM_FILTERS.find((value) => value === search.puncte)
  return { puncte: filter === 'toate' ? undefined : filter }
}

/** `/parlament/membri/$memberId/initiative?page=2`: a later page; the first writes nothing. */
export type InitiativesSearch = { readonly page?: number }

const LAST_PAGE = 10_000

export function parseInitiativesSearch(search: Readonly<Record<string, unknown>>): InitiativesSearch {
  const page = typeof search.page === 'string' ? Number(search.page) : search.page
  return { page: typeof page === 'number' && Number.isInteger(page) && page > 1 && page <= LAST_PAGE ? page : undefined }
}

/** `/parlament/comisii/$committeeKey?q=buget&stadiu=respins`: the committee's bills, by words or number and by stage. */
export type CommitteeBillStage = BillStage | 'necunoscut'
export type CommitteeBillsSearch = { readonly q?: string; readonly stadiu?: CommitteeBillStage }

/** As many letters as the field takes and the address keeps. */
export const COMMITTEE_WORDS_MAX = 200

const COMMITTEE_BILL_STAGES: readonly CommitteeBillStage[] = [...BILL_STAGES, 'necunoscut']

export function parseCommitteeBillsSearch(search: Readonly<Record<string, unknown>>): CommitteeBillsSearch {
  const words = numberAsText(search.q)
  return {
    q: typeof words === 'string' ? words.trim().slice(0, COMMITTEE_WORDS_MAX) || undefined : undefined,
    stadiu: COMMITTEE_BILL_STAGES.find((value) => value === search.stadiu),
  }
}
