import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VOTE_TAB,
  voteTabNavigation,
  VOTE_TABS,
  parseVoteDetailSearch,
  voteDetailSearchWithTab,
} from './vote-detail-search'

describe('parseVoteDetailSearch', () => {
  it('accepts every tab the section can show', () => {
    // Including the two honesty tabs and the whole roll — a link naming one of
    // those must survive, or the URL can only ever address four of seven views.
    expect([...VOTE_TABS]).toEqual([
      'pentru',
      'impotriva',
      'abtinere',
      'nu_a_votat',
      'conflicting_choice',
      'unknown',
      'toate',
    ])
    for (const tab of VOTE_TABS) {
      expect(parseVoteDetailSearch({ alegere: tab })).toEqual({ alegere: tab })
    }
  })

  it('drops a value it does not recognise instead of throwing', () => {
    // A hand-edited or stale param must not throw the page away; the section
    // then falls back to `pentru`.
    for (const junk of ['PENTRU', 'da', '', 42, null, undefined, {}]) {
      expect(parseVoteDetailSearch({ alegere: junk })).toEqual({})
    }
    expect(parseVoteDetailSearch({})).toEqual({})
  })

  it('keeps a tab this division may not show', () => {
    // Resolved on render by the section's effective-tab rule, NOT by rewriting
    // the URL — rewriting is what would loop.
    expect(parseVoteDetailSearch({ alegere: 'conflicting_choice' })).toEqual({
      alegere: 'conflicting_choice',
    })
  })
})

describe('voteDetailSearchWithTab', () => {
  it('opens on the whole roll: its table answers the most (owner, 6 Dec 2026)', () => {
    expect(DEFAULT_VOTE_TAB).toBe('toate')
  })

  it('writes the chosen tab', () => {
    expect(voteDetailSearchWithTab({}, 'pentru')).toEqual({ alegere: 'pentru' })
  })

  it('leaves no param behind on the default tab', () => {
    // The plain URL stays the canonical one for the page.
    expect(voteDetailSearchWithTab({ alegere: 'pentru' }, DEFAULT_VOTE_TAB)).toEqual(
      {},
    )
  })

  it('preserves params this route does not own', () => {
    expect(
      voteDetailSearchWithTab({ ref: 'newsletter', alegere: 'unknown' }, 'pentru'),
    ).toEqual({ ref: 'newsletter', alegere: 'pentru' })
    expect(
      voteDetailSearchWithTab({ ref: 'newsletter' }, DEFAULT_VOTE_TAB),
    ).toEqual({ ref: 'newsletter' })
  })

  it('does not mutate the previous search', () => {
    const previous = { alegere: 'toate' as const, ref: 'newsletter' }
    voteDetailSearchWithTab(previous, 'impotriva')
    expect(previous).toEqual({ alegere: 'toate', ref: 'newsletter' })
  })
})

describe('voteTabNavigation', () => {
  it('keeps the reader where they are: no scroll reset, a history entry back to the previous tab', () => {
    const navigation = voteTabNavigation('pentru')
    expect(navigation.resetScroll).toBe(false)
    expect(Object.keys(navigation)).not.toContain('replace')
    expect(navigation.search({ ref: 'newsletter' })).toEqual({ ref: 'newsletter', alegere: 'pentru' })
  })
})

it('overrides rejected keys when the router merges the parent search', () => {
  const raw = { alegere: 'bad' }
  expect({ ...raw, ...parseVoteDetailSearch(raw) }).toStrictEqual({ alegere: undefined })
})
