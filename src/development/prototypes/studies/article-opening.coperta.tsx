import type { MDXComponents } from 'mdx/types'
import { Link } from '@tanstack/react-router'
import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { StudyFigureTable } from '@/features/studies/components/study-figure-table'
import { StudyFigureView } from '@/features/studies/components/study-figure-view'
import { StudySourceList } from '@/features/studies/components/study-source-list'
import { findClaim } from '@/features/studies/components/use-study'
import { formatStudyClaim } from '@/features/studies/lib/study-format'
import { DraftBadge, OPENING, OpeningClaim, OpeningProse, OpeningStudy, PROTOTYPE_MARKER, VerifyLink, findFigure, isWritten } from './article-opening.shared'

/**
 * Direction C — „Copertă". A statement opening (The Economist's special
 * reports): a full-bleed cover band with an oversized title, the study's
 * headline numbers under it, the chapters as an index with their summaries,
 * and figures in full-bleed tinted bands.
 */
const WIDE = 'mx-auto w-full max-w-6xl px-5 sm:px-8'
const MEASURE = 'mx-auto w-full max-w-[42rem] px-5 sm:px-6'
const HEADLINE_CLAIMS = ['M01.residents', 'M01.domicile', 'M03.employees', 'M03.dwellings'] as const

function CopertaFigure({ id }: { readonly id: string }) {
  const figure = findFigure(id)
  const titleId = `c-figura-${figure.id}-titlu`
  return (
    <figure aria-labelledby={titleId} className="my-16 border-y bg-muted/60 py-12">
      <div className={`${WIDE} grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]`}>
        <div>
          <h3 id={titleId} className="max-w-[42rem] text-2xl leading-8 font-semibold tracking-tight text-balance">
            {figure.title.ro}
          </h3>
          <div className="mt-8">
            <StudyFigureView figure={figure} />
          </div>
          <StudyFigureTable figure={figure} className="mt-4" />
        </div>
        <figcaption className="flex flex-col gap-4 lg:pt-16">
          <p className="text-sm leading-6 text-pretty">{figure.caption.ro}</p>
          <StudySourceList sourceIds={figure.sourceIds} />
          <VerifyLink figure={figure} />
        </figcaption>
      </div>
    </figure>
  )
}

const COMPONENTS: MDXComponents = {
  Figure: CopertaFigure,
  Claim: OpeningClaim,
  p: (props) => <p className={`${MEASURE} my-6 text-lg leading-8 text-pretty`} {...props} />,
}

export function CopertaVariant() {
  const { study } = OPENING
  return (
    <OpeningStudy>
      <article lang="ro" data-dev-marker={PROTOTYPE_MARKER} className="bg-background pb-24">
        <header className="border-b border-foreground bg-muted/60">
          <div className={`${WIDE} pt-12 pb-10 sm:pt-20 sm:pb-14`}>
            <p className="text-sm font-medium text-primary">
              <Link to="/studii" className="hover:underline">
                Studii
              </Link>
            </p>
            <h1 className="mt-6 max-w-[14ch] text-5xl leading-[0.98] font-semibold tracking-tight text-balance sm:text-7xl lg:text-8xl">{study.title.ro}</h1>
            <div className="mt-10 grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)] lg:items-end">
              <p className="text-xl leading-8 text-pretty sm:text-2xl sm:leading-9">{study.subtitle.ro}</p>
              <p className="text-sm text-muted-foreground lg:text-right">
                {study.authors.map((author) => author.name).join(', ')} · <time dateTime={study.revisedAt}>{OPENING.date}</time>
                <br />
                ediția {study.edition} · {study.readingMinutes} min de lectură
              </p>
            </div>
          </div>
          <dl className={`${WIDE} grid grid-cols-2 border-t lg:grid-cols-4`}>
            {HEADLINE_CLAIMS.map((id) => {
              const claim = findClaim(CLAIMS, id)
              return (
                <div key={id} className="flex flex-col-reverse gap-1 py-5 pr-4">
                  <dt className="text-xs leading-4 text-muted-foreground">
                    {claim.measure.ro}, {claim.reference.ro}
                  </dt>
                  <dd className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{formatStudyClaim(claim, 'ro')}</dd>
                </div>
              )
            })}
          </dl>
        </header>

        <nav aria-labelledby="c-cuprins" className={`${WIDE} pt-12`}>
          <h2 id="c-cuprins" className="text-sm font-semibold">
            Cuprins
          </h2>
          <ol className="mt-4 grid border-t sm:grid-cols-2 lg:grid-cols-4">
            {OPENING.chapters.map((chapter) => (
              <li key={chapter.id} className="border-b py-4 pr-6">
                <a href={`#c-${chapter.anchor}`} className="group block">
                  <span className="text-2xl font-semibold text-muted-foreground tabular-nums">{String(chapter.number).padStart(2, '0')}</span>
                  <span className="mt-1 block text-base leading-6 font-semibold group-hover:text-primary">{chapter.title.ro}</span>
                  <span className="mt-1 block text-sm leading-5 text-muted-foreground">{chapter.summary.ro}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {OPENING.shown.map((chapter) => (
          <section key={chapter.id} id={`c-${chapter.anchor}`} aria-labelledby={`c-${chapter.anchor}-titlu`} className="scroll-mt-24 pt-24">
            <div className={`${MEASURE} text-center`}>
              <p aria-hidden="true" className="text-7xl leading-none font-semibold tracking-tighter text-border tabular-nums sm:text-8xl">
                {String(chapter.number).padStart(2, '0')}
              </p>
              <p className="sr-only">Capitolul {chapter.number}</p>
              <h2 id={`c-${chapter.anchor}-titlu`} className="mt-4 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-5xl">
                {chapter.title.ro}
              </h2>
            </div>
            {isWritten(chapter) ? (
              <div className="mt-10">
                <OpeningProse components={COMPONENTS} />
              </div>
            ) : (
              <div className={`${MEASURE} mt-5 flex flex-col items-center gap-2 text-center`}>
                <DraftBadge />
                <p className="text-base leading-7 text-muted-foreground">{chapter.summary.ro}</p>
              </div>
            )}
          </section>
        ))}
      </article>
    </OpeningStudy>
  )
}
