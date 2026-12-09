/**
 * The notice kinds the server sends (`LegalAct.notices`; legislation session, 8 December 2026); any other is still
 * shown, generically. A module of its own, so the hub's codes band reads the kind without the act page's sentences.
 */
export const NOTICE_KINDS = {
  newerVersionNotServed: 'newer_version_not_served',
  textMayDiffer: 'text_may_differ',
  annexNotServed: 'annex_not_served',
} as const
