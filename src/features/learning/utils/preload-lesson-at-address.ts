import type { LearningLocale } from '../types'
import { preloadModuleContent } from './module-content-resource'
import { getLearningPathById } from './paths'

const LESSON_ADDRESS = /^\/(ro|en)\/learning\/([^/]+)\/([^/]+)\/([^/]+)\/?$/u

/**
 * The text of the lesson in the address, read before the browser takes the server's page over (the router waits for a
 * component's `preload`, not for a loader): the lesson is then drawn at once over the same markup. Without it the text
 * would still be on its way when the reader's progress arrives, and React would drop the served lesson for a skeleton.
 */
export async function preloadLessonAtAddress(pathname: string): Promise<void> {
  const [, locale, pathId, moduleId, lessonId] = LESSON_ADDRESS.exec(pathname) ?? []
  if (!locale) return
  const lesson = getLearningPathById(decodeURIComponent(pathId))
    ?.modules.find((module) => module.id === decodeURIComponent(moduleId))
    ?.lessons.find((candidate) => candidate.id === decodeURIComponent(lessonId))
  // A text that does not load is the page's own to say.
  if (lesson) await preloadModuleContent({ contentDir: lesson.contentDir, locale: locale as LearningLocale }).catch(() => undefined)
}
