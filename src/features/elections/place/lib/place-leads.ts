import { countyNameRo } from '@/lib/territory-counties'
import { COMPARISONS, firstOf, isPersonRace, placeBatchOf, placeElections, presidentialRound, rowsShown, shareIn, type PlaceBallot, type PlaceElection, type PlaceIdentity, type PlaceLead, type PlaceTurnout } from './place'

/**
 * What the server's page says of the ballots before the browser has read them: the first place alone, and the height
 * the bars will have, so that nothing moves when they come. A long name takes more lines, and no other name goes out
 * with the page: the height is counted here, in the measures of `ShareBars` and of the notes under it, and rounded up.
 */

/** A height on a phone and from `sm`, in pixels. */
type Height = readonly [phone: number, wide: number]
const height = (of: (screen: 0 | 1) => number): Height => [of(0), of(1)]

const LINE = 20
const SMALL_LINE = 16
/** The narrowest block: beside another one from `lg`, and on a phone of 360 pixels. In pixels, as the name's room beside its share or its bar. */
const BLOCK: Height = [310, 431]
const NAME: Height = [248, 224]
/** Beside the votes, where the source gives no share. */
const NAME_BESIDE_VOTES: Height = [184, 305]

/** Inter's widths as the page sets it, in hundredths of an em, rounded up: a–z, A–Z, then the rest by kind. */
const LOWER = [60, 67, 60, 67, 61, 36, 67, 62, 27, 27, 60, 27, 90, 62, 63, 67, 67, 42, 56, 38, 62, 60, 85, 60, 60, 60]
const UPPER = [74, 68, 76, 75, 63, 62, 77, 77, 31, 60, 70, 60, 96, 81, 81, 67, 81, 67, 67, 67, 77, 74, 103, 74, 74, 67]
function charWidth(char: string): number {
  const code = char.charCodeAt(0)
  if (code >= 97 && code <= 122) return LOWER[code - 97]!
  if (code >= 65 && code <= 90) return UPPER[code - 65]!
  if (/[\d+&]/u.test(char)) return 68
  return /[ .,:;'·]/u.test(char) ? 32 : 49
}
/** In em; the marks over letters take no room. */
const widthOf = (text: string) => [...text.normalize('NFD').replace(/\p{M}/gu, '')].reduce((sum, char) => sum + charWidth(char), 0) / 100

/** How many lines a text takes, broken after a space or a hyphen as the browser does. */
function linesOf(text: string, pixels: number, fontSize: number): number {
  let [lines, at] = [1, 0]
  for (const piece of text.split(/(?<=[ -])/u)) {
    if (at > 0 && (at + widthOf(piece.trimEnd())) * fontSize > pixels) [lines, at] = [lines + 1, 0]
    at += widthOf(piece)
  }
  return lines
}

export type BallotTop = {
  /** Cut to its first contestant. */
  readonly ballot: PlaceBallot
  readonly bars: Height
  readonly unshared: boolean
  /** The first place's share is known in the county or the country too: a line says so under the bars. */
  readonly compared: boolean
}

function topOfBallot(key: string, ballot: PlaceBallot, ballots: Readonly<Record<string, PlaceBallot | null>>): BallotTop {
  const shown = ballot.contenders.slice(0, rowsShown(key))
  const unshared = shown.some((contender) => contender.share === null)
  // The mark of a known defect stands after the name.
  const lines = (screen: 0 | 1) => shown.reduce((sum, { name, suspect }) => sum + linesOf(suspect ? `${name} defect cunoscut` : name, (unshared ? NAME_BESIDE_VOTES : NAME)[screen], 14), 0)
  const gaps = shown.length - 1
  const { county, nation } = COMPARISONS[key] ?? {}
  return {
    ballot: { ...ballot, contenders: ballot.contenders.slice(0, 1) },
    bars: unshared ? height((screen) => lines(screen) * LINE + gaps * 6) : [lines(0) * LINE + shown.length * 18 + gaps * 16, lines(1) * LINE + gaps * 10],
    unshared,
    compared: [county, nation].some((other) => other !== undefined && shown[0] !== undefined && shareIn(ballots[other], shown[0]) !== undefined),
  }
}

/** Every ballot cut to its first contestant, with the measures the others leave behind. */
export const topOf = (ballots: Readonly<Record<string, PlaceBallot | null>>): Readonly<Record<string, BallotTop | null>> =>
  Object.fromEntries(Object.entries(ballots).map(([key, ballot]) => [key, ballot && topOfBallot(key, ballot, ballots)]))

function roomOf({ place, election, top, turnout, first }: { readonly place: PlaceIdentity; readonly election: PlaceElection; readonly top: BallotTop; readonly turnout: PlaceTurnout | null | undefined; readonly first: PlaceLead['first'] }): Height {
  const ranked = !turnout?.annulled && !top.ballot.incomplete
  const comparison = first?.share != null && top.compared ? `${first.name}: 42,5 % aici, 42,5 % în județul ${countyNameRo(place.countyCode ?? '') ?? ''}, 42,5 % în țară.` : null
  const notes = height(
    (screen) =>
      (!turnout?.annulled && (top.ballot.incomplete || turnout?.race === null) ? 8 + 2 * SMALL_LINE : 0) +
      (ranked && turnout?.race?.tied ? 8 + SMALL_LINE : 0) +
      (top.unshared ? 8 + 2 * SMALL_LINE : 0) +
      (comparison ? 8 + linesOf(comparison, BLOCK[screen], 12) * SMALL_LINE : 0),
  )
  const round = presidentialRound(election.key)
  const sentence = first
    ? `${round ? `Turul ${round}, ` : ''}27 septembrie 2020: ${isPersonRace(election.key) ? '' : 'lista '}${first.name} a primit cele mai multe voturi aici, ${first.share === null ? '100.000 de voturi' : '42,5 %'}.`
    : null
  return height((screen) => Math.max(top.bars[screen] + notes[screen], sentence ? linesOf(sentence, BLOCK[screen], 14) * LINE : 0))
}

/** Read for a line under another ballot, never drawn themselves: whoever is first there is not named here. */
const BESIDE: ReadonlySet<string> = new Set(['chamber2020', 'senate2020', ...Object.values(COMPARISONS).flatMap(({ county, nation }) => [county ?? nation, nation])])

/** Each ballot of the page: its first place, or null where none is named, and the room of its bars; null for one the source has no votes for. */
export function placeLeadsOf({
  place,
  ballots,
  turnouts,
}: {
  readonly place: PlaceIdentity
  readonly ballots: Readonly<Record<string, BallotTop | null>>
  readonly turnouts: Readonly<Record<string, PlaceTurnout | null>>
}): Readonly<Record<string, PlaceLead | null>> {
  return Object.fromEntries(
    placeElections(place).flatMap((election): readonly (readonly [string, PlaceLead | null])[] => {
      const top = ballots[election.key]
      if (top === undefined || BESIDE.has(election.key) || election.mayorDay === 'general') return []
      if (top === null) return [[election.key, null]]
      const turnout = turnouts[election.key]
      const contender = firstOf({ election, ballot: top.ballot, turnout })
      const first = contender ? { name: contender.name, votes: contender.votes, share: contender.share, line: contender.line } : null
      if (election.office.startsWith('referendum:')) return [[election.key, { first }]]
      const room = roomOf({ place, election, top, turnout, first })
      // The page has the turnout of the other ballots already; it stands beside the title, and may take the title a line.
      const told = placeBatchOf(election.key) === 'earlier' && turnout ? { turnout: { rate: turnout.rate, voted: turnout.voted } } : {}
      return [[election.key, { first, room: [room[0] / 16, room[1] / 16], ...told }]]
    }),
  )
}
