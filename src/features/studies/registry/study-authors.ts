import type { StudyAuthor } from './study-types'

/**
 * Every author a study can credit, by id. A study lists the ids it credits, in
 * byline order (`STUDY.authors`); the picture for each id lives with the
 * components (`study-author-portraits.ts`), so this record stays text.
 *
 * Only content imports this file, never the start-up path (the route-weight
 * test's `studies` allowlist).
 */
export const STUDY_AUTHORS = {
  'claudiu-bogdan': {
    id: 'claudiu-bogdan',
    name: 'Claudiu Constantin Bogdan',
    kind: 'person',
    url: 'https://github.com/ClaudiuBogdan',
  },
  claude: { id: 'claude', name: 'Claude', kind: 'ai' },
  codex: { id: 'codex', name: 'Codex', kind: 'ai' },
  gemini: { id: 'gemini', name: 'Gemini', kind: 'ai' },
} as const satisfies Record<string, StudyAuthor>

export type StudyAuthorId = keyof typeof STUDY_AUTHORS

/** The authors for a list of ids, in the given order. */
export function studyAuthors(ids: readonly StudyAuthorId[]): readonly StudyAuthor[] {
  return ids.map((id) => STUDY_AUTHORS[id])
}
