import type { LearningLocale } from '../types'
import { getLearningPaths } from '../utils/paths'
import { learningPageFacts } from './learning-page-facts'

const LANGUAGES: readonly LearningLocale[] = ['ro', 'en']

/**
 * The learning pages in search, by the rule of their own heads (`buildLearningHead`): each path, and each lesson once,
 * at its home path's address and in the languages it has a text in. The hub, the onboarding and the certificates are
 * the reader's own pages.
 */
export function learningSitemapPaths(): readonly string[] {
  const addresses = LANGUAGES.flatMap((lang) =>
    getLearningPaths().flatMap((path) => [
      `/${lang}/learning/${path.id}`,
      ...path.modules.flatMap((module) =>
        module.lessons.flatMap((lesson) => {
          const facts = learningPageFacts({ lang, pathId: path.id, moduleId: module.id, lessonId: lesson.id })
          if (facts?.kind !== 'lesson' || !facts.languages.includes(lang)) return []
          return [`/${lang}/learning/${facts.home.pathId}/${facts.home.moduleId}/${facts.home.lessonId}`]
        }),
      ),
    ]),
  )
  return [...new Set(addresses)]
}
