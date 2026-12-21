import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { formatStudyDate } from '../lib/study-format'
import type { StudyAuthorId } from '../registry/study-authors'
import type { StudyAuthor, StudyLocale } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { STUDY_AUTHOR_PORTRAITS } from './study-author-portraits'
import { StudyPrintLink } from './study-print-link'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE, STUDY_LINK } from './study-theme'
import { useStudy } from './use-study'
import { useStudyArticleArt } from './use-study-article'

/**
 * One author's round portrait in the stack; an author without a picture is
 * their initial. Decorative: the names follow in text. The first author sits
 * on top and each next one tucks under the one before, so `layer` counts down
 * along the byline.
 */
function AuthorPortrait({ author, first, layer }: { readonly author: StudyAuthor; readonly first: boolean; readonly layer: number }) {
  const src = STUDY_AUTHOR_PORTRAITS[author.id as StudyAuthorId]
  const frame = `relative size-10 shrink-0 rounded-full ring-2 ring-background ${first ? '' : '-ml-3'}`
  const stacking = { zIndex: layer }
  return src ? (
    <img src={src} alt="" width={40} height={40} decoding="async" style={stacking} className={`${frame} bg-muted object-cover`} />
  ) : (
    <span style={stacking} className={`${frame} grid place-items-center bg-muted text-sm font-semibold text-muted-foreground`}>
      {author.name.charAt(0)}
    </span>
  )
}

/** The authors' names as a list („A, B și C"), each name a link when the record has one. */
function AuthorNames({ authors }: { readonly authors: readonly StudyAuthor[] }) {
  const { t } = useLingui()
  const and = t`și`
  return authors.map((author, index) => (
    <span key={author.id}>
      {index > 0 ? <span className="font-normal text-muted-foreground">{index === authors.length - 1 ? ` ${and} ` : ', '}</span> : null}
      {author.url ? (
        <a href={author.url} rel="author" className={`underline-offset-4 hover:underline ${STUDY_LINK.focus}`}>
          {author.name}
        </a>
      ) : (
        author.name
      )}
    </span>
  ))
}

/**
 * The byline, under the standfirst: the authors' portraits stacked, their
 * names, then the date and the reading time on a quieter line. Every author on
 * the record is credited, AI co-authors included.
 */
function Byline({ readerLocale }: { readonly readerLocale: StudyLocale }) {
  const { study } = useStudy()
  return (
    <div className="mt-8 max-w-[36rem] @2xl/article:mt-10">
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="isolate flex">
          {study.authors.map((author, index) => (
            <AuthorPortrait key={author.id} author={author} first={index === 0} layer={study.authors.length - index} />
          ))}
        </div>
        <p className="text-base leading-6 font-medium text-pretty">
          <AuthorNames authors={study.authors} />
        </p>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        <time dateTime={study.revisedAt}>{formatStudyDate(study.revisedAt, readerLocale)}</time>
        <span aria-hidden="true"> — </span>
        <span className="whitespace-nowrap tabular-nums">
          <Plural value={study.readingMinutes} one="# minut de lectură" few="# minute de lectură" other="# de minute de lectură" />
        </span>
      </p>
      <StudyPrintLink study={study} locale={readerLocale} />
    </div>
  )
}

/**
 * The cover: the title in very large type, the standfirst and the byline, and
 * beside them the study's own picture (`ARTICLE.Cover`). Nothing sits over the
 * title: no badge, no kicker (owner, 8 December 2026); the way back to all
 * studies is at the end of the page.
 */
export function StudyArticleCover({ readerLocale, untranslated }: { readonly readerLocale: StudyLocale; readonly untranslated: boolean }) {
  const { study, locale } = useStudy()
  const { Cover } = useStudyArticleArt()
  return (
    <header>
      <div
        className={`${STUDY_ARTICLE_LAYOUT.page} grid gap-x-12 gap-y-8 pt-8 pb-10 @4xl/article:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] @4xl/article:items-end @4xl/article:pt-16 @4xl/article:pb-14`}
      >
        <div className="min-w-0">
          <h1 className={STUDY_ARTICLE_TYPE.title}>{localized(study.title, locale)}</h1>
          <p className={`mt-6 max-w-[36rem] @2xl/article:mt-8 ${STUDY_ARTICLE_TYPE.standfirst}`}>{localized(study.subtitle, locale)}</p>
          <Byline readerLocale={readerLocale} />
          {untranslated ? (
            <p lang="en" className="mt-6 max-w-[36rem] border-l-2 border-foreground pl-3 text-sm leading-6">
              <Trans>This study is available in Romanian only for now.</Trans>
            </p>
          ) : null}
        </div>
        {/* On a wide screen the picture grows into the page's right margin, never past it: the page is 84rem wide, so from a
            100rem container the margin holds 8rem, from 112rem 14rem. */}
        {Cover ? (
          <div aria-hidden="true" className="min-w-0 @[100rem]/article:-mr-32 @[112rem]/article:-mr-56">
            <Cover locale={locale} />
          </div>
        ) : null}
      </div>
    </header>
  )
}
