import { Link } from '@tanstack/react-router'
import { keepStudyLanguage } from './study-links'
import { Trans } from '@lingui/react/macro'
import { formatStudyDate } from '../lib/study-format'
import type { StudyLocale, StudyMeta } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { STUDY_BADGE, STUDY_LAYOUT, STUDY_LINK, STUDY_RULE, STUDY_TYPE } from './study-theme'

/**
 * `/studii`: every study this build may show, newest edition first. The page
 * is the article's page (DESIGN.md §Editorial & long-form): the same rail and
 * content columns, each study an entry under a full-strength rule with its
 * facts in the rail and its title and subtitle in the content column. Entries
 * are not cards: no frame, no fill, no shadow.
 */
export function StudyCataloguePage({ studies, locale }: { readonly studies: readonly StudyMeta[]; readonly locale: StudyLocale }) {
  const ordered = [...studies].sort((a, b) => b.revisedAt.localeCompare(a.revisedAt))
  return (
    <div className={`${STUDY_LAYOUT.root} study-reader text-neutral-950 dark:text-foreground pb-24`}>
      <header className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns} pt-12 pb-12 sm:pt-20 @5xl/study:pb-16`}>
        <div className="hidden @5xl/study:block" />
        <div className="min-w-0">
          <h1 className={STUDY_TYPE.pageTitle}>
            <Trans>Studii</Trans>
          </h1>
          <p className={`${STUDY_LAYOUT.measure} mt-6 ${STUDY_TYPE.standfirst}`}>
            <Trans>Analize pe date publice verificate. Fiecare cifră are sursa, perioada și definiția ei, ca să poată fi verificată.</Trans>
          </p>
        </div>
      </header>
      <ol className={STUDY_LAYOUT.page}>
        {ordered.map((study) => {
          const text: StudyLocale = study.title.en && locale === 'en' ? 'en' : 'ro'
          return (
            <li key={study.slug} className={`${STUDY_RULE.strong} pt-4 pb-12`}>
              <article lang={text} className={STUDY_LAYOUT.columns}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground @5xl/study:flex-col @5xl/study:items-start @5xl/study:gap-y-1.5">
                  {study.status !== 'published' ? (
                    <p className={STUDY_BADGE.partial}>
                      <Trans>Ciornă</Trans>
                    </p>
                  ) : null}
                  <p>
                    <time dateTime={study.revisedAt}>{formatStudyDate(study.revisedAt, locale)}</time>
                  </p>
                  <p className="tabular-nums">
                    <Trans>{study.chapters.length} capitole</Trans>
                  </p>
                  <p className="tabular-nums">
                    <Trans>{study.readingMinutes} min de lectură</Trans>
                  </p>
                </div>
                <div className="mt-4 min-w-0 @5xl/study:mt-0">
                  <h2 className={`max-w-[20ch] ${STUDY_TYPE.chapterTitle}`}>
                    <Link search={keepStudyLanguage} to="/studii/$slug" params={{ slug: study.slug }} className={`underline-offset-4 hover:text-primary hover:underline ${STUDY_LINK.focus}`}>
                      {localized(study.title, text)}
                    </Link>
                  </h2>
                  <p className={`${STUDY_LAYOUT.measure} mt-4 text-lg leading-8 text-pretty text-muted-foreground`}>{localized(study.subtitle, text)}</p>
                </div>
              </article>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
