import { describe, expect, it } from 'vitest'
import type { ParliamentVoteSummary } from '@/schemas/parliament'
import { ParliamentVotesListSearchSchema } from '@/schemas/parliament-search'
import { mergeListSearch } from '../hooks/use-list-search-update'
import {
  activeVotesFilters,
  EVERY_FILTER_CLEARED,
  hasAnyVotesFilter,
  isGroupedByDay,
  isUnaffiliatedVoteGroup,
  panelFilterCount,
  patchToAddress,
  registerDays,
  tallyLead,
  voteClock,
  votesListRead,
  VOTES_LIST_PAGE_SIZE,
  withGroupRules,
} from './votes-register'

const TODAY = new Date('2026-12-09T10:00:00Z')

function vote(overrides: Partial<ParliamentVoteSummary> = {}): ParliamentVoteSummary {
  return {
    voteId: 'cdep:1',
    chamber: 'camera',
    title: 'Proiect de lege',
    heldAt: '2026-12-07T00:00:00+03:00',
    voteType: 'deschis',
    outcome: 'adoptat',
    outcomeLabel: 'Adoptat',
    tally: { pentru: 200, impotriva: 10, abtinere: 3, nuAVotat: 0 },
    tallyRelation: 'for_exceeds_against',
    ...overrides,
  }
}

describe('votesListRead', () => {
  it('reads fifty votes a page unless the address sets a page size, and never the page', () => {
    expect(votesListRead({})).toEqual({ pageSize: VOTES_LIST_PAGE_SIZE })
    expect(votesListRead({ pageSize: 20, page: 3 })).toEqual({ pageSize: 20 })
  })

  it('keeps every key of the list, drops `all` and a stance without its group', () => {
    expect(votesListRead({ q: ' buget ', chamber: 'all', from: '2026-01-01', to: '2026-02-01', outcome: 'respins', tipVot: 'legislative', alegere: 'pentru', ordine: 'voteKey_asc' })).toEqual({
      q: 'buget',
      from: '2026-01-01',
      to: '2026-02-01',
      outcome: 'respins',
      tipVot: ['legislative'],
      ordine: 'voteKey_asc',
      pageSize: VOTES_LIST_PAGE_SIZE,
    })
    expect(votesListRead({ chamber: 'senat', grupVot: 'PSD', alegere: 'impotriva', ordine: 'voteDate_desc' })).toEqual({ chamber: 'senat', grupVot: 'PSD', alegere: 'impotriva', pageSize: VOTES_LIST_PAGE_SIZE })
  })

  it('drops a result the server does not filter on (it refuses anything but adoptat and respins)', () => {
    expect(votesListRead({ outcome: 'egalitate' }, TODAY)).toEqual({ pageSize: VOTES_LIST_PAGE_SIZE })
    expect(votesListRead({ outcome: 'necunoscut' }, TODAY)).toEqual({ pageSize: VOTES_LIST_PAGE_SIZE })
    expect(votesListRead({ outcome: 'adoptat' }, TODAY)).toEqual({ outcome: 'adoptat', pageSize: VOTES_LIST_PAGE_SIZE })
  })

  it("reads a group's position over every chamber with no period over the last twelve months, as the controls write it", () => {
    const read = votesListRead({ grupVot: 'PSD' }, TODAY)
    expect(read).toMatchObject({ grupVot: 'PSD', from: '2026-01-01', to: '2026-12-09' })
    const written = withGroupRules({}, { grupVot: 'PSD' }, TODAY)
    expect({ from: read.from, to: read.to }).toEqual({ from: written.from, to: written.to })
    // In sight: the period is among the filters in force.
    expect(activeVotesFilters(read).map((entry) => entry.key)).toContain('period')
    // A chamber or a period of its own is a bound the server takes: nothing is added.
    expect(votesListRead({ grupVot: 'PSD', chamber: 'camera' }, TODAY)).toEqual({ grupVot: 'PSD', chamber: 'camera', pageSize: VOTES_LIST_PAGE_SIZE })
    expect(votesListRead({ grupVot: 'PSD', to: '2025-06-30' }, TODAY)).toEqual({ grupVot: 'PSD', to: '2025-06-30', pageSize: VOTES_LIST_PAGE_SIZE })
  })
})

