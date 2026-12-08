import type { MDXComponents } from 'mdx/types'
import { Link } from '@tanstack/react-router'
import { StudyFigureTable } from '@/features/studies/components/study-figure-table'
import { StudyFigureView } from '@/features/studies/components/study-figure-view'
import { StudySourceList } from '@/features/studies/components/study-source-list'
import { DraftBadge, OPENING, OpeningClaim, OpeningProse, OpeningStudy, PROTOTYPE_MARKER, VerifyLink, findFigure, isWritten } from './article-opening.shared'

/**
 * Direction A — „Coloană". One centred reading column (Our World in Data's
 * skeleton): the header, the chapter list and the prose share one measure; a
 * figure breaks out symmetrically and carries its notes underneath.
 */
const MEASURE = 'mx-auto w-full max-w-[42rem] px-5 sm:px-6'
const BREAKOUT = 'mx-auto w-full max-w-5xl px-5 sm:px-6'

function ColoanaFigure({ id }: { readonly id: string }) {
  const figure = findFigure(id)
  const titleId = `a-figura-${figure.id}-titlu`
  return (
    <figure aria-labelledby={titleId} className={`${BREAKOUT} my-14`}>
      <div className="border-t border-foreground pt-5">
        <h3 id={titleId} className="max-w-[42rem] text-xl leading-7 font-semibold tracking-tight text-balance">
          {figure.title.ro}
        </h3>
        <div className="mt-6">
          <StudyFigureView figure={figure} />
        </div>
        <figcaption className="mt-6 grid gap-x-10 gap-y-4 border-t pt-4 md:grid-cols-2">
          <div>
            <p className="text-sm leading-6 text-muted-foreground">{figure.caption.ro}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-6">
              <VerifyLink figure={figure} />
              <StudyFigureTable figure={figure} className="w-full" />
            </div>
          </div>
          <StudySourceList sourceIds={figure.sourceIds} />
        </figcaption>
      </div>
    </figure>
  )
}

const COMPONENTS: MDXComponents = {
  Figure: ColoanaFigure,
  Claim: OpeningClaim,
  p: (props) => <p className={`${MEASURE} my-6 text-lg leading-8 text-pretty`} {...props} />,
}

export function ColoanaVariant() {
  const { study } = OPENING
  return (
    <OpeningStudy>
      <article lang="ro" data-dev-marker={PROTOTYPE_MARKER} className="bg-background pb-24">
        <header className={`${MEASURE} pt-14 sm:pt-24`}>
          <p className="text-sm font-medium text-primary">
            <Link to="/studii" className="hover:underline">
              Studii
            </Link>
          </p>
          <h1 className="mt-5 text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">{study.title.ro}</h1>
          <p className="mt-6 text-xl leading-8 text-pretty text-muted-foreground sm:text-2xl sm:leading-9">{study.subtitle.ro}</p>
          <p className="mt-8 text-sm text-muted-foreground">
            {study.authors.map((author) => author.name).join(', ')} · <time dateTime={study.revisedAt}>{OPENING.date}</time> · ediția {study.edition} · {study.readingMinutes} min
          </p>
        </header>

        <nav aria-labelledby="a-cuprins" className={`${MEASURE} mt-12`}>
          <div className="border-y py-6">
            <h2 id="a-cuprins" className="text-sm font-semibold">
              Cuprins
            </h2>
            <ol className="mt-4 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
              {OPENING.chapters.map((chapter) => (
                <li key={chapter.id} className="flex gap-3 text-sm">
                  <span className="w-4 shrink-0 text-muted-foreground tabular-nums">{chapter.number}</span>
                  <a href={`#a-${chapter.anchor}`} className="underline-offset-4 hover:text-primary hover:underline">
                    {chapter.title.ro}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        {OPENING.shown.map((chapter) => (
          <section key={chapter.id} id={`a-${chapter.anchor}`} aria-labelledby={`a-${chapter.anchor}-titlu`} className="scroll-mt-24 pt-20">
            <div className={MEASURE}>
              <p className="text-sm font-medium text-muted-foreground tabular-nums">Capitolul {chapter.number}</p>
              <h2 id={`a-${chapter.anchor}-titlu`} className="mt-2 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
                {chapter.title.ro}
              </h2>
            </div>
            {isWritten(chapter) ? (
              <div className="mt-8">
                <OpeningProse components={COMPONENTS} />
              </div>
            ) : (
              <div className={`${MEASURE} mt-5 flex flex-col gap-2`}>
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
