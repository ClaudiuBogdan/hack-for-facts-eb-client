import { Children, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import type { MDXComponents } from 'mdx/types'
import { Link, useSearch } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { STUDY_PLACE_ROLE } from '@/features/studies/components/study-theme'
import { STUDY_AUTHOR_PORTRAITS } from '@/features/studies/components/study-author-portraits'
import type { StudyAuthorId } from '@/features/studies/registry/study-authors'
import { STUDY_AI_USE_ANCHOR, type StudyAuthor, type StudyChapter } from '@/features/studies/registry/study-types'
import { OPENING, OpeningProse, OpeningStudy, PROTOTYPE_MARKER, isWritten } from './article-opening.shared'
import { CarteVignette } from './study-page.carte.art'
import { CarteClaim } from './study-page.carte.claim'
import { CARTE_SERIF_STACK, CarteFaceContext, type CarteFace } from './study-page.carte.theme'
import { RevistaVignette } from './study-page.revista.icons'
import { EnunturiBand } from './key-figures.enunturi'
import { StudyCityScene } from './city-scene.scene'
import { SintezaCoverageFigure } from './study-page.sinteza.coverage'
import { SintezaReadingBar } from './study-page.sinteza.nav'
import {
  SINTEZA_ARTICLE_ID,
  SINTEZA_CONTENTS_ID,
  SINTEZA_DISPLAY,
  SINTEZA_FOCUS,
  SINTEZA_LABEL,
  SINTEZA_LAYOUT,
  chapterAnchor,
  useSintezaType,
} from './study-page.sinteza.theme'

/**
 * Direction E — „Sinteză": the owner's combination of D („Revistă") and A
 * („Carte").
 *
 * From Revistă, the page itself: the cover in very large Inter beside the
 * isometric scene, the ledger's headline numbers under it, the article with
 * its figure as an interactive module, pull-quotes in the margin and the block
 * that sends the reader to the explorer.
 *
 * From Carte, what orients and what closes: the contents as a plain list with
 * one pixel vignette per chapter, the one slim bar that follows the reader
 * (contents popover, reading progress), the footer as stacked rows with the
 * colophon, the card a number opens (source, period, limits) and the habit of
 * separating with rules and whitespace rather than boxes.
 *
 * One of each: one contents list, one navigation that follows the reader, one
 * footer. Inter throughout; `?font=serif` sets the study's own words in the
 * serif stand-in so the two can be compared in place.
 *
 * Every number is printed from the claim ledger. The cover scene and the
 * vignettes are decoration (`aria-hidden`); the one drawing that encodes data
 * is the figure's hundred squares.
 */

const SLUG = OPENING.study.slug

function Cover() {
  const { study } = OPENING
  const type = useSintezaType()
  return (
    <header>
      <div
        className={`${SINTEZA_LAYOUT.page} grid gap-x-12 gap-y-8 pt-8 pb-10 @4xl/sinteza:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] @4xl/sinteza:items-end @4xl/sinteza:pt-16 @4xl/sinteza:pb-14`}
      >
        <div className="min-w-0">
          {/* Nothing over the title (owner, 2026-12-08): no badge, no kicker. The way back to all studies is at the end. */}
          <h1 className={type.title}>{study.title.ro}</h1>
          <p className={`mt-6 max-w-[36rem] @2xl/sinteza:mt-8 ${type.standfirst}`}>{study.subtitle.ro}</p>
          <Byline />
        </div>
        {/* On a wide screen the city grows into the page's right margin, never past it (owner, 8 December 2026: the right side
            bigger, the text column as it was). The page is 84rem wide; from a 100rem container the margin holds 8rem, from 112rem 14rem. */}
        <div aria-hidden="true" className="min-w-0 @[100rem]/sinteza:-mr-32 @[112rem]/sinteza:-mr-56">
          <StudyCityScene />
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-5 text-muted-foreground @4xl/sinteza:justify-center">
            <span className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 ${STUDY_PLACE_ROLE.core.fill}`} />
              orașul
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 ${STUDY_PLACE_ROLE.surroundings.fill}`} />
              localitățile din jur
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-status-partial-fg" />
              limita administrativă
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 ${STUDY_PLACE_ROLE.rest.fill}`} />
              restul țării
            </span>
          </p>
        </div>
      </div>
    </header>
  )
}

/** What goes before the author at `index` of `count` in a Romanian list: „A”, „A și B”, „A, B și C”. */
function listJoin(index: number, count: number): string {
  if (index === 0) return ''
  return index === count - 1 ? ' și ' : ', '
}

/** „1 minut”, „7 minute”, „25 de minute”: Romanian puts „de” before a count whose last two digits are 0 or 20–99. */
function minutesRo(count: number): string {
  if (count === 1) return '1 minut'
  const lastTwo = count % 100
  return lastTwo === 0 || lastTwo >= 20 ? `${count} de minute` : `${count} minute`
}

/**
 * One author's round portrait in the stack; an author without a picture is their
 * initial. Decorative: the names follow in text. The first author sits on top and
 * each next one tucks under the one before (owner, 8 December 2026), so `layer`
 * counts down along the byline.
 */
function AuthorPortrait({ author, first, layer }: { readonly author: StudyAuthor; readonly first: boolean; readonly layer: number }) {
  const src = STUDY_AUTHOR_PORTRAITS[author.id as StudyAuthorId]
  const frame = `relative size-10 shrink-0 rounded-full ring-2 ring-background ${first ? '' : '-ml-3'}`
  const stacking = { zIndex: layer }
  return src ? (
    <img src={src} alt="" width={40} height={40} loading="eager" decoding="async" style={stacking} className={`${frame} bg-muted object-cover`} />
  ) : (
    <span style={stacking} className={`${frame} grid place-items-center bg-muted text-sm font-semibold text-muted-foreground`}>
      {author.name.charAt(0)}
    </span>
  )
}

/**
 * The byline, in the title's column under the standfirst: the authors' portraits
 * stacked, their names, then the date and the reading time on a quieter line.
 * Every author on the record is credited, AI co-authors included; a name with a
 * page on the record links to it.
 */
function Byline() {
  const { study } = OPENING
  return (
    <div className="mt-8 max-w-[36rem] @2xl/sinteza:mt-10">
      <div className="flex items-center gap-3">
        <div aria-hidden="true" className="isolate flex">
          {study.authors.map((author, index) => (
            <AuthorPortrait key={author.id} author={author} first={index === 0} layer={study.authors.length - index} />
          ))}
        </div>
        <p className="text-base leading-6 font-medium text-pretty">
          {study.authors.map((author, index) => (
            <span key={author.id}>
              <span className="font-normal text-muted-foreground">{listJoin(index, study.authors.length)}</span>
              {author.url ? (
                <a href={author.url} rel="author" className={`underline-offset-4 hover:underline ${SINTEZA_FOCUS}`}>
                  {author.name}
                </a>
              ) : (
                author.name
              )}
            </span>
          ))}
        </p>
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        <time dateTime={study.revisedAt}>{OPENING.date}</time>
        <span aria-hidden="true"> — </span>
        <span className="whitespace-nowrap tabular-nums">{minutesRo(study.readingMinutes)} de lectură</span>
      </p>
    </div>
  )
}

/**
 * The contents, from Carte: the eight chapters in a plain list, each with its
 * vignette, and in words which of them is not written yet. It is the page's
 * one list of chapters and the navigation of a reader without script; the
 * reading bar sits directly above it and is its visible heading („Cuprins"),
 * so the page never says it twice. Under the list, before the first chapter,
 * the AI Act notice (art. 50(4)–(5)) from the study's own `aiUse`, in words and
 * linked to the account on the methodology page (owner, 8 December 2026: here,
 * in place of the draft's edition note).
 */
function Contents() {
  const { study } = OPENING
  const type = useSintezaType()
  const titleId = `${SINTEZA_CONTENTS_ID}-titlu`
  return (
    <nav id={SINTEZA_CONTENTS_ID} aria-labelledby={titleId} className={`${SINTEZA_LAYOUT.page} scroll-mt-12 pb-14 @4xl/sinteza:pb-20`}>
      <h2 id={titleId} className="sr-only">
        Cuprins
      </h2>
      <ol className="grid gap-x-12 @5xl/sinteza:grid-flow-col @5xl/sinteza:grid-cols-2 @5xl/sinteza:grid-rows-4">
        {OPENING.chapters.map((chapter) => {
          const written = isWritten(chapter)
          return (
            <li key={chapter.id} className="border-b">
              <a
                href={`#${chapterAnchor(chapter.anchor)}`}
                className={`group grid min-h-16 grid-cols-[4rem_1rem_minmax(0,1fr)] items-center gap-x-3 py-3 ${SINTEZA_FOCUS}`}
              >
                <CarteVignette chapterId={chapter.id} size="xs" className={written ? '' : 'opacity-50'} />
                <span className="self-baseline text-sm leading-6 text-muted-foreground tabular-nums">{chapter.number}</span>
                <span className="min-w-0 self-baseline">
                  <span className={`${type.contentsTitle} underline-offset-4 group-hover:underline ${written ? '' : 'text-muted-foreground'}`}>{chapter.title.ro}</span>
                  {written ? null : <span className="block text-xs leading-5 text-muted-foreground">în lucru</span>}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
      {study.aiUse ? (
        <div role="note" className={`${SINTEZA_LAYOUT.measure} mt-6 border-l-2 border-foreground pl-3 text-sm leading-6`}>
          <p className="font-medium">
            <Link
              to="/studii/$slug/metodologie"
              params={{ slug: SLUG }}
              hash={STUDY_AI_USE_ANCHOR}
              className={`underline decoration-border decoration-1 underline-offset-4 hover:decoration-foreground ${SINTEZA_FOCUS}`}
            >
              Cum am folosit inteligența artificială
            </Link>
          </p>
          <p className="mt-1 text-pretty text-muted-foreground">{study.aiUse.notice.ro}</p>
        </div>
      ) : null}
    </nav>
  )
}