describe('isUnaffiliatedVoteGroup', () => {
  it('knows the unaffiliated members in every spelling of the votes data, and no group', () => {
    expect(['neafiliat', 'Senatori neafiliați', 'Parlamentar fara apartenenta la grupurile parlamentare'].map(isUnaffiliatedVoteGroup)).toEqual([true, true, true])
    expect(['PSD', 'Minoritati', 'SOS RO', 'PACE'].map(isUnaffiliatedVoteGroup)).toEqual([false, false, false, false])
  })
})

describe('the address round trip', () => {
  it('writes the kinds as a list and reads them back as written', () => {
    const address = mergeListSearch({ lang: 'en' }, patchToAddress({ tipVot: ['legislative', 'amendment'] }))
    expect(address).toEqual({ lang: 'en', tipVot: ['legislative', 'amendment'] })
    const parsed = ParliamentVotesListSearchSchema.parse(address)
    expect(votesListRead(parsed).tipVot).toEqual(['legislative', 'amendment'])
  })

  it('takes the kinds out of the address when none is left', () => {
    expect(mergeListSearch({ tipVot: ['legislative'], lang: 'en' }, patchToAddress({ tipVot: [] }))).toEqual({ lang: 'en' })
  })

  it('clears everything, the search and the chamber included, and keeps the language and the page size', () => {
    const address = mergeListSearch({ q: 'buget', chamber: 'senat', from: '2026-01-01', tipVot: ['legislative'], grupVot: 'PSD', alegere: 'pentru', ordine: 'voteKey_asc', page: 2, pageSize: 20, lang: 'en' }, patchToAddress(EVERY_FILTER_CLEARED))
    expect(address).toEqual({ pageSize: 20, lang: 'en' })
  })
})

describe('withGroupRules', () => {
  it('drops a stance whose group is taken off', () => {
    expect(withGroupRules({ chamber: 'senat', grupVot: 'PSD', alegere: 'pentru' }, { grupVot: undefined }, TODAY)).toMatchObject({ grupVot: undefined, alegere: undefined })
  })

  it('fills an empty period with the last twelve months when a group is picked over every chamber', () => {
    const patch = withGroupRules({}, { grupVot: 'PSD' }, TODAY)
    expect(patch.grupVot).toBe('PSD')
    expect(patch.to).toBe('2026-12-09')
    // Twelve whole months, the calendar's own window.
    expect(patch.from).toBe('2026-01-01')
  })

  it('fills it the same way when a group is picked in one chamber', () => {
    expect(withGroupRules({ chamber: 'camera' }, { grupVot: 'PSD' }, TODAY)).toMatchObject({ grupVot: 'PSD', from: '2026-01-01', to: '2026-12-09' })
  })

  it('leaves a period already set alone', () => {
    expect(withGroupRules({ from: '2026-03-01' }, { grupVot: 'PSD' }, TODAY).from).toBeUndefined()
    expect(withGroupRules({ chamber: 'senat', to: '2025-06-30' }, { grupVot: 'PSD' }, TODAY).from).toBeUndefined()
  })

  it('keeps every year once the reader took the period off in one chamber, also for the next group or stance', () => {
    const everyYear = { chamber: 'camera' as const, grupVot: 'PSD' }
    expect(withGroupRules({ ...everyYear, from: '2026-01-01', to: '2026-12-09' }, { from: undefined, to: undefined }, TODAY)).toEqual({ from: undefined, to: undefined, page: undefined })
    expect(withGroupRules(everyYear, { grupVot: 'USR' }, TODAY).from).toBeUndefined()
    expect(withGroupRules(everyYear, { alegere: 'pentru' }, TODAY).from).toBeUndefined()
  })

  it('keeps a period the address only implied when one chamber is chosen', () => {
    // A shared address with a group, every chamber and no period is read over twelve months: the switch writes them.
    expect(withGroupRules({ grupVot: 'PSD' }, { chamber: 'senat' }, TODAY)).toMatchObject({ chamber: 'senat', from: '2026-01-01', to: '2026-12-09' })
  })

  it('goes back to the twelve months, not to every year, when a chosen day is given up', () => {
    const day = { chamber: 'senat' as const, grupVot: 'PSD', from: '2026-03-02', to: '2026-03-02' }
    expect(withGroupRules(day, { from: undefined, to: undefined }, TODAY)).toMatchObject({ from: '2026-01-01', to: '2026-12-09' })
    expect(withGroupRules({ ...day, grupVot: undefined }, { from: undefined, to: undefined }, TODAY).from).toBeUndefined()
  })

  it('fills the period when the chamber goes back to all with a group in force', () => {
    expect(withGroupRules({ chamber: 'camera', grupVot: 'PSD' }, { chamber: undefined }, TODAY).to).toBe('2026-12-09')
  })

  it('starts the list over on any change', () => {
    expect(withGroupRules({}, { outcome: 'adoptat' }, TODAY)).toEqual({ outcome: 'adoptat', page: undefined })
  })
})

