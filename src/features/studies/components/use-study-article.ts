import { readStudyFigures } from '../lib/study-figures'
import { resolveChapterContent } from '../lib/study-chapter-content'
import type { StudyArticleArt } from '../registry/study-figure-types'
import { useStudy } from './use-study'

const NO_ART: StudyArticleArt = { chapterPictures: {}, pullQuotes: [] }

/** The study's own pictures and words around the article (`ARTICLE` in its figures module, preloaded with the article). */
export function useStudyArticleArt(): StudyArticleArt {
  const { study } = useStudy()
  return readStudyFigures(study.slug).ARTICLE ?? NO_ART
}

/** The ids of the chapters whose prose exists in the article's language. */
export function useWrittenChapterIds(): ReadonlySet<string> {
  const { study, locale } = useStudy()
  return new Set(study.chapters.filter((chapter) => resolveChapterContent(study.slug, chapter.id, locale)).map((chapter) => chapter.id))
}
