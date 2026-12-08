import { Link } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { formatStudyDate } from '../lib/study-format'
import { studyTextLocale, type StudyPageData } from '../lib/study-page-loader'
import type { StudyLocale, StudyRevision } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { StudyDraftNotice } from './study-draft-notice'
import { keepStudyLanguage } from './study-links'
import { STUDY_BADGE, STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'

function RevisionKind({ kind }: { readonly kind: StudyRevision['kind'] }) {
  if (kind === 'draft')
    return (
      <span className={STUDY_BADGE.partial}>
        <Trans>Ciornă</Trans>
      </span>
    )
  if (kind === 'correction')
    return (
      <span className="text-sm font-semibold">
        <Trans>Corectură</Trans>
      </span>
    )
  return (
    <span className="text-sm font-semibold">
      <Trans>Ediție nouă</Trans>
    </span>
  )
}

/**
 * `/studii/$slug/editii`: the study's public history, newest first. Each entry
 * is dated and names its edition; a correction links every figure it changed to
 * that figure's row on the methodology page. Entries are added, never rewritten
 * (docs/studies/README.md, corrections).
 */
export function StudyEditionsPage({ data, readerLocale }: { readonly data: StudyPageData; readonly readerLocale: StudyLocale }) {
  const { study } = data
  const locale: StudyLocale = studyTextLocale(data, readerLocale)
  return (
    <>
      <StudyDraftNotice status={study.status} />
      <div lang={locale} className={`${STUDY_LAYOUT.root} pb-24`}>
        <header className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns} pt-12 pb-12 sm:pt-20 @5xl/study:pb-16`}>
          <p className={`${STUDY_TYPE.kicker} @5xl/study:pt-2`}>
            <Link search={keepStudyLanguage} to="/studii/$slug" params={{ slug: study.slug }} className={`hover:underline ${STUDY_LINK.focus}`}>
              <span aria-hidden="true">← </span>
              {localized(study.title, locale)}
            </Link>
          </p>
          <div className="min-w-0">
            <h1 className={`mt-4 @5xl/study:mt-0 ${STUDY_TYPE.pageTitle}`}>
              <Trans>Ediții și corecturi</Trans>
            </h1>
            <p className={`${STUDY_LAYOUT.measure} mt-6 ${STUDY_TYPE.prose} text-muted-foreground`}>
              <Trans>
                Fiecare ediție și fiecare corectură, cu data ei. O corectură nu rescrie istoria: apare aici ca intrare nouă și arată cifrele pe
                care le-a schimbat.
              </Trans>
            </p>
          </div>
        </header>

        <div className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns}`}>
          <div className="hidden @5xl/study:block" />
          <ol className={`${STUDY_RULE.strong} min-w-0`}>
            {study.revisions.map((revision, index) => (
              <li key={`${revision.date}-${revision.kind}-${index}`} className={`${index > 0 ? STUDY_RULE.quiet : ''} grid gap-x-10 gap-y-2 py-6 sm:grid-cols-[11rem_minmax(0,1fr)]`}>
                <div className="flex flex-col gap-1.5">
                  <time dateTime={revision.date} className="text-sm font-medium tabular-nums">
                    {formatStudyDate(revision.date, readerLocale)}
                  </time>
                  <span className="text-sm text-muted-foreground">
                    <Trans>Ediția {revision.edition}</Trans>
                  </span>
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <RevisionKind kind={revision.kind} />
                  <p className={`${STUDY_LAYOUT.measure} ${STUDY_TYPE.prose}`}>{localized(revision.summary, locale)}</p>
                  {revision.claimIds && revision.claimIds.length > 0 ? (
                    <p className={STUDY_TYPE.note}>
                      <span className="text-muted-foreground">
                        <Trans>Cifre schimbate:</Trans>
                      </span>{' '}
                      {revision.claimIds.map((claimId, claimIndex) => (
                        <span key={claimId}>
                          {claimIndex > 0 ? ', ' : null}
                          <Link
                            search={keepStudyLanguage}
                            to="/studii/$slug/metodologie"
                            params={{ slug: study.slug }}
                            hash={`cifra-${claimId}`}
                            className={`${STUDY_LINK.inline} ${STUDY_LINK.focus}`}
                          >
                            {claimId}
                          </Link>
                        </span>
                      ))}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </>
  )
}