/**
 * The sentences set as pull-quotes. Each is looked up in the paragraph that is
 * being rendered and drawn only where it is found, so a quote can never say
 * something the chapter does not; none of them carries a number. `phone` says
 * whether the quote is also shown on a narrow page, where it opens its
 * paragraph instead of sitting beside it.
 */
const PULL_QUOTES = [
  { text: 'domiciliul din acte nu arată unde trăiesc oamenii, iar diferența față de recensământ nu este o creștere', phone: false },
  { text: 'Cifra arată unde lucrează salariații, nu unde locuiesc, și nu măsoară naveta', phone: true },
] as const

function sentence(text: string): string {
  return `${text.charAt(0).toLocaleUpperCase('ro')}${text.slice(1)}.`
}

/** A repeat of a sentence of the prose, so it is hidden from assistive technology: the paragraph already says it. */
function PullQuote({ text, className }: { readonly text: string; readonly className: string }) {
  const type = useSintezaType()
  return (
    <aside aria-hidden="true" className={`border-t-2 border-foreground pt-3 ${className}`}>
      <p className={type.pullQuote}>{sentence(text)}</p>
    </aside>
  )
}

function plainText(children: ReactNode): string {
  return Children.toArray(children)
    .filter((child): child is string => typeof child === 'string')
    .join('')
}

