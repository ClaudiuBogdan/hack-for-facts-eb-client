import { i18n } from '@lingui/core'
import { mockAllIsIntersecting } from 'react-intersection-observer/test-utils'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getChallengeEntityMapPreviewDefinition } from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import { DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY } from '@/features/challenges/components/analysis/challenge-entity-map-preview-keys'
import { parseAdvancedMapAnalyticsUrlState, type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import type { ReportPeriodInput } from '@/schemas/reporting'
import { render, screen } from '@/test/test-utils'
import type { GroupIdentity } from '../api/group-queries'
import type { GroupView } from '../lib/group-search'
import { groupMapState, splitMembersByMap } from '../lib/group-map'
import { GroupMapSection } from './group-map'

type GeoResult = { data: unknown; isError: boolean; refetch: () => void }

const navigateMock = vi.fn()
const geoJsonMock = vi.fn<(type: string, options?: { enabled?: boolean }) => GeoResult>()
const cardPropsMock = vi.fn()
const lingui = vi.hoisted(() => ({ locale: 'en' }))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigateMock,
}))
// Lingui's language, set apart from the page's: the section must take the page's (its `locale` prop), not this one.
vi.mock('@lingui/react', async (importOriginal) => {
  const original = await importOriginal<typeof import('@lingui/react')>()
  return {
    ...original,
    useLingui: () => {
      const value = original.useLingui()
      return { ...value, i18n: { ...value.i18n, locale: lingui.locale } }
    },
  }
})
vi.mock('@/hooks/useGeoJson', () => ({ useGeoJsonData: (type: string, options?: { enabled?: boolean }) => geoJsonMock(type, options) }))
// The map draws nothing in jsdom: the section's own decisions are under test, and the card's props.
vi.mock('@/features/advanced-map-analytics/components/map-analytics-public-preview-card', () => ({
  MapAnalyticsPublicPreviewCard: (props: Record<string, unknown>) => {
    cardPropsMock(props)
    return <div data-testid="group-map-card" />
  },
}))

const uat = (cui: string, name: string, code: string | null, category = 'uat_sector'): GroupIdentity => ({ cui, name, isUat: true, category, territorialSirutaCode: code, localityName: null, countyName: null })
const institution = (cui: string, name: string): GroupIdentity => ({ cui, name, isUat: false, category: 'public_institution', territorialSirutaCode: null, localityName: null, countyName: null })

const SECTORS: readonly GroupIdentity[] = [
  uat('4505359', 'SECTORUL 1 AL MUNICIPIULUI BUCUREȘTI', '179141'),
  uat('4420465', 'SECTORUL 2 AL MUNICIPIULUI BUCUREȘTI', '179150'),
  uat('4433953', 'SECTORUL 3 AL MUNICIPIULUI BUCUREȘTI', '179169'),
  uat('4316422', 'SECTORUL 4 AL MUNICIPIULUI BUCUREȘTI', '179178'),
  uat('4340730', 'SECTORUL 5 AL MUNICIPIULUI BUCUREȘTI', '179187'),
  uat('4204038', 'SECTORUL 6 AL MUNICIPIULUI BUCUREȘTI', '179196'),
]
const CITY_HALL = uat('4267117', 'MUNICIPIUL BUCUREȘTI', '179132', 'uat_municipality')
const COUNTY_COUNCIL = uat('4288110', 'JUDEȚUL CLUJ', '12', 'uat_county')

/** A small square per code: the UAT GeoJSON's shape (`natcode`), without the City Hall's code. */
function geoJson(codes: readonly string[]) {
  return {
    type: 'FeatureCollection',
    features: codes.map((code, index) => {
      const west = 26 + index * 0.01
      const east = west + 0.01
      return {
        type: 'Feature',
        properties: { natcode: code, name: `UAT ${code}` },
        geometry: { type: 'Polygon', coordinates: [[[west, 44.4], [east, 44.4], [east, 44.41], [west, 44.41], [west, 44.4]]] },
      }
    }),
  }
}
const SECTOR_CODES = SECTORS.map((member) => member.territorialSirutaCode ?? '')

const VIEW: GroupView = {
  name: null,
  year: 2025,
  periodType: 'YEAR',
  quarter: 'Q1',
  month: '01',
  reportType: 'PRINCIPAL_AGGREGATED',
  measure: 'total',
  mapKey: DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY,
  excludeTransfers: false,
}
const REPORT_PERIOD: ReportPeriodInput = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }

