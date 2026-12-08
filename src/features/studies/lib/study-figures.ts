import { createModuleLoaderCache } from '@/lib/module-loader-cache'
import type { StudySlug } from '../registry/study-index'
import { studyBundle } from '../registry/study-catalog'
import type { StudyFiguresModule } from '../registry/study-figure-types'

/**
 * Each study's figures, loaded with its article only: the catalogue and the
 * methodology page never load a figure's code.
 */
const cache = createModuleLoaderCache<StudyFiguresModule>()

export function preloadStudyFigures(slug: StudySlug): Promise<StudyFiguresModule> {
  return cache.preload(slug, studyBundle(slug).figures)
}

/** A study's figures once loaded; suspends while they load. */
export function readStudyFigures(slug: StudySlug): StudyFiguresModule {
  return cache.read(slug, studyBundle(slug).figures)
}
