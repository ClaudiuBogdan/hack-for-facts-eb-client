/**
 * What a recording must not keep: an independent candidate's name. The elections API serves an independent (a person,
 * `competitor.kind === 'independent'`) by their ballot label, and its competitor key spells the name; a fixture is
 * committed to a public repository, so the recorder writes the API's own placeholder, `~independent`, in their place
 * (root, 28 November 2026). The independents' bucket (`independents_bucket`) already carries the placeholder.
 * `src/features/elections/analytics/lib/fixtures-privacy.test.ts` checks every elections fixture for the same.
 */

const PLACEHOLDER = '~independent'

/** The competitor fields that can spell a person's name. */
const NAMED = ['label', 'reportedLabel', 'actorKey', 'key']

/** A copy of a GraphQL answer with every independent candidate's name replaced by the placeholder. */
export function redactPeople(value) {
  if (Array.isArray(value)) return value.map(redactPeople)
  if (!value || typeof value !== 'object') return value
  const copy = {}
  for (const [field, child] of Object.entries(value)) copy[field] = redactPeople(child)
  if (copy.candidate && typeof copy.candidate === 'object') {
    copy.candidate = { label: 'CANDIDAT EXEMPLU' }
  }
  if (copy.competitor && typeof copy.competitor === 'object' && copy.competitor.kind === 'independent') {
    for (const field of NAMED) {
      if (typeof copy.competitor[field] === 'string' && !copy.competitor[field].startsWith('~')) copy.competitor[field] = PLACEHOLDER
    }
  }
  return copy
}
