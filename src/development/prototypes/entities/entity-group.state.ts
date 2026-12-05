/**
 * The group page prototype's address: the pure parse of a dashed CUI list, the presets, and the URL state.
 * The real page carries the CUIs in its path (`/entities/group/<CUIs>`); the prototype reads them from `?grup=`
 * or `?cuis=`. Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'
import { normalizeChallengeEntityMapPreviewKey, type ChallengeEntityMapPreviewKey } from '@/features/challenges/components/analysis/challenge-entity-map-preview-keys'
import { monthSearchValue } from '@/lib/router-search'
import type { ReportPeriodType, TMonth, TQuarter } from '@/schemas/reporting'
import { defaultYearRange, DEFAULT_SELECTED_YEAR } from '@/schemas/charts'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

/** The most members a group may have (owner, 5 Dec: one client constant, 100 to start). */
export const MAX_GROUP_MEMBERS = 100

/** The longest `?name=` kept. */
export const MAX_GROUP_NAME_LENGTH = 80

// ──────────────────────────────────────────────────────────── parse ──

export type ParsedGroupCuis = {
  /** Valid codes, canonical, without duplicates, sorted ascending as numbers. */
  readonly cuis: readonly string[]
  /** The parts that are not a CUI at all, as written. */
  readonly malformed: readonly string[]
  /** The canonical codes written more than once (each named once). */
  readonly duplicates: readonly string[]
}

/** A dashed list („4267117-4505359") read part by part with `canonicalEntityCui`. Empty parts are ignored. */
export function parseGroupCuis(raw: string): ParsedGroupCuis {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  const malformed: string[] = []
  for (const part of raw.split('-')) {
    const trimmed = part.trim()
    if (trimmed === '') continue
    const cui = canonicalEntityCui(trimmed)
    if (cui === null) {
      malformed.push(trimmed)
      continue
    }
    if (seen.has(cui)) duplicates.add(cui)
    else seen.add(cui)
  }
  const cuis = [...seen].sort((a, b) => Number(a) - Number(b))
  return { cuis, malformed, duplicates: [...duplicates] }
}

/** The address the real page will answer at: sorted, deduplicated, dashed. */
export const groupPath = (cuis: readonly string[]): string => `/entities/group/${cuis.join('-')}`

// ────────────────────────────────────────────────────────── presets ──

const BUCHAREST = '4267117-4505359-4204038-4420465-4316422-4433953-4340730'

/** Raw dashed lists, so every preset goes through the same parse as a typed address. */
export const GROUP_PRESETS = [
  { key: 'bucuresti', label: () => t`București cu sectoare`, raw: BUCHAREST, name: 'București cu sectoare' },
  { key: 'cluj', label: () => t`Zona Cluj-Napoca (7 primării)`, raw: '4305857-4485391-4485243-4485421-4378751-4923998-4354507', name: null },
  { key: 'subordonat', label: () => t`Primărie + o instituție subordonată`, raw: '4267117-15531230', name: null },
  { key: 'gresit', label: () => t`Cu coduri greșite`, raw: `${BUCHAREST}-1590082-999999991-abc-4267117`, name: null },
  { key: 'unul', label: () => t`Prea puține`, raw: '4267117-999999991', name: null },
] as const satisfies readonly { readonly key: string; readonly label: () => string; readonly raw: string; readonly name: string | null }[]

export type GroupPreset = (typeof GROUP_PRESETS)[number]
export type GroupPresetKey = GroupPreset['key']

// ─────────────────────────────────────────────────────── URL state ──

export type GroupReportType = 'PRINCIPAL_AGGREGATED' | 'DETAILED'
export type GroupMeasure = 'total' | 'per_capita'

export type GroupState = {
  /** The preset in use, or null when `?cuis=` overrides it. */
  readonly preset: GroupPreset | null
  readonly parsed: ParsedGroupCuis
  readonly name: string | null
  readonly year: number
  readonly periodType: ReportPeriodType
  readonly quarter: TQuarter
  readonly month: TMonth
  readonly reportType: GroupReportType
  readonly measure: GroupMeasure
  readonly cap: number
  /** `?harta=`: the map kind (expenses, income, balance, local-taxes), as the entity page's map switch. */
  readonly mapKey: ChallengeEntityMapPreviewKey
}

export type GroupStatePatch = {
  readonly grup?: GroupPresetKey
  readonly year?: number
  readonly periodType?: ReportPeriodType
  readonly quarter?: TQuarter
  readonly month?: TMonth
  readonly reportType?: GroupReportType
  readonly measure?: GroupMeasure
  readonly mapKey?: ChallengeEntityMapPreviewKey
}

