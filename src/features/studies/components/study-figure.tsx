import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { Trans } from '@lingui/react/macro'
import type { StudyFigureDefinition } from '../registry/study-figure-types'
import { localized } from '../registry/study-types'
import { StudyFigureTable } from './study-figure-table'
import { StudyFigureView } from './study-figure-view'
import { StudySourceList } from './study-source-list'
import { STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'
import { useStudy } from './use-study'

/**
 * A study figure (DESIGN.md §Editorial & long-form, „Figure anatomy"). It opens
 * under a full-strength rule and uses the whole content column: the title, the
 * view and the table alternative on the reading measure, and beside them, in
 * the margin, what a reader needs to trust the drawing — the short explanation,
 * the sources and „Verifică datele". On a narrow screen the margin folds under
 * the view, in the same order.
 *
 * The view is `StudyFigureView`: static on the server, interactive in the same
 * reserved box once near the viewport.
 */
export function StudyFigure({ figure }: { readonly figure: StudyFigureDefinition }) {
  const { study, sources, locale } = useStudy()
  const titleId = `figura-${figure.id}-titlu`
  const verifyClaimId = figure.claimIds[0]
  // No download ships while a source's reuse terms are unverified (docs/studies/README.md, „Sources carry reuse terms").
  const reuseUnverified = sources.some((source) => figure.sourceIds.includes(source.id) && source.reuse === 'unverified')

  return (
    <figure id={`figura-${figure.id}`} aria-labelledby={titleId} className={`my-12 scroll-mt-8 ${STUDY_RULE.strong} pt-5 lg:my-16 ${STUDY_LAYOUT.figureColumns}`}>
      <div className="min-w-0">
        <h3 id={titleId} className={STUDY_TYPE.figureTitle}>
          {localized(figure.title, locale)}
        </h3>
        <div className="mt-6">
          <StudyFigureView figure={figure} />
        </div>
        <StudyFigureTable figure={figure} className="mt-4" />
      </div>
      <figcaption className={`mt-5 flex min-w-0 flex-col gap-4 ${STUDY_RULE.quiet} pt-4 @4xl/content:mt-0 @4xl/content:border-t-0 @4xl/content:border-l @4xl/content:pt-0 @4xl/content:pl-6`}>
        <p className={STUDY_TYPE.note}>{localized(figure.caption, locale)}</p>
        <StudySourceList sourceIds={figure.sourceIds} />
        <div className="flex flex-col gap-1">
          {study.pages.methodology && verifyClaimId ? (
            <Link search={keepStudyLanguage}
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
    </figure>
  )
}
