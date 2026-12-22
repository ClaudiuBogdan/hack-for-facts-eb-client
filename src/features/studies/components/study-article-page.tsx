import { Trans } from '@lingui/react/macro'
import { studyTextLocale, type StudyPageData } from '../lib/study-page-loader'
import type { StudyChapter, StudyLocale } from '../registry/study-types'
import { StudyArticleContents } from './study-article-contents'
import { StudyArticleCover } from './study-article-cover'
import { StudyArticleFooter, StudyExplorerCall } from './study-article-end'
import { StudyChapterSection } from './study-chapter-section'
import { StudyProvider } from './study-context'
import { StudyDraftNotice } from './study-draft-notice'
import { STUDY_ARTICLE_ANCHOR } from './study-links'
import { StudyReadingBar } from './study-reading-bar'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE } from './study-theme'
import { useStudy } from './use-study'
import { useStudyArticleArt, useWrittenChapterIds } from './use-study-article'

const HIGHLIGHTS_TITLE_ID = 'date-interesante-titlu'

/** The study's band of highlights (`ARTICLE.Highlights`), after the contents and before the first chapter, headed like a chapter row. */
function HighlightsBand() {
  const { locale } = useStudy()
  const { Highlights } = useStudyArticleArt()
  if (!Highlights) return null
  return (
    <section aria-labelledby={HIGHLIGHTS_TITLE_ID} className="border-t">
      <div className={`${STUDY_ARTICLE_LAYOUT.page} pt-5 pb-10 @4xl/article:pb-14`}>
        <p className={STUDY_ARTICLE_TYPE.bandLabel}>
          <Trans>Câteva date interesante</Trans>
        </p>
        <Highlights locale={locale} titleId={HIGHLIGHTS_TITLE_ID} />
      </div>
    </section>
  )
}

/** The chapters in order, with the call to the explorer after the last written one (after all of them while none is written). */
function Chapters({ written }: { readonly written: ReadonlySet<string> }) {
  const { study } = useStudy()
  const writtenAt = study.chapters.flatMap((chapter, index) => (written.has(chapter.id) ? [index] : []))
  const callAfter = writtenAt[writtenAt.length - 1] ?? study.chapters.length - 1
  const section = (chapter: StudyChapter) => <StudyChapterSection key={chapter.id} chapter={chapter} written={written.has(chapter.id)} />
  return (
    <>
      {study.chapters.slice(0, callAfter + 1).map(section)}
      <StudyExplorerCall />
      {study.chapters.slice(callAfter + 1).map(section)}
    </>
  )
}

function Article({ readerLocale, untranslated }: { readonly readerLocale: StudyLocale; readonly untranslated: boolean }) {
  const { locale } = useStudy()
  const written = useWrittenChapterIds()
  return (
    <article id={STUDY_ARTICLE_ANCHOR.article} lang={locale} className={`${STUDY_ARTICLE_LAYOUT.root} scroll-mt-4 pb-24`}>
      <StudyArticleCover readerLocale={readerLocale} untranslated={untranslated} />
      <StudyReadingBar />
      <StudyArticleContents />
      <HighlightsBand />
      <div className={STUDY_ARTICLE_LAYOUT.page}>
        <Chapters written={written} />
        <StudyArticleFooter readerLocale={readerLocale} />
      </div>
    </article>
  )
}

/**
 * A study's article (DESIGN.md §Editorial & long-form; the owner's pick of
 * 8 December 2026, prototype `study-page?v=sinteza`):
 *
 * - the cover: the title in very large type beside the study's own picture,
 *   the standfirst and the byline;
 * - one slim reading bar that follows the reader from the contents down (the
 *   contents in a popover, the reading progress on its edge);
 * - the contents, with one pixel picture per chapter and the AI notice;
 * - the study's highlights, each share a full sentence;
 * - every chapter in order (the written ones in full, the others as one row
 *   each), the call to the explorer, and the end: onward rows and the colophon.
 *
 * Every number is printed from the claim ledger and opens its own card. The
 * pictures are decoration (`aria-hidden`); the one drawing that encodes data
 * is a figure. One language per article (`articleLocale`): untranslated text
 * is shown in Romanian and marked `lang="ro"`.
 */
export function StudyArticlePage({ data, readerLocale }: { readonly data: StudyPageData; readonly readerLocale: StudyLocale }) {
  const { study } = data
  const locale = studyTextLocale(data, readerLocale)
  return (
    <StudyProvider value={{ study, claims: data.claims, sources: data.sources, locale }}>
      <StudyDraftNotice status={study.status} />
      <Article readerLocale={readerLocale} untranslated={readerLocale === 'en' && !data.translated} />
    </StudyProvider>
  )
}
