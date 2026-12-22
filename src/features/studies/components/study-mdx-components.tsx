import type { MDXComponents } from 'mdx/types'
import { StudyClaim } from './study-claim'
import { StudyFigureById } from './study-figure-by-id'
import { StudyProseParagraph } from './study-prose-paragraph'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE, STUDY_LINK } from './study-theme'

/**
 * Every prose block holds itself to the reading measure, in the first column
 * of the chapter's grid: the second column is the margin, where a pull-quote
 * sits beside the paragraph it repeats, and a figure takes both.
 */
const BLOCK = `${STUDY_ARTICLE_LAYOUT.measure} @4xl/article:col-start-1`

/**
 * The only components a chapter's MDX may use, and how its Markdown renders.
 * Prose is written in sentences; layout, figures and numbers come from here.
 */
export const STUDY_MDX_COMPONENTS: MDXComponents = {
  Figure: StudyFigureById,
  Claim: StudyClaim,
  p: StudyProseParagraph,
  h3: (props) => <h3 className={`${BLOCK} mt-8 ${STUDY_ARTICLE_TYPE.subheading}`} {...props} />,
  ul: (props) => <ul className={`${BLOCK} list-disc space-y-2 pl-6 marker:text-muted-foreground ${STUDY_ARTICLE_TYPE.prose}`} {...props} />,
  ol: (props) => <ol className={`${BLOCK} list-decimal space-y-2 pl-6 marker:text-muted-foreground marker:tabular-nums ${STUDY_ARTICLE_TYPE.prose}`} {...props} />,
  a: (props) => <a className={`${STUDY_LINK.inline} ${STUDY_LINK.focus}`} {...props} />,
  blockquote: (props) => <blockquote className={`${BLOCK} border-l-2 border-foreground pl-5 [&>p]:my-0 ${STUDY_ARTICLE_TYPE.pullQuote}`} {...props} />,
}
