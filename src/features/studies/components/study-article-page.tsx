import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { Trans } from '@lingui/react/macro'
import { formatStudyDate } from '../lib/study-format'
import { studyTextLocale, type StudyPageData } from '../lib/study-page-loader'
import type { StudyLocale } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { StudyChapterRail } from './study-chapter-rail'
import { StudyChapterSection } from './study-chapter-section'
import { StudyProvider } from './study-context'
import { StudyDraftNotice } from './study-draft-notice'
import { STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'

/**
 * A study's article: the header, the chapter rail and every chapter in order
 * (DESIGN.md §Editorial & long-form). One wide page in two columns: the rail
 * orients, the content column carries prose on the reading measure and figures
 * on its full width.
 *
 * Untranslated text is shown in Romanian and marked `lang="ro"`, so a screen
 * reader pronounces it correctly inside an English page.
 */
export function StudyArticlePage({ data, readerLocale }: { readonly data: StudyPageData; readonly readerLocale: StudyLocale }) {
  const { study } = data
  const locale: StudyLocale = studyTextLocale(data, readerLocale)
  return (
    <StudyProvider value={{ study, claims: data.claims, sources: data.sources, locale }}>
      <StudyDraftNotice status={study.status} />
      <article lang={locale} className={`${STUDY_LAYOUT.root} pb-24`}>
        <header className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns} pt-12 pb-12 sm:pt-20 @5xl/study:pb-16`}>
          <p className={`${STUDY_TYPE.kicker} @5xl/study:pt-3`}>
            <Link search={keepStudyLanguage} to="/studii" className={`hover:underline ${STUDY_LINK.focus}`}>
              <Trans>Studii</Trans>
            </Link>
          </p>
          <div className="min-w-0">
            <h1 className={`mt-4 max-w-[16ch] @5xl/study:mt-0 ${STUDY_TYPE.title}`}>{localized(study.title, locale)}</h1>
            <p className={`${STUDY_LAYOUT.measure} mt-6 ${STUDY_TYPE.standfirst}`}>{localized(study.subtitle, locale)}</p>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="sr-only">
                  <Trans>Autori</Trans>
                </dt>
                <dd className="font-medium">{study.authors.map((author) => author.name).join(', ')}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">
                  <Trans>Actualizat</Trans>
                </dt>
                <dd>
                  <time dateTime={study.revisedAt}>{formatStudyDate(study.revisedAt, readerLocale)}</time>
                </dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">
                  <Trans>Ediția</Trans>
                </dt>
                <dd className="tabular-nums">{study.edition}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">
                  <Trans>Lectură</Trans>
                </dt>
                <dd className="tabular-nums">
                  <Trans>{study.readingMinutes} min</Trans>
                </dd>
              </div>
            </dl>
            {readerLocale === 'en' && !data.translated ? (
              <p lang="en" className={`${STUDY_LAYOUT.measure} mt-8 border-l-2 border-foreground pl-4 text-sm leading-6`}>
                <Trans>This study is available in Romanian only for now.</Trans>
              </p>
            ) : null}
          </div>
        </header>

        <div className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns}`}>
          <StudyChapterRail />
          <div className={STUDY_LAYOUT.content}>
            {study.chapters.map((chapter) => (
              <StudyChapterSection key={chapter.id} chapter={chapter} />
            ))}

            <footer className={STUDY_RULE.strong}>
              <div className="grid gap-x-10 sm:grid-cols-2">
                {study.pages.methodology ? (
                  <Link search={keepStudyLanguage}
                    to="/studii/$slug/metodologie"
                    params={{ slug: study.slug }}
                    className={`group flex items-baseline justify-between gap-4 border-b py-5 text-lg leading-7 font-semibold tracking-tight hover:text-primary ${STUDY_LINK.focus}`}
                  >
                    <Trans>Metodologie, surse și date</Trans>
                    <span aria-hidden="true" className="text-muted-foreground group-hover:text-primary">
                      →
                    </span>
                  </Link>
                ) : null}
                {study.pages.explorer ? (
                  <Link search={keepStudyLanguage}
                    to="/studii/$slug/exploreaza"
                    params={{ slug: study.slug }}
                    className={`group flex items-baseline justify-between gap-4 border-b py-5 text-lg leading-7 font-semibold tracking-tight hover:text-primary ${STUDY_LINK.focus}`}
                  >
                    <Trans>Cum arată situația în localitatea ta?</Trans>
                    <span aria-hidden="true" className="text-muted-foreground group-hover:text-primary">
                      →
                    </span>
                  </Link>
                ) : null}
              </div>
              {/* The colophon: which edition this is, and where every edition and correction is recorded. */}
              <p className={`mt-6 ${STUDY_TYPE.note} text-muted-foreground`}>
                <Trans>
                  Ediția {study.edition}, actualizată la{' '}
                  <time dateTime={study.revisedAt}>{formatStudyDate(study.revisedAt, readerLocale)}</time>.
                </Trans>{' '}
                <Link
                  search={keepStudyLanguage}
                  to="/studii/$slug/editii"
                  params={{ slug: study.slug }}
                  className={`${STUDY_LINK.inline} ${STUDY_LINK.focus}`}
                >
                  <Trans>Ediții și corecturi</Trans>
                </Link>
              </p>
            </footer>
          </div>
        </div>
      </article>
    </StudyProvider>
  )
}
