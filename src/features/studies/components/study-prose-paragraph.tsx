import { Children, type ComponentProps, type ReactNode } from 'react'
import { localized } from '../registry/study-types'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE } from './study-theme'
import { useStudy } from './use-study'
import { useStudyArticleArt } from './use-study-article'

function plainText(children: ReactNode): string {
  return Children.toArray(children)
    .filter((child): child is string => typeof child === 'string')
    .join('')
}

/** A repeat of a sentence of the prose, so it is hidden from assistive technology: the paragraph already says it. */
function PullQuote({ text, className }: { readonly text: string; readonly className: string }) {
  const { locale } = useStudy()
  return (
    <aside aria-hidden="true" className={`border-t-2 border-foreground pt-3 ${className}`}>
      <p className={STUDY_ARTICLE_TYPE.pullQuote}>{`${text.charAt(0).toLocaleUpperCase(locale)}${text.slice(1)}.`}</p>
    </aside>
  )
}

/**
 * A paragraph, and the pull-quote of the study (`ARTICLE.pullQuotes`) it
 * contains word for word, if any: beside it in the margin on a wide page and,
 * for the quotes marked `phone`, above it on a narrow one.
 */
export function StudyProseParagraph({ children }: ComponentProps<'p'>) {
  const { locale } = useStudy()
  const { pullQuotes } = useStudyArticleArt()
  const text = plainText(children)
  const quote = pullQuotes.map((candidate) => ({ text: localized(candidate.text, locale), phone: candidate.phone })).find((candidate) => text.includes(candidate.text))
  return (
    <>
      {quote?.phone ? <PullQuote text={quote.text} className={`${STUDY_ARTICLE_LAYOUT.measure} my-4 @4xl/article:hidden`} /> : null}
      <p className={`${STUDY_ARTICLE_LAYOUT.measure} @4xl/article:col-start-1 ${STUDY_ARTICLE_TYPE.prose}`}>{children}</p>
      {quote ? <PullQuote text={quote.text} className="hidden max-w-[22rem] self-start @4xl/article:col-start-2 @4xl/article:mt-2 @4xl/article:block" /> : null}
    </>
  )
}
