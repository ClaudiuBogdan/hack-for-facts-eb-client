import type { ParliamentChamber } from '@/schemas/parliament'
import { isoOf } from './stenograme-dates'

/**
 * A chamber whose transcripts stop while it goes on voting (the Senate from 16 November 2026). Everything here comes
 * from our own votes and transcripts, so the note appears and disappears by itself; why they stop is not known here.
 */

/**
 * How long a transcript may take before a vote without one counts as missing. From June to December 2026 the slowest
 * took 15 days in the Senate (half of them 9) and 12 in the Chamber.
 */
const TRANSCRIPT_USUAL_DELAY_DAYS = 21

/** What the API has of one chamber, as days (`YYYY-MM-DD`). */
export type TranscriptReach = {
  readonly lastSitting: string | undefined
  readonly lastVote: string | undefined
  /** The newest vote old enough to have its transcript (`transcriptDueDay`). */
  readonly lastDueVote: string | undefined
}

export type TranscriptGap = {
  readonly chamber: ParliamentChamber
  readonly lastSitting: string
  readonly lastVote: string
}

/** The last day whose transcript should be there by now. */
export function transcriptDueDay(now: Date): string {
  return isoOf(new Date(now.getTime() - TRANSCRIPT_USUAL_DELAY_DAYS * 24 * 60 * 60 * 1000))
}

/**
 * The vote that is due decides, not the newest one: the first votes after a recess are weeks after the last
 * transcript, and nothing is missing.
 */
export function transcriptGap(chamber: ParliamentChamber, { lastSitting, lastVote, lastDueVote }: TranscriptReach): TranscriptGap | undefined {
  if (!lastSitting || !lastVote || !lastDueVote || lastDueVote <= lastSitting) return undefined
  return { chamber, lastSitting, lastVote }
}

/** The gaps a list runs into: its chambers, and its last day (`undefined`: up to today). */
export function transcriptGapsInView(
  gaps: readonly TranscriptGap[],
  { chambers, lastDay }: { readonly chambers: readonly ParliamentChamber[]; readonly lastDay: string | undefined },
): readonly TranscriptGap[] {
  return gaps.filter((gap) => chambers.includes(gap.chamber) && (lastDay === undefined || lastDay > gap.lastSitting))
}

const CHAMBER_BY_KEY_PREFIX: Readonly<Record<string, ParliamentChamber>> = { '1': 'senat', '2': 'camera' }

/** Years a term reaches after the one in its mandate key (`1:2024:79`: December 2024 to December 2028). */
const TERM_YEARS = 4

/** The chambers a transcripts list can show today: the filter's, and those where the chosen speaker's term still runs. */
export function chambersInView({
  camera,
  mandateKeys,
  today,
}: {
  /** The filter as the address has it; the joint sittings (`comun`) are neither chamber's. */
  readonly camera?: ParliamentChamber | 'comun' | undefined
  readonly mandateKeys?: readonly string[] | undefined
  readonly today: string
}): readonly ParliamentChamber[] {
  const running = mandateKeys?.filter((key) => Number(today.slice(0, 4)) - Number(key.split(':')[1]) <= TERM_YEARS).map((key) => CHAMBER_BY_KEY_PREFIX[key.split(':')[0] ?? ''])
  return (['camera', 'senat'] as const).filter((chamber) => (camera === undefined || camera === chamber) && (running === undefined || running.includes(chamber)))
}