function Paragraph({ children }: ComponentProps<'p'>) {
  const type = useSintezaType()
  const text = plainText(children)
  const quote = PULL_QUOTES.find((candidate) => text.includes(candidate.text))
  return (
    <>
      {quote?.phone ? <PullQuote text={quote.text} className={`${SINTEZA_LAYOUT.measure} my-4 @4xl/sinteza:hidden`} /> : null}
      <p className={`${SINTEZA_LAYOUT.measure} @4xl/sinteza:col-start-1 ${type.prose}`}>{children}</p>
      {quote ? <PullQuote text={quote.text} className="hidden max-w-[22rem] self-start @4xl/sinteza:col-start-2 @4xl/sinteza:mt-2 @4xl/sinteza:block" /> : null}
    </>
  )
}

const COMPONENTS: MDXComponents = {
  Figure: SintezaCoverageFigure,
  Claim: CarteClaim,
  p: Paragraph,
}

/** A written chapter opens under the page's one full-strength rule: its vignette, „Capitolul N", the large title, the sentence that says what it covers. */
function WrittenChapter({ chapter }: { readonly chapter: StudyChapter }) {
  const type = useSintezaType()
  const id = chapterAnchor(chapter.anchor)
  return (
    <section id={id} aria-labelledby={`${id}-titlu`} className="scroll-mt-12 border-t border-foreground pt-8 pb-14 @4xl/sinteza:pt-12 @4xl/sinteza:pb-20">
      <CarteVignette chapterId={chapter.id} size="lg" />
      <p className={`mt-8 ${SINTEZA_LABEL}`}>Capitolul {chapter.number}</p>
      <h2 id={`${id}-titlu`} className={`mt-3 max-w-[18ch] ${type.chapterTitle}`}>
        {chapter.title.ro}
      </h2>
      <p className={`${SINTEZA_LAYOUT.measure} mt-5 ${type.dek}`}>{chapter.summary.ro}</p>
      {/* One column of prose and a margin: a pull-quote lands in the margin beside the paragraph it repeats, and the figure takes both. */}
      <div className={`mt-10 gap-y-6 @4xl/sinteza:gap-y-7 ${SINTEZA_LAYOUT.columns}`}>
        <OpeningProse components={COMPONENTS} />
      </div>
    </section>
  )
}

