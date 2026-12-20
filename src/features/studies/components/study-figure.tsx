import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { Trans } from '@lingui/react/macro'
import type { StudyFigureDefinition } from '../registry/study-figure-types'
import { localized } from '../registry/study-types'
import { StudyFigureTable } from './study-figure-table'
import { StudyFigureView } from './study-figure-view'
import { StudySourceList } from './study-source-list'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'
import { useStudy } from './use-study'

/**
 * A study figure (DESIGN.md §Editorial & long-form, „Figure anatomy"). It
 * opens under a full-strength rule and takes both columns of the chapter: the
 * title, the view and the table alternative, and beside them, in a 17rem
 * margin, what a reader needs to trust the drawing — the short explanation,
 * the sources and „Verifică datele". On a narrower page the margin folds
 * under the view, in the same order. The view answers to its own width
 * (`@container/figure`).
 *
 * The view is `StudyFigureView`: static on the server, interactive in the same
 * reserved box once near the viewport, when the figure has an interactive view.
 */
export function StudyFigure({ figure }: { readonly figure: StudyFigureDefinition }) {
  const { study, sources, locale } = useStudy()
  const titleId = `figura-${figure.id}-titlu`
  const verifyClaimId = figure.claimIds[0]
  // No download ships while a source's reuse terms are unverified (docs/studies/README.md, „Sources carry reuse terms").
  const reuseUnverified = sources.some((source) => figure.sourceIds.includes(source.id) && source.reuse === 'unverified')

  return (
    <figure
      id={`figura-${figure.id}`}
      aria-labelledby={titleId}
      className={`col-span-full my-10 scroll-mt-16 ${STUDY_RULE.strong} pt-6 @4xl/article:my-14 @4xl/article:pt-8`}
    >
      <div className="grid gap-x-14 gap-y-8 @5xl/article:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="@container/figure min-w-0">
          <h3 id={titleId} className={`${STUDY_ARTICLE_LAYOUT.measure} ${STUDY_ARTICLE_TYPE.figureTitle}`}>
            {localized(figure.title, locale)}
          </h3>
          <div className="mt-7">
            <StudyFigureView figure={figure} />
          </div>
          <StudyFigureTable figure={figure} className="mt-3" />
        </div>
        <figcaption className={`flex min-w-0 flex-col gap-4 ${STUDY_RULE.quiet} pt-4 @5xl/article:border-t-0 @5xl/article:pt-1`}>
          <p className={STUDY_TYPE.note}>{localized(figure.caption, locale)}</p>
          <StudySourceList sourceIds={figure.sourceIds} />
          <div className="flex flex-col gap-1">
            {study.pages.methodology && verifyClaimId ? (
              <Link
                search={keepStudyLanguage}
                to="/studii/$slug/metodologie"
                params={{ slug: study.slug }}
                hash={`cifra-${verifyClaimId}`}
                className={`w-fit ${STUDY_LINK.action} ${STUDY_LINK.focus}`}
              >
                <Trans>Verifică datele</Trans> <span aria-hidden="true">→</span>
              </Link>
            ) : null}
            {reuseUnverified ? (
              <p className="text-xs leading-5 text-pretty text-muted-foreground">
                <Trans>Datele nu se pot descărca încă: verificăm condițiile de reutilizare ale surselor.</Trans>
              </p>
            ) : null}
          </div>
        </figcaption>
      </div>
    </figure>
  )
}
