import type { MDXComponents } from 'mdx/types'
import { StudyClaim } from './study-claim'
import { StudyFigureById } from './study-figure-by-id'
import { STUDY_LAYOUT, STUDY_LINK, STUDY_TYPE } from './study-theme'

const MEASURE = STUDY_LAYOUT.measure

/**
 * The only components a chapter's MDX may use, and how its Markdown renders.
 * Prose is written in sentences; layout, figures and numbers come from here.
 * Every prose block holds itself to the reading measure, so a figure (which
 * does not) can use the whole content column.
 */
export const STUDY_MDX_COMPONENTS: MDXComponents = {
  Figure: StudyFigureById,
  Claim: StudyClaim,
  p: (props) => <p className={`${MEASURE} my-6 ${STUDY_TYPE.prose}`} {...props} />,
  h3: (props) => <h3 className={`${MEASURE} mt-14 mb-4 ${STUDY_TYPE.subheading}`} {...props} />,
  ul: (props) => <ul className={`${MEASURE} my-6 list-disc space-y-2 pl-6 marker:text-muted-foreground ${STUDY_TYPE.prose}`} {...props} />,
  ol: (props) => <ol className={`${MEASURE} my-6 list-decimal space-y-2 pl-6 marker:text-muted-foreground marker:tabular-nums ${STUDY_TYPE.prose}`} {...props} />,
  a: (props) => <a className={`${STUDY_LINK.inline} ${STUDY_LINK.focus}`} {...props} />,
  blockquote: (props) => (
    <blockquote className={`${MEASURE} my-10 border-l-2 border-foreground pl-5 text-xl leading-8 font-medium text-pretty sm:text-2xl sm:leading-9 [&>p]:my-0`} {...props} />
  ),
}
