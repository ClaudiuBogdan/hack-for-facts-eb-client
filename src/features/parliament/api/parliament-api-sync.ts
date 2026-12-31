/**
 * The parliament API's synchronous getters, read at render — one at module
 * scope (the vote-detail route). They cannot await data, so they resolve from
 * pure derivation (group colour) or a module-level cache primed by the live
 * fetchers (vote summaries, the members' counties). The mock answers carry both
 * themselves, so nothing here imports the fixtures.
 */
import type {
  ParliamentChamber,
  ParliamentVoteDetail,
  ParliamentVoteSummary,
} from '@/schemas/parliament'
import { neutralizeSpreadsheetFormula } from '@/lib/spreadsheet-formula'
import {
  PARLIAMENT_GROUP_FALLBACK_COLOR,
  resolveGroupColor,
} from '../lib/group-colors'
import {
  getMemberJudetCache,
  lookupVoteSummary,
} from './graphql/vote-summary-cache'

export function getParliamentVoteSummary(
  chamber: ParliamentChamber,
  voteId: string,
): ParliamentVoteSummary | undefined {
  return lookupVoteSummary(chamber, voteId)
}

/**
 * Group → colour map. Group colour is not a stored field, so this returns a
 * derive-on-access object: any `groupId` (`<slug>-<chamber>`) resolves to its
 * party brand colour via the single `resolveGroupColor` resolver (the chamber
 * suffix is folded there — colour is per party).
 */
export function getParliamentGroupColorMap(): Readonly<Record<string, string>> {
  return new Proxy<Record<string, string>>(
    {},
    {
      get: (_target, prop) =>
        typeof prop === 'string'
          ? resolveGroupColor({ groupId: prop })
          : PARLIAMENT_GROUP_FALLBACK_COLOR,
    },
  )
}

/**
 * Member → county map, used to label ballot rows on the vote-detail page. It is
 * primed from the vote's ballots (each resolved ballot now carries the member's
 * `constituencyName`) when the vote detail is fetched, so the județ column is
 * populated for the votes the user opens.
 */
export function getMemberJudetMap(): Readonly<Record<string, string>> {
  return getMemberJudetCache()
}

/** Pure CSV serialiser — identical in both modes. The names are guarded against spreadsheet formulas. */
export function exportVoteDetailAsCsv(detail: ParliamentVoteDetail): string {
  const header = 'memberId,memberName,groupName,choice'
  const rows = detail.memberVotes.map(
    (mv) =>
      `${mv.memberId},"${neutralizeSpreadsheetFormula(mv.memberName)}","${neutralizeSpreadsheetFormula(mv.groupName)}",${mv.choice}`,
  )
  return [header, ...rows].join('\n')
}