/** The section, near the screen unless told otherwise. */
function renderSection(members: readonly GroupIdentity[], view: GroupView = VIEW, locale: 'ro' | 'en' = 'en', near = true) {
  const section = render(
    <GroupMapSection members={members} title="Grup de 7 instituții publice" view={view} reportPeriod={REPORT_PERIOD} periodLabel="2025" locale={locale} onMapKeyChange={vi.fn()} />,
  )
  mockAllIsIntersecting(near)
  return section
}

beforeEach(() => {
  lingui.locale = 'en'
  navigateMock.mockReset()
  cardPropsMock.mockReset()
  geoJsonMock.mockReset()
  geoJsonMock.mockReturnValue({ data: geoJson(SECTOR_CODES), isError: false, refetch: vi.fn() })
})

describe('splitMembersByMap', () => {
  it('puts the six sectors on the map, and the City Hall (no shape) and a county council off it', () => {
    const codes = new Set([...SECTOR_CODES, '12'])
    const { on, off } = splitMembersByMap([CITY_HALL, ...SECTORS, COUNTY_COUNCIL], codes)
    expect(on.map((member) => member.cui)).toEqual(SECTORS.map((member) => member.cui))
    expect(off.map((member) => member.cui)).toEqual([CITY_HALL.cui, COUNTY_COUNCIL.cui])
  })

  it('keeps an institution that is no UAT off the map', () => {
    const { on, off } = splitMembersByMap([institution('1', 'DIRECȚIA A')], new Set(SECTOR_CODES))
    expect(on).toEqual([])
    expect(off).toHaveLength(1)
  })
})

describe('groupMapState', () => {
  it('adds one inactive workspace holding the codes, and leaves the series on the whole map', () => {
    const definition = getChallengeEntityMapPreviewDefinition(DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY).mapState
    const state: AdvancedMapAnalyticsUrlState = groupMapState(definition, 'Grupul meu', ['179141', '179150'])

    expect(parseAdvancedMapAnalyticsUrlState(state)).toEqual(state)
    expect(state.activeGroupWorkspaceId).toBeUndefined()
    expect(state.series.length).toBe(definition.series.length)
    expect(state.series.every((series) => series.groupWorkspaceId === undefined)).toBe(true)
    expect(state.groupWorkspaces).toEqual([
      expect.objectContaining({
        id: 'entity-group',
        groups: [expect.objectContaining({ id: 'entity-group-members', label: 'Grupul meu', memberSirutaCodes: ['179141', '179150'] })],
      }),
    ])
  })
})

describe('groupMapState with the longest name', () => {
  it('keeps an 80-character name as the label (the schema takes any label)', () => {
    const name = 'Ă'.repeat(80)
    const definition = getChallengeEntityMapPreviewDefinition(DEFAULT_CHALLENGE_ENTITY_MAP_PREVIEW_KEY).mapState
    const state = groupMapState(definition, name, ['179141'])
    expect(state.groupWorkspaces[0]?.label).toBe(name)
    expect(state.groupWorkspaces[0]?.groups[0]?.label).toBe(name)
  })
})

