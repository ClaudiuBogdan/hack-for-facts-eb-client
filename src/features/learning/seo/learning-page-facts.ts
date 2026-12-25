import type { LearningLocale } from '../types'
import { learningContentLocales } from '../utils/module-content-resource'
import { getLearningPaths, getTranslatedText } from '../utils/paths'
import type { LearningPathDefinition } from '../types'
import type { LearningPageFacts } from './learning-head'

type Address = { readonly pathId: string; readonly moduleId: string; readonly lessonId: string }

/**
 * The occurrence a lesson's content belongs to: the path whose module holds its content folder
 * (`citizen-foundations/01-what-is-a-budget` → the `citizen-foundations` module). 23 lesson texts are served under two
 * or three paths; every copy names this one as its canonical (GSC-001 A2). A lesson in one path is its own home.
 */
function homeOf(paths: readonly LearningPathDefinition[], contentDir: string, self: Address): Address {
  const folder = contentDir.split('/')[0]
  for (const path of paths) {
    for (const learningModule of path.modules) {
      if (learningModule.id !== folder) continue
      const lesson = learningModule.lessons.find((candidate) => candidate.contentDir === contentDir)
      if (lesson) return { pathId: path.id, moduleId: learningModule.id, lessonId: lesson.id }
    }
  }
  return self
}

/** A learning page's facts from the static paths, in the page's language; null for a path or lesson they do not hold. */
export function learningPageFacts(input: {
  readonly lang: string
  readonly pathId: string
  readonly moduleId?: string
  readonly lessonId?: string
}): LearningPageFacts | null {
  const locale: LearningLocale = input.lang === 'en' ? 'en' : 'ro'
  // The static catalog, read and validated once for the page (review).
  const paths = getLearningPaths()
  const path = paths.find((candidate) => candidate.id === input.pathId)
  if (!path) return null
  const pathTitle = getTranslatedText(path.title, locale)
  if (input.moduleId === undefined || input.lessonId === undefined) {
    return { kind: 'path', lang: input.lang, pathId: path.id, title: pathTitle, description: getTranslatedText(path.description, locale) }
  }
  const learningModule = path.modules.find((candidate) => candidate.id === input.moduleId)
  const lesson = learningModule?.lessons.find((candidate) => candidate.id === input.lessonId)
  if (!learningModule || !lesson) return null
  const home = homeOf(paths, lesson.contentDir, { pathId: path.id, moduleId: learningModule.id, lessonId: lesson.id })
  const homePath = paths.find((candidate) => candidate.id === home.pathId) ?? path
  return {
    kind: 'lesson',
    lang: input.lang,
    title: getTranslatedText(lesson.title, locale),
    moduleTitle: getTranslatedText(learningModule.title, locale),
    pathTitle,
    description: getTranslatedText(learningModule.description, locale),
    home,
    homePathTitle: getTranslatedText(homePath.title, locale),
    languages: learningContentLocales(lesson.contentDir),
  }
}
