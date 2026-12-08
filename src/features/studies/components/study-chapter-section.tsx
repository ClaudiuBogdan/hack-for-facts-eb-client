import { Trans } from '@lingui/react/macro'
import { readChapterContent, resolveChapterContent } from '../lib/study-chapter-content'
import type { StudyChapter } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { STUDY_MDX_COMPONENTS } from './study-mdx-components'
import { STUDY_BADGE, STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'
import { useStudy } from './use-study'

/**
 * One chapter: its section, anchor and numbered heading are always rendered,
 * so a link to `#<anchor>` lands even before the prose is written. The prose is
 * the chapter's MDX in the study's language, preloaded by the route.
 *
 * A written chapter opens under a full-strength rule with a large title: the
 * page's one visual transition. A chapter in progress is a short labelled
 * entry under a hairline — its number, title, an „În lucru" badge and the one
 * sentence that says what it will cover — so seven unwritten chapters never
 * read as seven empty pages.
 */
export function StudyChapterSection({ chapter }: { readonly chapter: StudyChapter }) {
  const { study, locale } = useStudy()
  const reference = resolveChapterContent(study.slug, chapter.id, locale)
  const Content = reference ? readChapterContent(reference).default : null
  const headingId = `${chapter.anchor}-titlu`
  const heading = (
    <a href={`#${chapter.anchor}`} className={`underline-offset-4 hover:underline ${STUDY_LINK.focus}`}>
      {localized(chapter.title, locale)}
    </a>
  )

  if (!Content) {
    return (
      <section id={chapter.anchor} aria-labelledby={headingId} className={`scroll-mt-8 ${STUDY_RULE.quiet} pt-4 pb-10`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className={STUDY_TYPE.chapterLabel}>
            <Trans>Capitolul {chapter.number}</Trans>
          </p>
          <p className={STUDY_BADGE.partial}>
            <Trans>În lucru</Trans>
          </p>
        </div>
        <h2 id={headingId} className={`${STUDY_LAYOUT.measure} mt-3 ${STUDY_TYPE.shellTitle}`}>
          {heading}
        </h2>
        <p className={`${STUDY_LAYOUT.measure} mt-2 text-base leading-7 text-muted-foreground`}>{localized(chapter.summary, locale)}</p>
      </section>
    )
  }

  return (
    <section id={chapter.anchor} aria-labelledby={headingId} className={`scroll-mt-8 ${STUDY_RULE.strong} pt-4 pb-16 lg:pb-20`}>
      <p className={STUDY_TYPE.chapterLabel}>
        <Trans>Capitolul {chapter.number}</Trans>
      </p>
      <h2 id={headingId} className={`${STUDY_LAYOUT.measure} mt-6 ${STUDY_TYPE.chapterTitle}`}>
        {heading}
      </h2>
      <div className="mt-8">
        <Content components={STUDY_MDX_COMPONENTS} />
      </div>
    </section>
  )
}