describe('GroupMapSection', () => {
  it('names the members in place of the map for two directorates, and never reads the GeoJSON', () => {
    renderSection([institution('1', 'DIRECȚIA A'), institution('2', 'DIRECȚIA B')])
    expect(screen.getByTestId('entity-group-map-off')).toHaveTextContent(/^2 din 2 instituții nu au un teritoriu pe hartă: Direcția A, Direcția B$/u)
    expect(screen.queryByTestId('entity-group-map')).not.toBeInTheDocument()
    expect(geoJsonMock).toHaveBeenCalled()
    expect(geoJsonMock.mock.calls.every(([, options]) => options?.enabled === false)).toBe(true)
    expect(cardPropsMock).not.toHaveBeenCalled()
  })

  it('starts the map only near the screen, fitted to the members from the first draw', async () => {
    geoJsonMock.mockImplementation((_type, options) => ({ data: options?.enabled ? geoJson(SECTOR_CODES) : undefined, isError: false, refetch: vi.fn() }))
    renderSection(SECTORS, VIEW, 'en', false)
    // Its place and its buttons are there; nothing is asked for.
    expect(screen.getByText('Loading map...')).toBeInTheDocument()
    expect(screen.getByTestId('entity-group-map')).toHaveAttribute('data-map-members', '')
    expect(geoJsonMock.mock.calls.every(([, options]) => options?.enabled === false)).toBe(true)

    mockAllIsIntersecting(true)
    await screen.findByTestId('group-map-card')
    const first = cardPropsMock.mock.calls[0]?.[0] as { mapCenterOverride?: [number, number] }
    expect(first.mapCenterOverride?.[0]).toBeCloseTo(44.405, 2)
    expect(first.mapCenterOverride?.[1]).toBeCloseTo(26.03, 1)
  })

  it('draws no map far from the screen, even with the GeoJSON already here', async () => {
    renderSection(SECTORS, VIEW, 'en', false)
    expect(screen.getByText('Loading map...')).toBeInTheDocument()
    // Long enough for the card's own code, which a wrong start would load.
    await import('@/features/advanced-map-analytics/components/map-analytics-public-preview-card')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(cardPropsMock).not.toHaveBeenCalled()
  })

  it('holds the off-map line’s place, unseen, until the GeoJSON is here', () => {
    geoJsonMock.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })
    renderSection([CITY_HALL, ...SECTORS, institution('1', 'DIRECȚIA A')])
    const line = screen.getByTestId('entity-group-map-off')
    expect(line).toHaveTextContent(/^2 din 8 /u)
    expect(line.parentElement).toHaveClass('invisible')
  })

  it('shows the off-map line once the GeoJSON is here', async () => {
    renderSection([CITY_HALL, ...SECTORS])
    await screen.findByTestId('group-map-card')
    expect(screen.getByTestId('entity-group-map-off').parentElement).not.toHaveClass('invisible')
  })

  it('says a failed read only near the screen, so one left by another page is tried again', () => {
    geoJsonMock.mockReturnValue({ data: undefined, isError: true, refetch: vi.fn() })
    renderSection(SECTORS, VIEW, 'en', false)
    expect(screen.getByTestId('entity-group-map')).toBeInTheDocument()
    expect(screen.queryByText('Nu am putut încărca harta.')).not.toBeInTheDocument()

    mockAllIsIntersecting(true)
    expect(screen.getByText('Nu am putut încărca harta.')).toBeInTheDocument()
  })

  it('names the members in place of the map when none has a shape on it', () => {
    renderSection([CITY_HALL, uat('9', 'COMUNA FĂRĂ FORMĂ', '1')])
    expect(screen.getByTestId('entity-group-map-off')).toHaveTextContent(/^2 din 2 instituții nu au un teritoriu pe hartă: Municipiul Bucure[sș]ti, Comuna /u)
    expect(screen.queryByTestId('entity-group-map')).not.toBeInTheDocument()
    expect(cardPropsMock).not.toHaveBeenCalled()
  })

  it('names the one member off the map, with the verb in the singular', async () => {
    renderSection([CITY_HALL, ...SECTORS])
    const line = await screen.findByTestId('entity-group-map-off')
    expect(line).toHaveTextContent(/^1 din 7 instituții nu are un teritoriu pe hartă: Municipiul Bucure[sș]ti$/u)
  })

  it('names three of five members off the map, then the rest as a count', async () => {
    const offMap = ['A', 'B', 'C', 'D', 'E'].map((letter, index) => institution(String(index + 10), `DIRECȚIA ${letter}`))
    renderSection([SECTORS[0] as GroupIdentity, ...offMap])
    const line = await screen.findByTestId('entity-group-map-off')
    expect(line).toHaveTextContent(/^5 din 6 instituții nu au un teritoriu pe hartă: Direcția A, Direcția B, Direcția C și încă 2$/u)
  })

  it('shows no off-map line when every member is on the map', async () => {
    renderSection(SECTORS)
    await screen.findByTestId('group-map-card')
    expect(screen.queryByTestId('entity-group-map-off')).not.toBeInTheDocument()
  })

  it('gives the card the on-map codes, an outline, no active workspace, and the view fitted to the members', async () => {
    renderSection([CITY_HALL, ...SECTORS], { ...VIEW, measure: 'per_capita' })
    await screen.findByTestId('group-map-card')
    const props = cardPropsMock.mock.lastCall?.[0] as {
      outlineGroupWorkspaceId?: string
      mapStateDefinition: AdvancedMapAnalyticsUrlState
      normalizationOverride?: string
      mapZoomOverride?: number
      mapCenterOverride?: [number, number]
    }
    expect(props.outlineGroupWorkspaceId).toBe('entity-group')
    expect(props.normalizationOverride).toBe('per_capita')
    expect(props.mapStateDefinition.activeGroupWorkspaceId).toBeUndefined()
    expect(props.mapStateDefinition.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(SECTOR_CODES)
    // The six squares lie around 44.4 N, 26 E.
    expect(props.mapCenterOverride?.[0]).toBeCloseTo(44.405, 2)
    expect(props.mapCenterOverride?.[1]).toBeCloseTo(26.03, 1)
    expect(props.mapZoomOverride).toBeGreaterThan(7)
  })

  it('names the map and its series in the page’s language', async () => {
    lingui.locale = 'en'
    renderSection(SECTORS)
    await screen.findByTestId('group-map-card')
    const english = cardPropsMock.mock.lastCall?.[0] as { mapNameOverride: string; mapStateDefinition: AdvancedMapAnalyticsUrlState }
    expect(english.mapNameOverride).toBe('Expenses by UAT (2025)')
    expect(english.mapStateDefinition.series.map((series) => series.label)).toContain('Expenses')
  })

  it('takes the page’s language from its prop, whatever Lingui holds', async () => {
    lingui.locale = 'en'
    renderSection(SECTORS, VIEW, 'ro')
    await screen.findByTestId('group-map-card')
    const romanian = cardPropsMock.mock.lastCall?.[0] as { mapNameOverride: string }
    expect(romanian.mapNameOverride).toBe('Cheltuieli UAT (2025)')
  })

  it('shows the map’s description while it loads in Romanian only, as the entity page', () => {
    geoJsonMock.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })
    const { container, unmount } = renderSection(SECTORS, VIEW, 'ro')
    expect(container.querySelector('p.line-clamp-3')?.textContent).toBe('Harta prezintă cheltuielile UAT din România pentru perioada 2025.')
    unmount()

    const english = renderSection(SECTORS, VIEW, 'en')
    expect(english.container.querySelector('p.line-clamp-3')).toBeNull()
    expect(screen.getByText('Loading map...')).toBeInTheDocument()
  })

  it('opens a locality’s entity page with the period, report kind and measure', async () => {
    renderSection(SECTORS, { ...VIEW, periodType: 'QUARTER', quarter: 'Q3', reportType: 'DETAILED' })
    await screen.findByTestId('group-map-card')
    const props = cardPropsMock.mock.lastCall?.[0] as { onEntityCuiSelect: (selection: { entityCui: string; entityName?: string }) => void }
    props.onEntityCuiSelect({ entityCui: '4305857', entityName: 'Cluj-Napoca' })
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '/entities/$cui',
        params: { cui: '4305857' },
        search: expect.objectContaining({ year: 2025, period: 'QUARTER', quarter: 'Q3', report_type: 'DETAILED', normalization: 'total' }),
      }),
    )
  })
})

