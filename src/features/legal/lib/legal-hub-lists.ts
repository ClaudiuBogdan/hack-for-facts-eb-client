import { CHANGE_KINDS } from './legal-changes-blocks'
import type { HubCodeForm } from './legal-hub-codes'

/**
 * The reads of the hub's two lists of acts, the codes and the newest changes: one key for the band that draws them and
 * for the server that fills them (`legal-hub-lists-ssr.ts`).
 */
export const hubCodesKey = ['legal', 'landing', 'codes'] as const
/** The older forms' dates, read apart. */
export const hubCodesDatesKey = (forms: readonly HubCodeForm[]) => ['legal', 'landing', 'codes-dates', forms] as const
/** The codes the server's HTML names without a link: their pages are not in search, or it could not tell. */
export const hubCodesHeldKey = ['legal', 'landing', 'codes-held'] as const
export const hubChangesKey = (until: string) => ['legal', 'landing', 'changes', CHANGE_KINDS, until] as const
export const hubChangesCountKey = (since: string, until: string) => ['legal', 'landing', 'changes-count', CHANGE_KINDS, since, until] as const
