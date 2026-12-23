import type { LegalActDetail } from '@/schemas/legal'

/**
 * The API leaves out an act's facts (summary, status, days, links, texts) and says why (`LegalAct.withheldReason`,
 * 23 December 2026). Whatever the reason, what is empty is then not „missing", and what is left — the Portal's pages and
 * the gazette's issues — is not all one act's: neither is „the" version or „the" publication.
 */
export const isWithheld = (act: Pick<LegalActDetail, 'withheldReason'>): boolean => (act.withheldReason ?? null) !== null

/** The one reason today: several different acts are held under one number. */
export const SEVERAL_ACTS = 'several_acts'