describe('the off-map line in Romanian', () => {
  // Romanian plural rules („7 instituții", „25 de instituții"), as the page renders them for a Romanian reader.
  const locale = Object.getOwnPropertyDescriptor(i18n, 'locale')
  beforeAll(() => {
    Object.defineProperty(i18n, 'locale', { value: 'ro', configurable: true })
  })
  afterAll(() => {
    if (locale) Object.defineProperty(i18n, 'locale', locale)
  })

  it('agrees with both numbers: one of seven', async () => {
    renderSection([CITY_HALL, ...SECTORS], VIEW, 'ro')
    expect(await screen.findByTestId('entity-group-map-off')).toHaveTextContent(/^1 din 7 instituții nu are un teritoriu pe hartă: Municipiul Bucure[sș]ti$/u)
  })

  it('agrees with both numbers: „de" from twenty up', async () => {
    const codes = Array.from({ length: 24 }, (_, index) => String(900_001 + index))
    geoJsonMock.mockReturnValue({ data: geoJson(codes), isError: false, refetch: vi.fn() })
    const onMap = codes.map((code, index) => uat(String(5_000_001 + index), `COMUNA ${String(index + 1)}`, code, 'uat_commune'))
    renderSection([CITY_HALL, ...onMap], VIEW, 'ro')
    expect(await screen.findByTestId('entity-group-map-off')).toHaveTextContent(/^1 din 25 de instituții nu are un teritoriu pe hartă: Municipiul Bucure[sș]ti$/u)
  })

  it('agrees with both numbers: several of twenty-five', () => {
    const offMap = Array.from({ length: 25 }, (_, index) => institution(String(6_000_001 + index), `DIRECȚIA ${String(index + 1)}`))
    renderSection(offMap, VIEW, 'ro')
    expect(screen.getByTestId('entity-group-map-off')).toHaveTextContent(/^25 din 25 de instituții nu au un teritoriu pe hartă: Direcția 1, Direcția 2, Direcția 3 și încă 22$/u)
  })
})
