import { useEffect, useState } from 'react'
import type { MDXComponents } from 'mdx/types'
import { Link } from '@tanstack/react-router'
import { StudyFigureTable } from '@/features/studies/components/study-figure-table'
import { StudyFigureView } from '@/features/studies/components/study-figure-view'
import { StudySourceList } from '@/features/studies/components/study-source-list'
import { DraftBadge, OPENING, OpeningClaim, OpeningProse, OpeningStudy, PROTOTYPE_MARKER, VerifyLink, findFigure, isWritten } from './article-opening.shared'

/**
 * Direction B — „Margine". An asymmetric page (FT / Reuters Graphics): a
 * chapter rail on the left that follows the reader, prose on one measure, and
 * a right margin that belongs to the figures — a figure spans prose and margin,
 * with its explanation, sources and „Verifică datele" beside the drawing
 * instead of under it.
 */
const PAGE = 'mx-auto w-full max-w-[84rem] px-5 sm:px-8 lg:px-10'
const COLUMNS = 'lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-12 xl:grid-cols-[13rem_minmax(0,1fr)] xl:gap-x-16'
const MEASURE = 'max-w-[40rem]'

/** The chapter whose section is under the reader's eyes; null before the first one. */
function useActiveChapter(anchors: readonly string[], prefix: string): string | null {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id.slice(prefix.length))
        }
      },
      // A band a quarter of the way down the screen: the section crossing it is the one being read.
      { rootMargin: '-25% 0px -70% 0px' },
    )
    for (const anchor of anchors) {
      const element = document.getElementById(`${prefix}${anchor}`)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [anchors, prefix])
  return active
}

function MargineFigure({ id }: { readonly id: string }) {
  const figure = findFigure(id)
  const titleId = `b-figura-${figure.id}-titlu`
  return (
    <figure aria-labelledby={titleId} className="my-12 border-t border-foreground pt-5 lg:my-16">
      <div className="xl:grid xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] xl:gap-x-10">
        <div>
          <h3 id={titleId} className="text-xl leading-7 font-semibold tracking-tight text-balance">
            {figure.title.ro}
          </h3>
          <div className="mt-6">
            <StudyFigureView figure={figure} />
          </div>
        </div>
        <figcaption className="mt-6 flex flex-col gap-4 border-t pt-4 xl:mt-0 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
          <p className="text-sm leading-6 text-pretty text-foreground">{figure.caption.ro}</p>
          <StudySourceList sourceIds={figure.sourceIds} />
          <VerifyLink figure={figure} />
        </figcaption>
      </div>
      <StudyFigureTable figure={figure} className="mt-4" />
    </figure>
  )
}

const SANS_PROSE = 'text-lg leading-8'
/**
 * The typography question for the owner (DESIGN.md allows one typeface, Inter):
 * the same page with the running prose and the standfirst in a serif. This is
 * the system serif stack, for the comparison only; shipping it would mean
 * self-hosting one serif family, as Inter is.
 */
const SERIF_PROSE = 'font-serif text-[1.25rem] leading-[2.125rem] tracking-normal'

function componentsFor(prose: string): MDXComponents {
  return {
    Figure: MargineFigure,
    Claim: OpeningClaim,
    p: (props) => <p className={`${MEASURE} my-6 ${prose} text-pretty`} {...props} />,
  }
}
const SANS_COMPONENTS = componentsFor(SANS_PROSE)
const SERIF_COMPONENTS = componentsFor(SERIF_PROSE)

const ANCHORS = OPENING.chapters.map((chapter) => chapter.anchor)

export function MargineVariant() {
  return <MargineArticle serif={false} />
}

export function MargineSerifVariant() {
  return <MargineArticle serif />
}