/**
 * A chapter that is not written: one quiet row of text under a hairline, with
 * its number, its title and the sentence that says what it will cover (in the
 * margin on a wide page). It carries no vignette: the contents list already
 * draws all eight, and a second column of them here would read as the same
 * list twice. What only this row has is the summary. Its section, id and
 * heading always exist, so every contents link lands and an anchor shared
 * early keeps working.
 */
function ChapterShell({ chapter }: { readonly chapter: StudyChapter }) {
  const type = useSintezaType()
  const id = chapterAnchor(chapter.anchor)
  return (
    <section id={id} aria-labelledby={`${id}-titlu`} className={`scroll-mt-12 border-t py-5 @4xl/sinteza:items-end ${SINTEZA_LAYOUT.columns}`}>
      <div className="min-w-0">
        {/* No badge over the title (owner, 2026-12-08): „în lucru” is said in words, as in the contents list. */}
        <p className={SINTEZA_LABEL}>Capitolul {chapter.number} · în lucru</p>
        <h2 id={`${id}-titlu`} className={`mt-1 ${type.shellTitle}`}>
          {chapter.title.ro}
        </h2>
      </div>
      <p className="mt-1.5 text-sm leading-6 text-pretty text-muted-foreground @4xl/sinteza:mt-0 @4xl/sinteza:max-w-[26rem]">{chapter.summary.ro}</p>
    </section>
  )
}

/** Where the article sends a reader who wants their own locality. The explorer is not built yet, and the block says so. */
function ExplorerCallToAction() {
  return (
    <aside
      aria-labelledby="sinteza-explorator-titlu"
      className="grid gap-x-10 gap-y-8 border-t py-10 @3xl/sinteza:grid-cols-[minmax(0,1fr)_auto] @3xl/sinteza:items-center @4xl/sinteza:py-16"
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-primary">Explorator</p>
        <h2
          id="sinteza-explorator-titlu"
          className={`mt-3 max-w-[16ch] text-4xl leading-[1.1] font-bold tracking-[-0.04em] text-balance @3xl/sinteza:text-6xl ${SINTEZA_DISPLAY}`}
        >
          Cum arată situația în localitatea ta?
        </h2>
        <p className="mt-4 max-w-[34rem] text-base leading-7 text-pretty text-muted-foreground">Exploratorul este în lucru.</p>
        <Button asChild size="lg" className="mt-5 h-11 px-5 text-base">
          <Link to="/studii/$slug/exploreaza" params={{ slug: SLUG }}>
            Deschide exploratorul <span aria-hidden="true">→</span>
          </Link>
        </Button>
      </div>
      <RevistaVignette name="pin" className="w-32 justify-self-start @3xl/sinteza:w-56" />
    </aside>
  )
}

