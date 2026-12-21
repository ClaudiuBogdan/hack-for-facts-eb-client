import claudiuBogdan from '@/assets/images/people/gh-claudiubogdan.webp'
import claude from '@/assets/images/people/author-claude.svg'
import codex from '@/assets/images/people/author-codex.svg'
import gemini from '@/assets/images/people/author-gemini.svg'
import type { StudyAuthorId } from '../registry/study-authors'

/**
 * The picture for each author id, for the byline's stacked portraits. An author
 * without one is drawn as their initial. Kept apart from `study-authors.ts` so
 * the author record stays text and no image is pulled in by what only needs a
 * name (the structured data, the editions page).
 *
 * The AI co-authors are drawn as robots in their tools' colours: original
 * illustrations evoking each mark, not the marks themselves.
 */
export const STUDY_AUTHOR_PORTRAITS: Readonly<Partial<Record<StudyAuthorId, string>>> = {
  'claudiu-bogdan': claudiuBogdan,
  claude,
  codex,
  gemini,
}
