/**
 * The group page's address rules: the dashed CUI list in the path, its canonical spelling, and the `?name=` title.
 * Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 */
import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'

/** The most members a group may have (owner, 5 Dec: one client constant, 100 to start). */
export const MAX_GROUP_MEMBERS = 100

/** The longest `?name=` kept. */
export const MAX_GROUP_NAME_LENGTH = 80

export type ParsedGroupCuis = {
  /** Valid codes, canonical, without duplicates, sorted ascending as numbers. */
  readonly cuis: readonly string[]
  /** The parts that are not a CUI at all, as written, in address order, each once. */
  readonly rejected: readonly string[]
  /** The raw value already spells `cuis.join('-')`: any other spelling redirects to it. */
  readonly isCanonical: boolean
}

/** A dashed list („4267117-4505359") read part by part with `canonicalEntityCui`. Empty parts are ignored. */
export function parseGroupCuis(raw: string): ParsedGroupCuis {
  const seen = new Set<string>()
  const rejected = new Set<string>()
  for (const part of raw.split('-')) {
    const trimmed = part.trim()
    if (trimmed === '') continue
    const cui = canonicalEntityCui(trimmed)
    if (cui === null) rejected.add(trimmed)
    else seen.add(cui)
  }
  // The cap is the page's decision, not the parser's: every code is returned.
  const cuis = [...seen].sort((a, b) => Number(a) - Number(b))
  return { cuis, rejected: [...rejected], isCanonical: raw === cuis.join('-') }
}

/** The page's address: sorted, deduplicated, dashed. */
export const groupPath = (cuis: readonly string[]): string => `/entities/group/${cuis.join('-')}`

/** Plain text, one line, at most 80 characters; empty or not a string is no name. Rendered as text, never markup. */
export function cleanGroupName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  // eslint-disable-next-line no-control-regex -- control characters are dropped from a title on purpose
  const flat = value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim()
  const cut = Array.from(flat).slice(0, MAX_GROUP_NAME_LENGTH).join('').trim()
  return cut === '' ? null : cut
}
