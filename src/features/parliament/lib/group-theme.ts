import { msg } from '@lingui/core/macro'
import {
  PARLIAMENT_CAMERA_GREEN,
  PARLIAMENT_ICON_BG,
  PARLIAMENT_NOTICE_TINT,
  PARLIAMENT_RESOURCE_PURPLE,
  PARLIAMENT_SENAT_RED,
  PARLIAMENT_SURFACE,
} from './hub-theme'
import type { ParliamentChamber } from '@/schemas/parliament'
import type { MessageDescriptor } from '@lingui/core'
import type { CohesionBand } from './group-roster'

/**
 * Class strings for the group dossier (`/parlament/grupuri/$groupId`), kept in
 * one place so the surface cannot drift from its siblings (DESIGN.md — theme
 * constants per surface).
 *
 * Same Parliament GOV.UK skin as the committee dossier: warm grey ground, hard
 * borders, no radius, chamber colour carried in a rule rather than a fill.
 */
export const GROUP_SURFACE = PARLIAMENT_SURFACE
export const GROUP_BREADCRUMB_BG = PARLIAMENT_ICON_BG

export function groupChamberColor(chamber: ParliamentChamber): string {
  return chamber === 'senat' ? PARLIAMENT_SENAT_RED : PARLIAMENT_CAMERA_GREEN
}

export const groupPageContainerClassName =
  'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'

export const groupCardClassName =
  'rounded-none border border-parliament-border bg-parliament-card'

export const groupSectionTitleClassName =
  'text-xl font-bold leading-tight text-parliament-fg sm:text-2xl'

/** Muted label — tier one of the three-tier hierarchy. */
export const groupEyebrowClassName =
  'text-xs font-semibold uppercase tracking-wide text-parliament-muted'

export const groupMutedTextClassName =
  'text-sm text-parliament-muted'

/** Controls on the filter bar. One height, so the row reads as one bar. */
export const groupControlClassName =
  'h-11 rounded-none border-2 border-parliament-border bg-parliament-card text-parliament-fg'

/** Provenance / caveat band: a purple left rule on a tinted ground. */
export const groupNoticeClassName =
  'border-l-[5px] px-4 py-3 text-sm leading-6 text-parliament-fg'

export const GROUP_NOTICE_BG = PARLIAMENT_NOTICE_TINT

/**
 * Four effective ballot outcomes plus two non-choice evidence buckets.
 *
 * Deliberately NOT a red/green pass-fail scale: "pentru" and "împotriva" are
 * positions, not a good and a bad outcome, so they get two neutral-weight
 * institutional hues. Absence is grey because the source records that a member
 * did not vote without ever saying why.
 */
export const GROUP_BALLOT_COLORS = {
  pentru: '#1d70b8',
  impotriva: '#d4351c',
  abtinere: '#f47738',
  absent: '#b1b4b6',
  conflicting: '#912b88',
  unknown: '#505a5f',
} as const

/**
 * A ballot category written as TEXT (the vote table's counts). The colours above are data and stay one colour, which
 * is right for a chart segment but not for a figure on a dark card, so text takes the flipping token that holds the
 * same light colour.
 */
export const GROUP_BALLOT_TEXT_CLASS_NAMES: Readonly<Record<keyof typeof GROUP_BALLOT_COLORS, string>> = {
  pentru: 'text-parliament-link',
  impotriva: 'text-parliament-error',
  abtinere: 'text-parliament-abstain',
  absent: 'text-parliament-faint',
  conflicting: 'text-parliament-conflict',
  unknown: 'text-parliament-muted',
}

export const GROUP_BALLOT_LABELS = {
  pentru: msg`Pentru`,
  impotriva: msg`Împotrivă`,
  abtinere: msg`Abțineri`,
  absent: msg`Nu au votat`,
  conflicting: msg`Conflict în sursă`,
  unknown: msg`Poziție neclară`,
} as const

/**
 * The bands that carry a word. A low index has none: it adds up the ballots of
 * the whole window, so a group that votes together, sometimes for and sometimes
 * against, can score low too (PDL-017).
 */
type LabelledCohesionBand = Exclude<CohesionBand, 'low'>

/**
 * Cohesion bands. Colour is never the only signal — every labelled band ships a
 * word next to it, and the raw index stays on screen.
 */
export const groupCohesionBandToneClassName: Readonly<
  Record<LabelledCohesionBand, string>
> = {
  high: 'border-parliament-success text-parliament-success',
  medium: 'border-parliament-link text-parliament-link',
}

export const groupCohesionBandLabel: Readonly<Record<LabelledCohesionBand, MessageDescriptor>> = {
  // A context: „Unit" alone is the English source word of another message.
  high: msg({ message: 'Foarte unit', context: 'cohesion band' }),
  medium: msg({ message: 'Unit', context: 'cohesion band' }),
}

export const groupBadgeClassName =
  'inline-flex shrink-0 items-center rounded-none border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide'

export { PARLIAMENT_RESOURCE_PURPLE }
