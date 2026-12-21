import { Trans } from '@lingui/react/macro'
import { readChapterContent, resolveChapterContent } from '../lib/study-chapter-content'
import type { StudyChapter } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { StudyChapterPicture } from './study-chapter-picture'
import { STUDY_MDX_COMPONENTS } from './study-mdx-components'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE } from './study-theme'
import { useStudy } from './use-study'

/**
 * A written chapter opens under the page's full-strength rule: its picture,
 * „Capitolul N", the large title, the sentence that says what it covers. The
 * prose follows in one column with a margin beside it: a pull-quote lands in
 * the margin beside the paragraph it repeats, and a figure takes both.
 */
function WrittenChapter({ chapter, headingId }: { readonly chapter: StudyChapter; readonly headingId: string }) {
  const { study, locale } = useStudy()
  const reference = resolveChapterContent(study.slug, chapter.id, locale)
  if (!reference) return null
  const Content = readChapterContent(reference).default
  return (
    <section id={chapter.anchor} aria-labelledby={headingId} className="scroll-mt-12 border-t border-foreground pt-8 pb-14 @4xl/article:pt-12 @4xl/article:pb-20">
      <StudyChapterPicture chapterId={chapter.id} size="lg" />
      <p className={`mt-8 ${STUDY_ARTICLE_TYPE.label}`}>
        <Trans>Capitolul {chapter.number}</Trans>
      </p>
      <h2 id={headingId} className={`mt-3 max-w-[18ch] ${STUDY_ARTICLE_TYPE.chapterTitle}`}>
        {localized(chapter.title, locale)}
      </h2>
      <p className={`${STUDY_ARTICLE_LAYOUT.measure} mt-5 ${STUDY_ARTICLE_TYPE.dek}`}>{localized(chapter.summary, locale)}</p>
      <div className={`mt-10 gap-y-6 @4xl/article:gap-y-7 ${STUDY_ARTICLE_LAYOUT.columns}`}>
        <Content components={STUDY_MDX_COMPONENTS} />
      </div>
    </section>
  )
}

/**
 * A chapter that is not written: one quiet row under a hairline, with its
 * number, its title and the sentence that says what it will cover (in the
 * margin on a wide page). It carries no picture: the contents list already
 * draws them all. No „în lucru" for now (owner, 8 December 2026: the design
 * and layout are being settled), and never a badge over the title.
 */
function ChapterShell({ chapter, headingId }: { readonly chapter: StudyChapter; readonly headingId: string }) {
  const { locale } = useStudy()
  return (
    <section id={chapter.anchor} aria-labelledby={headingId} className={`scroll-mt-12 border-t py-5 @4xl/article:items-end ${STUDY_ARTICLE_LAYOUT.columns}`}>
      <div className="min-w-0">
        <p className={STUDY_ARTICLE_TYPE.label}>
          <Trans>Capitolul {chapter.number}</Trans>
        </p>
        <h2 id={headingId} className={`mt-1 ${STUDY_ARTICLE_TYPE.shellTitle}`}>
          {localized(chapter.title, locale)}
        </h2>
      </div>
      <p className="mt-1.5 text-sm leading-6 text-pretty text-muted-foreground @4xl/article:mt-0 @4xl/article:max-w-[26rem]">{localized(chapter.summary, locale)}</p>
    </section>
  )
}

/**
 * One chapter. Its section, anchor (`chapter.anchor`, exactly) and heading
 * always exist, so every contents link lands and an anchor shared before the
 * chapter is written keeps working. The prose is the chapter's MDX in the
 * article's language, preloaded by the route.
 */
export function StudyChapterSection({ chapter, written }: { readonly chapter: StudyChapter; readonly written: boolean }) {
  const headingId = `${chapter.anchor}-titlu`
  return written ? <WrittenChapter chapter={chapter} headingId={headingId} /> : <ChapterShell chapter={chapter} headingId={headingId} />
}
