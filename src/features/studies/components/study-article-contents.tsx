import { Link } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { STUDY_AI_USE_ANCHOR, localized } from '../registry/study-types'
import { StudyChapterPicture } from './study-chapter-picture'
import { STUDY_ARTICLE_ANCHOR, keepStudyLanguage } from './study-links'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE, STUDY_LINK } from './study-theme'
import { useStudy } from './use-study'

/**
 * The contents: every chapter in a plain list, each with its picture, all
 * drawn alike whether written or not (owner, 8 December 2026: no „în lucru"
 * while the design and layout are being settled). It is the page's one list of
 * chapters and the navigation of a reader without script; the reading bar sits
 * directly above it and is its visible heading („Cuprins"), so the page never
 * says it twice.
 *
 * Under the list, before the first chapter, the study's notice on its use of
 * AI (AI Act art. 50(4)–(5): at first exposure, in words), linked to the full
 * account on the methodology page.
 */
export function StudyArticleContents() {
  const { study, locale } = useStudy()
  const titleId = `${STUDY_ARTICLE_ANCHOR.contents}-titlu`
  return (
    <nav id={STUDY_ARTICLE_ANCHOR.contents} aria-labelledby={titleId} className={`${STUDY_ARTICLE_LAYOUT.page} scroll-mt-12 pb-14 @4xl/article:pb-20`}>
      <h2 id={titleId} className="sr-only">
        <Trans>Cuprins</Trans>
      </h2>
      {/* Two columns on a wide page, read down the first then the second; each keeps its own row heights, so a long title never opens a gap beside it. */}
      <ol className="gap-x-12 @5xl/article:columns-2">
        {study.chapters.map((chapter) => (
          <li key={chapter.id} className="break-inside-avoid border-b">
            {/* The number is centred on the title's first line: both sit in a 24px line box (`leading-6`) aligned at the top, so their middles meet. The pair is centred on the picture; numbers are right-aligned, so 9 and 10 end in the same place and every title starts on the same line. */}
            <a href={`#${chapter.anchor}`} className={`group flex min-h-16 items-center gap-x-4 py-3 ${STUDY_LINK.focus}`}>
              <StudyChapterPicture chapterId={chapter.id} size="xs" />
              <span className="flex min-w-0 items-start gap-x-3">
                <span className="w-5 shrink-0 text-right text-sm leading-6 text-muted-foreground tabular-nums">{chapter.number}</span>
                <span className={`min-w-0 ${STUDY_ARTICLE_TYPE.contentsTitle} underline-offset-4 group-hover:underline`}>{localized(chapter.title, locale)}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
      {study.aiUse ? (
        <div role="note" className={`${STUDY_ARTICLE_LAYOUT.measure} mt-6 border-l-2 border-foreground pl-3 text-sm leading-6`}>
          {study.pages.methodology ? (
            <p className="font-medium">
              <Link
                search={keepStudyLanguage}
                to="/studii/$slug/metodologie"
                params={{ slug: study.slug }}
                hash={STUDY_AI_USE_ANCHOR}
                className={`underline decoration-border decoration-1 underline-offset-4 hover:decoration-foreground ${STUDY_LINK.focus}`}
              >
                <Trans>Cum am folosit inteligența artificială</Trans>
              </Link>
            </p>
          ) : null}
          <p className="mt-1 text-pretty text-muted-foreground">{localized(study.aiUse.notice, locale)}</p>
        </div>
      ) : null}
    </nav>
  )
}
