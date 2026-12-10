import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { BillSortBy } from '@/schemas/parliament'
import type { BillInitiativeKind, BillStatus } from '../api/graphql/parliament-bills-list-queries'
import type { BillInitiator, BillStage } from './bills-list-question'

/** The bills list's words (`/parlament/proiecte`): what a tile, a row, a filter and a note call each value. */

/** A stage as a tile or a filter names it: the bills in it. */
export const STAGE_LABEL: Readonly<Record<BillStage, MessageDescriptor>> = {
  lucru: msg`În lucru`,
  promulgat: msg`Legi`,
  respins: msg`Respinse`,
  retras: msg`Retrase`,
  clasat: msg`Clasate`,
}

/** What each stage holds, in the API's own partition (a tile's tooltip, the note). */
export const STAGE_MEANING: Readonly<Record<BillStage, MessageDescriptor>> = {
  lucru: msg`încă în procedură: la comisii, în plen, la cealaltă Cameră sau la promulgare`,
  promulgat: msg`au devenit lege`,
  respins: msg`respinse de Parlament`,
  retras: msg`retrase de inițiator`,
  clasat: msg`procedură legislativă încetată`,
}

/** A row's stage: one bill. */
export const STATUS_WORD: Readonly<Record<BillStatus, MessageDescriptor>> = {
  in_progress: msg`În lucru`,
  promulgated: msg`Lege`,
  rejected: msg`Respins`,
  withdrawn: msg`Retras`,
  lapsed: msg`Clasat`,
  unknown: msg`Stadiu necunoscut`,
}

export const INITIATOR_LABEL: Readonly<Record<BillInitiator, MessageDescriptor>> = {
  guvern: msg`Guvern`,
  parlamentar: msg`Parlamentari`,
}

/** A row's initiator, our classification; `unknown` says nothing on the row. */
export const INITIATIVE_KIND_LABEL: Readonly<Record<Exclude<BillInitiativeKind, 'unknown'>, MessageDescriptor>> = {
  government: msg`Guvern`,
  parliamentary: msg`Parlamentari`,
}

export const SORT_LABEL: Readonly<Record<BillSortBy, MessageDescriptor>> = {
  updated_desc: msg`Cele mai recente`,
  updated_asc: msg`Cele mai vechi`,
  title_asc: msg`Titlu (A–Z)`,
  title_desc: msg`Titlu (Z–A)`,
}

/** The rule behind a row's initiator, in words (`initiativeKindMethod`); an unnamed rule is shown as served. */
const INITIATIVE_METHOD_TEXT: Readonly<Record<string, MessageDescriptor>> = {
  cdep_tip_initiativa_prefix: msg`după felul inițiativei publicat de Camera Deputaților: proiect de lege (Guvern) sau propunere legislativă (parlamentari)`,
  'initiators:guvern': msg`după lista inițiatorilor: Guvernul este printre ei`,
  'initiators:members': msg`după lista inițiatorilor: numai parlamentari`,
}

export function initiativeMethodText(method: string | undefined): MessageDescriptor | string | undefined {
  if (!method) return undefined
  return INITIATIVE_METHOD_TEXT[method] ?? method
}
