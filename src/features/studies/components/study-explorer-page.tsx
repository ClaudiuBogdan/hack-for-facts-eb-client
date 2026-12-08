import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { Trans } from '@lingui/react/macro'
import type { StudyExplorerSearch } from '../lib/studies-route-contract'
import { studyTextLocale, type StudyPageData } from '../lib/study-page-loader'
import type { StudyLocale } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { StudyDraftNotice } from './study-draft-notice'
import { STUDY_BADGE, STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'

/**
 * `/studii/$slug/exploreaza`: the locality explorer. Its data extracts and
 * views come in a later iteration (docs/studies/TRACKER.md); the route, its
 * URL contract and its indexing rules are in place. Until then the page says
 * so in a labelled state, never as an empty page.
 */
export function StudyExplorerPage({
  data,
  readerLocale,
  search,
}: {
  readonly data: StudyPageData
  readonly readerLocale: StudyLocale
  readonly search: StudyExplorerSearch
}) {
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
          <h1 className={`mt-4 max-w-[18ch] @5xl/study:mt-0 ${STUDY_TYPE.pageTitle}`}>
            <Trans>Cum arată situația în localitatea ta?</Trans>
          </h1>
        </header>
        <div className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns}`}>
          <div className="hidden @5xl/study:block" />
          <div className={`${STUDY_RULE.strong} flex min-w-0 flex-col gap-3 pt-4`}>
            <p className={STUDY_BADGE.partial}>
              <Trans>În lucru</Trans>
            </p>
            <p className={`${STUDY_LAYOUT.measure} ${STUDY_TYPE.prose} text-muted-foreground`}>
              <Trans>Exploratorul este în lucru.</Trans>
              {search.siruta ? (
                <>
                  {' '}
                  <Trans>Localitatea aleasă: SIRUTA {search.siruta}.</Trans>
                </>
              ) : null}
            </p>
          </div>
        </div>
      </div>
    </>
  )
}
