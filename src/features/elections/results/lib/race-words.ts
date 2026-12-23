import { t } from '@lingui/core/macro'
import type { ElectionContest, ElectionRace } from '@/schemas/elections-catalog'

/** What qualifies one race, in a word each; an unchecked race is said once for the list, behind its marker. */
export function raceMarks(race: ElectionRace): readonly string[] {
  return [
    race.geographicCompleteness === 'partial' ? t`incomplet` : null,
    race.finality === 'provisional' ? t`provizoriu` : null,
    race.finality === 'unknown' ? t`finalitate necunoscută` : null,
    race.issues.length > 0 ? t`cu semnalări` : null,
  ].filter((value): value is string => value !== null)
}

/** The notes behind the list's one marker, said of the rows on screen. */
export function listNotes(contests: readonly ElectionContest[]): readonly string[] {
  return [
    contests.some((contest) => contest.race?.status === 'UNCHECKED')
      ? t`Unele clasamente nu au un total publicat separat cu care să fie comparate.`
      : null,
    contests.some((contest) => contest.race === null)
      ? t`„Necalculat": lipsesc voturi sau lista completă a concurenților, ori cifrele nu sunt comparabile.`
      : null,
    contests.some((contest) => contest.race !== null && raceMarks(contest.race).length > 0)
      ? t`Un clasament incomplet, provizoriu sau cu semnalări e marcat pe rândul lui; detaliile sunt pe pagina scrutinului.`
      : null,
  ].filter((value): value is string => value !== null)
}
