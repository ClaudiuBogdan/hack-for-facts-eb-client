import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { Trans } from '@lingui/react/macro'
import { formatStudyClaim, formatStudyCount } from '../lib/study-format'
import { studyTextLocale, type StudyPageData } from '../lib/study-page-loader'
import type { StudyClaim, StudyLocale } from '../registry/study-types'
import { STUDY_AI_USE_ANCHOR, STUDY_HOW_TO_READ_ANCHOR, localized } from '../registry/study-types'
import { StudyDraftNotice } from './study-draft-notice'
import { STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'
import { useLocationHash } from './use-location-hash'

/** How a number was reached and from what: the count behind a share, then its sources, each linking to its entry above. */
function ClaimBasis({ claim, locale, className = '' }: { readonly claim: StudyClaim; readonly locale: StudyLocale; readonly className?: string }) {
  return (
    <span className={`block text-xs leading-5 text-muted-foreground tabular-nums ${className}`}>
      {claim.numerator !== undefined && claim.denominator !== undefined ? (
        <span className="block">
          {formatStudyCount(claim.numerator, locale)} / {formatStudyCount(claim.denominator, locale)}
        </span>
      ) : null}
      <span className="block">
        {claim.sourceIds.map((sourceId, index) => (
          <span key={sourceId}>
            {index > 0 ? ', ' : ''}
            <a href={`#sursa-${sourceId}`} className={`underline decoration-border decoration-1 underline-offset-2 hover:text-foreground hover:decoration-foreground ${STUDY_LINK.focus}`}>
              {sourceId}
            </a>
          </span>
        ))}
      </span>
    </span>
  )
}

/**
 * `/studii/$slug/metodologie`: every source and every claim of the study, with
 * the measure, period, geography and limits that make a number quotable. It is
 * where a number in the article and „Verifică datele" beside a figure lead: a
 * claim's row is `#cifra-<id>`, a source's entry `#sursa-<id>`, and the one
 * arrived at is tinted so the reader sees which it is.
 */
export function StudyMethodologyPage({ data, readerLocale }: { readonly data: StudyPageData; readonly readerLocale: StudyLocale }) {
  const { study, claims, sources } = data
  const locale: StudyLocale = studyTextLocale(data, readerLocale)
  // `:target` marks the entry after a full load; this marks it after a click from the article.
  const arrived = useLocationHash()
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
          <h1 className={`mt-4 @5xl/study:mt-0 ${STUDY_TYPE.pageTitle}`}>
            <Trans>Metodologie și surse</Trans>
          </h1>
        </header>

        <div className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns}`}>
          <nav aria-labelledby="metodologie-cuprins" className={`${STUDY_RULE.strong} pt-4 pb-10 @5xl/study:sticky @5xl/study:top-6 @5xl/study:self-start @5xl/study:pb-0`}>
            <h2 id="metodologie-cuprins" className="text-sm font-semibold">
              <Trans>Pe această pagină</Trans>
            </h2>
            <ul className="mt-3 flex flex-col">
              {study.aiUse ? (
                <li>
                  <a href={`#${STUDY_AI_USE_ANCHOR}`} className={`block py-1.5 text-sm leading-5 text-muted-foreground hover:text-foreground ${STUDY_LINK.focus}`}>
                    <Trans>Cum am folosit inteligența artificială</Trans>
                  </a>
                </li>
              ) : null}
              {study.howToRead ? (
                <li>
                  <a href={`#${STUDY_HOW_TO_READ_ANCHOR}`} className={`block py-1.5 text-sm leading-5 text-muted-foreground hover:text-foreground ${STUDY_LINK.focus}`}>
                    <Trans>Cum citim cifrele</Trans>
                  </a>
                </li>
              ) : null}
              <li>
                <a href="#surse" className={`block py-1.5 text-sm leading-5 text-muted-foreground hover:text-foreground ${STUDY_LINK.focus}`}>
                  <Trans>Surse</Trans>
                </a>
              </li>
              <li>
                <a href="#cifre" className={`block py-1.5 text-sm leading-5 text-muted-foreground hover:text-foreground ${STUDY_LINK.focus}`}>
                  <Trans>Cifrele studiului</Trans>
                </a>
              </li>
            </ul>
          </nav>

          <div className={STUDY_LAYOUT.content}>
            {study.aiUse ? (
              <section id={STUDY_AI_USE_ANCHOR} aria-labelledby={`${STUDY_AI_USE_ANCHOR}-titlu`} className={`scroll-mt-8 ${STUDY_RULE.strong} pt-4 pb-16`}>
                <h2 id={`${STUDY_AI_USE_ANCHOR}-titlu`} className={STUDY_TYPE.subheading}>
                  <Trans>Cum am folosit inteligența artificială</Trans>
                </h2>
                <p className={`${STUDY_LAYOUT.measure} mt-6 text-base leading-7 text-pretty`}>{localized(study.aiUse.notice, locale)}</p>
                <dl className={`${STUDY_LAYOUT.measure} mt-6 border-t`}>
                  {study.aiUse.steps.map((step) => (
                    <div key={step.title.ro} className="border-b py-4">
                      <dt className="text-base leading-6 font-medium">{localized(step.title, locale)}</dt>
                      <dd className="mt-1 text-base leading-7 text-pretty text-muted-foreground">{localized(step.body, locale)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
            {study.howToRead ? (
              <section id={STUDY_HOW_TO_READ_ANCHOR} aria-labelledby={`${STUDY_HOW_TO_READ_ANCHOR}-titlu`} className={`scroll-mt-8 ${STUDY_RULE.strong} pt-4 pb-16`}>
                <h2 id={`${STUDY_HOW_TO_READ_ANCHOR}-titlu`} className={STUDY_TYPE.subheading}>
                  <Trans>Cum citim cifrele</Trans>
                </h2>
                {study.howToRead.map((paragraph) => (
                  <p key={paragraph.ro} className={`${STUDY_LAYOUT.measure} mt-4 text-base leading-7 text-pretty first-of-type:mt-6`}>
                    {localized(paragraph, locale)}
                  </p>
                ))}
              </section>
            ) : null}
            <section id="surse" aria-labelledby="surse-titlu" className={`scroll-mt-8 ${STUDY_RULE.strong} pt-4 pb-16`}>
              <h2 id="surse-titlu" className={STUDY_TYPE.subheading}>
                <Trans>Surse</Trans>
              </h2>
              <ul className="mt-6 border-t">
                {sources.map((source) => (
                  <li
                    key={source.id}
                    id={`sursa-${source.id}`}
                    data-arrived={arrived === `sursa-${source.id}` ? '' : undefined}
                    className="grid scroll-mt-8 gap-x-6 gap-y-1 border-b py-4 target:bg-muted data-[arrived]:bg-muted sm:grid-cols-[7rem_minmax(0,1fr)]"
                  >
                    <span className="text-xs leading-6 text-muted-foreground tabular-nums">{source.id}</span>
                    <span className="flex min-w-0 flex-col gap-1">
                      <a href={source.url} className={`w-fit text-base leading-6 font-medium underline decoration-border decoration-1 underline-offset-4 hover:text-primary hover:decoration-primary ${STUDY_LINK.focus}`} rel="noopener" target="_blank">
                        {source.publisher}, {localized(source.title, locale)}
                      </a>
                      <span className="text-sm leading-6 text-muted-foreground">
                        {source.edition}
                        {source.original && (
                          <>
                            {' · '}
                            <a
                              href={source.original.url}
                              className={`underline decoration-border underline-offset-4 hover:text-primary ${STUDY_LINK.focus}`}
                              rel="noreferrer"
                              target="_blank"
                            >
                              {source.original.label}
                            </a>
                          </>
                        )}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="cifre" aria-labelledby="cifre-titlu" className={`scroll-mt-8 ${STUDY_RULE.strong} pt-4`}>
              <h2 id="cifre-titlu" className={STUDY_TYPE.subheading}>
                <Trans>Cifrele studiului</Trans>
              </h2>
              <table className="mt-6 w-full border-t text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="border-b py-2 pr-4 align-bottom font-medium">
                      <Trans>Valoare</Trans>
                      <span className="block font-normal">
                        <Trans>Cod</Trans>
                      </span>
                    </th>
                    <th scope="col" className="border-b py-2 pr-4 align-bottom font-medium">
                      <Trans>Ce măsoară</Trans>
                    </th>
                    <th scope="col" className="hidden border-b py-2 align-bottom font-medium @2xl/content:table-cell">
                      <Trans>Calcul</Trans>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map((claim) => (
                    <tr
                      key={claim.id}
                      id={`cifra-${claim.id}`}
                      data-arrived={arrived === `cifra-${claim.id}` ? '' : undefined}
                      className="scroll-mt-8 align-top target:bg-muted data-[arrived]:bg-muted"
                    >
                      <td className="border-b py-4 pr-4">
                        <span className="block text-xl leading-6 font-semibold tracking-tight tabular-nums">{formatStudyClaim(claim, locale)}</span>
                        <span className="mt-1 block text-xs leading-5 break-all text-muted-foreground tabular-nums">{claim.id}</span>
                      </td>
                      <td className="border-b py-4 pr-4 leading-6">
                        <span className="block max-w-[34rem] font-medium text-pretty">
                          {localized(claim.measure, locale)}, {localized(claim.reference, locale)}
                        </span>
                        <span className="block max-w-[34rem] text-pretty text-muted-foreground">{localized(claim.geography, locale)}</span>
                        {claim.limitations ? <span className="mt-2 block max-w-[34rem] border-l-2 pl-3 text-pretty">{localized(claim.limitations, locale)}</span> : null}
                        <ClaimBasis claim={claim} locale={locale} className="mt-2 @2xl/content:hidden" />
                      </td>
                      <td className="hidden border-b py-4 @2xl/content:table-cell">
                        <ClaimBasis claim={claim} locale={locale} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </div>
      </div>
    </>
  )
}