describe('the filters in force', () => {
  it('lists the panel filters, not the search or the chamber, and counts the kinds once', () => {
    const search = { q: 'x', chamber: 'senat' as const, from: '2026-01-01', tipVot: ['legislative' as const, 'amendment' as const], grupVot: 'PSD', ordine: 'voteKey_asc' as const }
    expect(activeVotesFilters(search).map((entry) => entry.key)).toEqual(['period', 'kind-legislative', 'kind-amendment', 'group', 'sort'])
    expect(panelFilterCount(search)).toBe(4)
  })

  it('knows when the search or the chamber alone narrow the list', () => {
    expect(hasAnyVotesFilter({})).toBe(false)
    expect(hasAnyVotesFilter({ chamber: 'all' })).toBe(false)
    expect(hasAnyVotesFilter({ q: 'buget' })).toBe(true)
    expect(hasAnyVotesFilter({ chamber: 'comun' })).toBe(true)
  })

  it('groups by day under a date order with no search', () => {
    expect(isGroupedByDay({})).toBe(true)
    expect(isGroupedByDay({ ordine: 'voteDate_asc' })).toBe(true)
    expect(isGroupedByDay({ q: 'buget' })).toBe(false)
    expect(isGroupedByDay({ ordine: 'voteKey_desc' })).toBe(false)
  })
})

describe('tallyLead', () => {
  it('reads the side from the served relation and the counts, never from the outcome', () => {
    expect(tallyLead(vote({ outcome: 'respins' }))).toBe('for')
    expect(tallyLead(vote({ tallyRelation: 'for_does_not_exceed_against', tally: { pentru: 10, impotriva: 90 } }))).toBe('against')
    expect(tallyLead(vote({ tallyRelation: 'for_does_not_exceed_against', tally: { pentru: 50, impotriva: 50 } }))).toBe('tie')
  })

  it('says unpublished when the source published no counts', () => {
    expect(tallyLead(vote({ tallyRelation: undefined, tally: { pentru: 0, impotriva: 0 } }))).toBe('unpublished')
  })
})

describe('voteClock', () => {
  it("prints the chamber's own clock and nothing for the Senate", () => {
    expect(voteClock(vote({ heldAtSourceText: '07.12.2026 12:19' }))).toBe('12:19')
    expect(voteClock(vote({ chamber: 'senat' }))).toBeUndefined()
  })
})

describe('registerDays', () => {
  it('puts votes under their day and, within it, under each run of one chamber, in the order served', () => {
    const days = registerDays([
      vote({ voteId: 's1', chamber: 'senat' }),
      vote({ voteId: 's2', chamber: 'senat' }),
      vote({ voteId: 'c1' }),
      vote({ voteId: 'c2', heldAt: '2026-12-03T00:00:00+03:00' }),
      vote({ voteId: 'n1', heldAt: null }),
    ])
    expect(days.map((day) => day.day)).toEqual(['2026-12-07', '2026-12-03', null])
    expect(days[0]!.chambers.map((run) => [run.chamber, run.votes.map((entry) => entry.voteId)])).toEqual([
      ['senat', ['s1', 's2']],
      ['camera', ['c1']],
    ])
  })
})
