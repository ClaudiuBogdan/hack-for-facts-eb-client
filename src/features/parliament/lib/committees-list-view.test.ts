import { describe, expect, it } from 'vitest'
import type { ParliamentCommittee } from '@/schemas/parliament'
import {
  UNTYPED_COMMITTEE,
  committeeChambersShown,
  committeesChambersView,
  committeesLegislatureSections,
  filterCommittees,
  groupCommitteesByType,
  splitCommitteeName,
} from './committees-list-view'

const row = (key: string, over: Partial<ParliamentCommittee> = {}): ParliamentCommittee => ({
  committeeKey: key,
  chamber: 'camera_deputatilor',
  name: `Comisia ${key}`,
  legislature: '2024',
  committeeType: 'permanent',
  sourceUrl: 'https://www.cdep.ro/',
  ...over,
})

describe('the Comisii list layout', () => {
  it('groups by type, standing committees first, those with no type last, A to Z in Romanian order inside', () => {
    const groups = groupCommitteesByType([
      row('a', { name: 'Comisia ţ', committeeType: 'special' }),
      row('b', { name: 'Comisia ș', committeeType: undefined }),
      row('c', { name: 'Comisia z', committeeType: 'permanent' }),
      row('d', { name: 'Comisia ă', committeeType: 'permanent' }),
      row('e', { name: 'Comisia x', committeeType: 'joint' }),
    ])
    expect(groups.map((group) => group.type)).toEqual(['permanent', 'joint', 'special', UNTYPED_COMMITTEE])
    expect(groups[0]?.rows.map((committee) => committee.name)).toEqual(['Comisia ă', 'Comisia z'])
  })

  it('gives each chamber shown its column, an empty one included', () => {
    const view = committeesChambersView([row('a'), row('b', { chamber: 'camera_deputatilor' })], ['camera_deputatilor', 'senat'])
    expect(view.columns.map((column) => [column.chamber, column.total])).toEqual([
      ['camera_deputatilor', 2],
      ['senat', 0],
    ])
    expect(view.total).toBe(2)
    expect(committeeChambersShown('senat')).toEqual(['senat'])
  })

  it('cuts "Toate legislaturile" into sections, the latest first, rows with no legislature last', () => {
    const sections = committeesLegislatureSections(
      [row('a', { legislature: '2016' }), row('b', { legislature: undefined }), row('c', { legislature: '2024' }), row('d', { legislature: '1990' })],
      ['camera_deputatilor'],
    )
    expect(sections.map((section) => [section.legislature, section.view.total])).toEqual([
      ['2024', 1],
      ['2016', 1],
      ['1990', 1],
      ['', 1],
    ])
  })

  it('counts the committees the type filter leaves out only because they have no type', () => {
    const rows = [row('a'), row('b', { committeeType: undefined }), row('c', { committeeType: undefined, chamber: 'senat' }), row('d', { committeeType: 'joint' })]
    expect(filterCommittees(rows, { chamber: 'all', tip: 'permanent' })).toEqual({ rows: [rows[0]], untypedHidden: 2 })
    expect(filterCommittees(rows, { chamber: 'camera_deputatilor', tip: 'joint' })).toEqual({ rows: [rows[3]], untypedHidden: 1 })
    expect(filterCommittees(rows, { chamber: 'senat', tip: 'all' })).toEqual({ rows: [rows[2]], untypedHidden: 0 })
  })

  it('sets the shared opening of a name apart, the name itself whole', () => {
    expect(splitCommitteeName('Comisia pentru buget, finanţe şi bănci')).toEqual({ lead: 'Comisia pentru ', rest: 'buget, finanţe şi bănci' })
    expect(splitCommitteeName('Comisia de validare')).toEqual({ lead: 'Comisia ', rest: 'de validare' })
    expect(splitCommitteeName('Comitetul pentru egalitate')).toEqual({ lead: '', rest: 'Comitetul pentru egalitate' })
  })
})
