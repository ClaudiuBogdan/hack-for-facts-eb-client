import { describe, expect, it } from 'vitest'
import {
  chamberPatch,
  countiesForChamber,
  countyLabel,
  foldAsServer,
  orderSeatsForHemicycle,
  readMembersListState,
  seatMatches,
  toAddressPatch,
  toggleCountyPatch,
  toggleGroupPatch,
  type MembersListConstituency,
  type MembersListQuery,
  type MembersListSeat,
} from './members-list-state'

const NO_FILTER: MembersListQuery = { q: '', chamber: undefined, grup: [], judet: [], page: 1 }

const seat = (overrides: Partial<MembersListSeat>): MembersListSeat => ({
  memberId: '2:2024:1',
  fullName: 'Avrămescu Ştefăniţă-Alin',
  chamber: 'camera',
  groupId: 'aur-camera_deputatilor',
  groupName: 'AUR',
  constituencyName: 'PRAHOVA',
  color: '#000000',
  ...overrides,
})

describe('the address as the list state', () => {
  it('reads today’s keys, one value or several', () => {
    expect(readMembersListState({ q: '  Ana ', chamber: 'senat', grup: 'psd-senat', judet: ['cluj', 'ilfov', 'cluj'], page: 3, find: '1' })).toEqual({
      q: 'Ana',
      chamber: 'senat',
      grup: ['psd-senat'],
      judet: ['cluj', 'ilfov'],
      page: 3,
      find: true,
    })
  })

  it('takes `all` and the votes’ `comun` for no chamber, and anything below page two for page one', () => {
    expect(readMembersListState({ chamber: 'all', page: 0 })).toMatchObject({ chamber: undefined, page: 1, find: false })
    expect(readMembersListState({ chamber: 'comun', find: 1 })).toMatchObject({ chamber: undefined, find: true })
  })
})

describe('a change to the address', () => {
  it('writes a list of one as its value, page one as no key, and lets an old page size go', () => {
    expect(toAddressPatch({ grup: ['psd-senat'], page: 1 })).toEqual({ grup: 'psd-senat', page: undefined, pageSize: undefined })
    expect(toAddressPatch({ judet: ['cluj', 'ilfov'], q: '' })).toEqual({ judet: ['cluj', 'ilfov'], q: undefined, pageSize: undefined })
    expect(toAddressPatch({ find: undefined })).toEqual({ find: undefined, pageSize: undefined })
  })

  it('keeps the groups picked in one chamber and sets the chamber with them', () => {
    const state = { ...NO_FILTER, grup: ['psd-camera_deputatilor'], chamber: 'camera' as const }
    expect(toggleGroupPatch(state, 'pnl-camera_deputatilor')).toEqual({ grup: ['psd-camera_deputatilor', 'pnl-camera_deputatilor'], chamber: 'camera', page: undefined })
    // A group of the other chamber starts the pick again.
    expect(toggleGroupPatch(state, 'pnl-senat')).toEqual({ grup: ['pnl-senat'], chamber: 'senat', page: undefined })
    // Dropping the last one keeps the chamber the reader sees.
    expect(toggleGroupPatch(state, 'psd-camera_deputatilor')).toEqual({ grup: [], chamber: 'camera', page: undefined })
  })

  it('drops, with a new chamber, the groups of the other one', () => {
    const state = { ...NO_FILTER, grup: ['psd-camera_deputatilor'] }
    expect(chamberPatch(state, 'senat')).toEqual({ chamber: 'senat', grup: [], page: undefined })
    expect(chamberPatch(state, undefined)).toEqual({ chamber: undefined, grup: ['psd-camera_deputatilor'], page: undefined })
  })

  it('picks and drops counties', () => {
    expect(toggleCountyPatch({ ...NO_FILTER, judet: ['cluj'] }, 'ilfov')).toEqual({ judet: ['cluj', 'ilfov'], page: undefined })
    expect(toggleCountyPatch({ ...NO_FILTER, judet: ['cluj'] }, 'cluj')).toEqual({ judet: [], page: undefined })
  })
})

describe('the seats the filter lights (the server’s rule)', () => {
  it('folds Romanian letters, cedilla or comma, and case, as the server does', () => {
    expect(foldAsServer('ŞTEFĂNIŢĂ Țînțar')).toBe('stefanita tintar')
  })

  it('needs every word of the name, in any order', () => {
    expect(seatMatches(seat({}), { ...NO_FILTER, q: 'stefanita avram' })).toBe(true)
    expect(seatMatches(seat({}), { ...NO_FILTER, q: 'stefanita popescu' })).toBe(false)
  })

  it('matches a group by id or name, a county by its folded name, and the chamber', () => {
    expect(seatMatches(seat({}), { ...NO_FILTER, grup: ['aur-camera_deputatilor'] })).toBe(true)
    expect(seatMatches(seat({}), { ...NO_FILTER, grup: ['aur-senat'] })).toBe(false)
    expect(seatMatches(seat({ constituencyName: 'CARAŞ-SEVERIN' }), { ...NO_FILTER, judet: ['caras-severin'] })).toBe(true)
    expect(seatMatches(seat({ constituencyName: null }), { ...NO_FILTER, judet: ['prahova'] })).toBe(false)
    expect(seatMatches(seat({}), { ...NO_FILTER, chamber: 'senat' })).toBe(false)
  })
})

describe('the hemicycle’s order', () => {
  it('draws group by group, largest first, the unaffiliated members last, names in the server’s order', () => {
    const seats = [
      seat({ memberId: 'n1', groupId: 'neafiliati-camera_deputatilor' }),
      seat({ memberId: 'p1', groupId: 'pnl-camera_deputatilor' }),
      seat({ memberId: 's1', groupId: 'psd-camera_deputatilor' }),
      seat({ memberId: 'n2', groupId: 'neafiliati-camera_deputatilor' }),
      seat({ memberId: 'n3', groupId: 'neafiliati-camera_deputatilor' }),
      seat({ memberId: 's2', groupId: 'psd-camera_deputatilor' }),
    ]
    expect(orderSeatsForHemicycle(seats).map((entry) => entry.memberId)).toEqual(['s1', 's2', 'p1', 'n1', 'n2', 'n3'])
  })
})

describe('the counties', () => {
  it('changes only the case of the source’s names', () => {
    expect(countyLabel('BISTRIŢA-NĂSĂUD')).toBe('Bistriţa-Năsăud')
    expect(countyLabel('SATU-MARE')).toBe('Satu-Mare')
  })

  it('lists each constituency once, with the mandates of the chamber(s) shown', () => {
    const rows: MembersListConstituency[] = [
      { name: 'ARAD', slug: 'arad', chamber: 'camera', seats: 7, mandates: 8 },
      { name: 'ARAD', slug: 'arad', chamber: 'senat', seats: 3, mandates: 3 },
      { name: 'ALBA', slug: 'alba', chamber: 'camera', seats: 5, mandates: 5 },
    ]
    expect(countiesForChamber(rows, undefined)).toEqual([
      { slug: 'alba', name: 'ALBA', mandates: 5 },
      { slug: 'arad', name: 'ARAD', mandates: 11 },
    ])
    expect(countiesForChamber(rows, 'senat')).toEqual([
      { slug: 'alba', name: 'ALBA', mandates: 0 },
      { slug: 'arad', name: 'ARAD', mandates: 3 },
    ])
  })
})