/** Search values arrive JSON-parsed: „4267117" is a number, „true" a boolean. Only strings and numbers are text. */
const asText = (value: unknown): string | null => (typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : null)

const asInteger = (value: unknown): number | null => {
  const text = asText(value)
  if (text === null || !/^\d{1,4}$/u.test(text.trim())) return null
  return Number(text.trim())
}

const PERIOD_TYPES: readonly ReportPeriodType[] = ['YEAR', 'QUARTER', 'MONTH']
const QUARTERS: readonly TQuarter[] = ['Q1', 'Q2', 'Q3', 'Q4']
const MONTHS: readonly TMonth[] = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']

/** `?period=`, `?quarter=`, `?month=` as the entity page reads them; `?month=03` arrives as the number 3. */
export function readPeriod(search: Readonly<Record<string, unknown>>): { readonly periodType: ReportPeriodType; readonly quarter: TQuarter; readonly month: TMonth } {
  const month = monthSearchValue(search.month)
  return {
    periodType: PERIOD_TYPES.find((entry) => entry === search.period) ?? 'YEAR',
    quarter: QUARTERS.find((entry) => entry === search.quarter) ?? 'Q1',
    month: MONTHS.find((entry) => entry === month) ?? '01',
  }
}

/** Plain text, one line, at most 80 characters; empty is no name. */
export function cleanGroupName(value: unknown): string | null {
  const text = asText(value)
  if (text === null) return null
  // eslint-disable-next-line no-control-regex -- control characters are dropped from a title on purpose
  const flat = text.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim()
  const cut = Array.from(flat).slice(0, MAX_GROUP_NAME_LENGTH).join('').trim()
  return cut === '' ? null : cut
}

/** Read from a plain search object (pure, so a test can feed it). */
export function readGroupState(search: Readonly<Record<string, unknown>>): GroupState {
  const preset = GROUP_PRESETS.find((entry) => entry.key === search.grup) ?? GROUP_PRESETS[0]
  const override = asText(search.cuis)
  const usesOverride = override !== null && override.trim() !== ''
  const year = asInteger(search.year)
  const cap = asInteger(search.max)
  return {
    preset: usesOverride ? null : preset,
    parsed: parseGroupCuis(usesOverride ? override : preset.raw),
    name: search.name !== undefined ? cleanGroupName(search.name) : usesOverride ? null : preset.name,
    year: year !== null && year >= defaultYearRange.start && year <= defaultYearRange.end ? year : DEFAULT_SELECTED_YEAR,
    ...readPeriod(search),
    reportType: search.raport === 'detaliat' ? 'DETAILED' : 'PRINCIPAL_AGGREGATED',
    measure: search.masura === 'locuitor' ? 'per_capita' : 'total',
    cap: cap !== null && cap >= 1 ? cap : MAX_GROUP_MEMBERS,
    mapKey: normalizeChallengeEntityMapPreviewKey(asText(search.harta) ?? undefined),
  }
}

export function useGroupState(): GroupState & { readonly update: (patch: GroupStatePatch) => void } {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const update = useCallback(
    (patch: GroupStatePatch) => {
      void navigate({
        to: '.',
        search: (previous: Record<string, unknown>) => {
          const next: Record<string, unknown> = { ...previous }
          if (patch.grup !== undefined) {
            next.grup = patch.grup
            delete next.cuis
            delete next.name
          }
          if (patch.year !== undefined) next.year = patch.year
          if (patch.periodType !== undefined) next.period = patch.periodType
          if (patch.quarter !== undefined) next.quarter = patch.quarter
          if (patch.month !== undefined) next.month = patch.month
          // Only the keys the period type uses: a year link carries no stale quarter or month.
          if (next.period === 'YEAR' || next.period === undefined) {
            delete next.period
            delete next.quarter
            delete next.month
          } else if (next.period === 'QUARTER') delete next.month
          else delete next.quarter
          if (patch.reportType !== undefined) next.raport = patch.reportType === 'DETAILED' ? 'detaliat' : 'principal'
          if (patch.measure !== undefined) next.masura = patch.measure === 'per_capita' ? 'locuitor' : 'total'
          if (next.grup === 'bucuresti') delete next.grup
          if (next.year === DEFAULT_SELECTED_YEAR) delete next.year
          if (next.raport === 'principal') delete next.raport
          if (next.masura === 'total') delete next.masura
          if (patch.mapKey !== undefined) next.harta = patch.mapKey
          if (next.harta === 'expenses') delete next.harta
          return next
        },
        replace: true,
        resetScroll: false,
      })
    },
    [navigate],
  )
  return { ...readGroupState(search), update }
}