const ONWARD = `group flex min-h-14 items-baseline justify-between gap-4 border-b py-4 text-lg leading-7 font-semibold tracking-tight hover:text-primary ${SINTEZA_FOCUS}`

/** The end, from Carte: where to check the study, where to look up one's own locality, the way back to all studies, and the colophon. Plain rows, not cards. */
function Footer() {
  const { study } = OPENING
  return (
    <footer className={`mt-10 border-t border-foreground @4xl/sinteza:mt-14 ${SINTEZA_LAYOUT.measure}`}>
      <Link to="/studii/$slug/metodologie" params={{ slug: SLUG }} className={ONWARD}>
        Metodologie, surse și date
        <span aria-hidden="true" className="text-muted-foreground group-hover:text-primary">
          →
        </span>
      </Link>
      <Link to="/studii/$slug/exploreaza" params={{ slug: SLUG }} className={ONWARD}>
        Cum arată situația în localitatea ta?
        <span aria-hidden="true" className="text-muted-foreground group-hover:text-primary">
          →
        </span>
      </Link>
      <Link to="/studii" className={ONWARD}>
        Toate studiile
        <span aria-hidden="true" className="text-muted-foreground group-hover:text-primary">
          →
        </span>
      </Link>
      <p className="mt-6 text-sm leading-6 text-pretty text-muted-foreground">
        Ediția {study.edition}, actualizată la <time dateTime={study.revisedAt}>{OPENING.date}</time>.{' '}
        <Link
          to="/studii/$slug/editii"
          params={{ slug: SLUG }}
          className={`text-foreground underline decoration-border decoration-1 underline-offset-2 hover:decoration-foreground ${SINTEZA_FOCUS}`}
        >
          Ediții și corecturi
        </Link>
      </p>
    </footer>
  )
}

/** `?font=serif` sets the study's own words in the serif stand-in; anything else is Inter. */
function readFace(search: Record<string, unknown>): CarteFace {
  return search.font === 'serif' ? 'serif' : 'inter'
}

export function SintezaVariant() {
  const face = readFace(useSearch({ strict: false }))
  // The stand-in face for the study's voice (an inline style, as the prototyping rules allow for a font stand-in).
  const voice = { '--sinteza-voice': face === 'serif' ? CARTE_SERIF_STACK : 'inherit' } as CSSProperties
  const writtenAt = OPENING.chapters.findIndex(isWritten)
  const before = OPENING.chapters.slice(0, writtenAt)
  const written = OPENING.chapters[writtenAt]
  const after = OPENING.chapters.slice(writtenAt + 1)
  return (
    <OpeningStudy>
      <CarteFaceContext value={face}>
        <article
          id={SINTEZA_ARTICLE_ID}
          lang="ro"
          data-dev-marker={PROTOTYPE_MARKER}
          style={voice}
          className={`${SINTEZA_LAYOUT.root} scroll-mt-4 bg-background pb-24`}
        >
          <Cover />
          <SintezaReadingBar />
          <Contents />
          <EnunturiBand />
          <div className={SINTEZA_LAYOUT.page}>
            {before.map((chapter) => (
              <ChapterShell key={chapter.id} chapter={chapter} />
            ))}
            {written ? <WrittenChapter chapter={written} /> : null}
            <ExplorerCallToAction />
            {after.map((chapter) => (
              <ChapterShell key={chapter.id} chapter={chapter} />
            ))}
            <Footer />
          </div>
        </article>
      </CarteFaceContext>
    </OpeningStudy>
  )
}
