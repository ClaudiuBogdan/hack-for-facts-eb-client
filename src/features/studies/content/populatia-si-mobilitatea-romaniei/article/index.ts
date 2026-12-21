import type { StudyArticleArt } from '../../../registry/study-figure-types'
import { CHAPTER_PICTURES } from './chapter-pictures'
import { StudyCover } from './cover'
import { StudyHighlights } from './highlights'

/**
 * The study's pictures and words around its text (`StudyArticleArt`), exported
 * by its figures module so the article's first render never waits for them.
 */
export const ARTICLE: StudyArticleArt = {
  Cover: StudyCover,
  chapterPictures: CHAPTER_PICTURES,
  Highlights: StudyHighlights,
  // None of them carries a number, and each is found word for word in chapter 4 (`content.test.ts`).
  pullQuotes: [
    { text: { ro: 'domiciliul din acte nu arată unde trăiesc oamenii, iar diferența față de recensământ nu este o creștere' }, phone: false },
    { text: { ro: 'Cifra arată unde lucrează salariații, nu unde locuiesc, și nu măsoară naveta' }, phone: true },
  ],
}