function MargineArticle({ serif }: { readonly serif: boolean }) {
  const { study } = OPENING
  const active = useActiveChapter(ANCHORS, 'b-')
  return (
    <OpeningStudy>
      <article lang="ro" data-dev-marker={PROTOTYPE_MARKER} className="bg-background pb-24">
        <header className={`${PAGE} ${COLUMNS} pt-12 pb-12 sm:pt-20 lg:pb-16`}>
          <p className="text-sm font-medium text-primary lg:pt-3">
            <Link to="/studii" className="hover:underline">
              Studii
            </Link>
          </p>
          <div>
            <h1 className="mt-4 max-w-[16ch] text-4xl leading-[1.04] font-semibold tracking-tight text-balance sm:text-6xl lg:mt-0 lg:text-7xl">
              {study.title.ro}
            </h1>
            <p className={`${MEASURE} mt-6 text-xl leading-8 text-pretty text-muted-foreground sm:text-2xl sm:leading-9 ${serif ? 'font-serif tracking-normal' : ''}`}>{study.subtitle.ro}</p>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="sr-only">Autor</dt>
                <dd className="font-medium">{study.authors.map((author) => author.name).join(', ')}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">Actualizat</dt>
                <dd>
                  <time dateTime={study.revisedAt}>{OPENING.date}</time>
                </dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">Ediția</dt>
                <dd className="tabular-nums">{study.edition}</dd>
              </div>
              <div className="flex gap-1.5">
                <dt className="text-muted-foreground">Lectură</dt>
                <dd className="tabular-nums">{study.readingMinutes} min</dd>
              </div>
            </dl>
          </div>
        </header>

        <div className={`${PAGE} ${COLUMNS}`}>
          <nav aria-labelledby="b-cuprins" className="border-t border-foreground pt-4 pb-8 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:pb-0">
            <h2 id="b-cuprins" className="text-sm font-semibold">
              Cuprins
            </h2>
            <ol className="mt-3 flex flex-col">
              {OPENING.chapters.map((chapter) => {
                const current = active === chapter.anchor
                return (
                  <li key={chapter.id}>
                    <a
                      href={`#b-${chapter.anchor}`}
                      aria-current={current ? 'location' : undefined}
                      className="group flex gap-3 py-1.5 text-sm leading-5 text-muted-foreground hover:text-foreground aria-[current]:font-medium aria-[current]:text-foreground"
                    >
                      <span className="w-4 shrink-0 tabular-nums group-aria-[current]:text-primary">{chapter.number}</span>
                      <span className="text-pretty">{chapter.title.ro}</span>
                    </a>
                  </li>
                )
              })}
            </ol>
          </nav>

          <div className="min-w-0">
            {OPENING.shown.map((chapter) =>
              isWritten(chapter) ? (
                <section key={chapter.id} id={`b-${chapter.anchor}`} aria-labelledby={`b-${chapter.anchor}-titlu`} className="scroll-mt-8 border-t border-foreground pt-4 pb-16">
                  <p className="text-sm font-medium text-muted-foreground tabular-nums">Capitolul {chapter.number}</p>
                  <h2 id={`b-${chapter.anchor}-titlu`} className={`${MEASURE} mt-6 text-3xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl`}>
                    {chapter.title.ro}
                  </h2>
                  <div className="mt-8">
                    <OpeningProse components={serif ? SERIF_COMPONENTS : SANS_COMPONENTS} />
                  </div>
                </section>
              ) : (
                <section key={chapter.id} id={`b-${chapter.anchor}`} aria-labelledby={`b-${chapter.anchor}-titlu`} className="scroll-mt-8 border-t pt-4 pb-10">
                  <div className="flex items-center gap-3">
                    <p className="text-sm font-medium text-muted-foreground tabular-nums">Capitolul {chapter.number}</p>
                    <DraftBadge />
                  </div>
                  <h2 id={`b-${chapter.anchor}-titlu`} className={`${MEASURE} mt-3 text-2xl leading-tight font-semibold tracking-tight text-balance`}>
                    {chapter.title.ro}
                  </h2>
                  <p className={`${MEASURE} mt-2 text-base leading-7 text-muted-foreground`}>{chapter.summary.ro}</p>
                </section>
              ),
            )}
          </div>
        </div>
      </article>
    </OpeningStudy>
  )
}
