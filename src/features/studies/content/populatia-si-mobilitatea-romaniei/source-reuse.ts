import type { StudySource } from '../../registry/study-types'

// 21 December 2026. Scope and publisher notices in docs/studies/source-review.md.
// These decisions cover the cited web analysis only. No raw downloads are licensed here.
const withCredit = new Set([
  'HICP', 'EU.time', 'EU.access', 'EU.mode', 'EU.cars', 'SILC', 'FRATE', 'FUA',
  'GISCO.edu', 'ADM.sites', 'GRID',
  'GEO.lau', 'ADM.border', 'R11DATA', 'H7.edu', 'H7.network', 'H7.office',
  'GEO.rail', 'RAIL.astra', 'RAIL.cfr', 'RAIL.ferotrafic', 'RAIL.interregional',
  'RAIL.regio', 'RAIL.softrans', 'RAIL.transferoviar', 'BUS.26',
])

// Explanatory statistics, factual references and our own calculations only.
// No permission inferred to rehost source databases, timetables, maps or documents.
const restricted = new Set([
  'POP105A', 'POP107D', 'FOM104D', 'LOC101B', 'FOM104B', 'SAN101B', 'SAN102C',
  'GOS106B', 'GOS108A', 'GOS110A', 'GOS116A', 'GOS118A', 'R33', 'R32', 'POP310E',
  'POP309E', 'POP301B', 'POP302B', 'POP307A', 'POP308A', 'RU30.housing', 'RU30.jobs',
  'RU30.age', 'BALANCE', 'POP201K', 'POP108D', 'SCL103D', 'SCL105B', 'POP206J',
  'POP321C', 'POP320C', 'POP201J', 'POP201M', 'POP106A', 'POP218A', 'POP311A',
  'R101', 'R41', 'R11', 'R516', 'R519', 'LOC104B', 'H7.build', 'H7.stock',
  'H7.staff', 'TUR102C', 'H7.jobs', 'H7.sectors',
  'FXB.history', 'FXB', 'MAI', 'MAI.rule', 'MS', 'ADM26', 'H7.filings', 'NOTE',
  'AIR', 'TFC', 'LY.vicovu', 'LY.radauti', 'OSM',
  'BUS.1', 'BUS.2', 'BUS.3', 'BUS.4', 'BUS.5', 'BUS.6', 'BUS.7', 'BUS.8', 'BUS.9',
  'BUS.10', 'BUS.11', 'BUS.12', 'BUS.13', 'BUS.14', 'BUS.15', 'BUS.16', 'BUS.17',
  'BUS.18', 'BUS.19', 'BUS.20', 'BUS.21', 'BUS.22', 'BUS.23', 'BUS.24', 'BUS.25',
  'BUS.27', 'BUS.28', 'BUS.29', 'BUS.30',
])

export function editorialReuse(id: string): StudySource['reuse'] {
  if (id === 'OSRM' || id === 'VALHALLA') return 'open'
  if (withCredit.has(id)) return 'attribution'
  if (restricted.has(id)) return 'restricted'
  return 'unverified'
}
