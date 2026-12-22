import { useHydrated } from '@tanstack/react-router'
import { Fragment } from 'react'
import { ArrowDown, ArrowRight, ArrowUpRight, ChartNoAxesColumn, Gamepad2, BookOpen } from 'lucide-react'
import { BlockText, References } from './passage'
import { STUDY_ARTICLE_LAYOUT as layout, STUDY_ARTICLE_TYPE as type, STUDY_DISPLAY, STUDY_RULE } from '@/features/studies/components/study-theme'
import { STUDY } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { StudyCover } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/article/cover'
import { BylinePortraits } from './byline-portraits'
import { Shell, Share } from './layout'
import { editionDate } from './edition-date'
import { pages, useStudyLinks, inline, subtle, methods, stories } from './links'
import { Pixel } from './chapter-art/picture'
import chapters from './article'
import { navigation } from './outline'
import comparisons from './comparisons.json'

function Cover() {
  return (
    <header
      className={layout.page + ' grid gap-x-6 gap-y-7 py-9 @4xl/article:grid-cols-2 @4xl/article:gap-y-8 @4xl/article:py-14 @6xl/article:py-20'}
    >
      <div className="@container/headline min-w-0 @4xl/article:[&>h1]:text-[min(14cqw,5.5rem)]">
        <h1 className={type.title + ' hyphens-auto'}>{STUDY.title.ro}</h1>
        <p className={type.standfirst + ' mt-6 max-w-[35rem]'}>{STUDY.subtitle.ro}</p>
      </div>
      <div className="mt-1 @container/byline @4xl/article:mt-0">
        <div className="grid items-center gap-x-3 gap-y-2 @xs/byline:grid-cols-[auto_1fr] @lg/byline:gap-y-1">
          <div className="@lg/byline:row-span-2">
            <BylinePortraits />
          </div>
          <p className="text-sm leading-5 font-medium">
            {STUDY.authors[0].name}
            <span className="hidden @min-[33rem]/byline:inline"> · </span>
            <span className="block @min-[33rem]/byline:inline">
              {STUDY.authors
                .slice(1)
                .map((author) => author.name)
                .join(' · ')}
            </span>
          </p>
          <p className="col-span-full text-sm leading-5 text-muted-foreground @lg/byline:col-span-1">
            {STUDY.status === 'preview' && 'În revizuire · '}
            <time dateTime={STUDY.revisedAt}>{editionDate}</time> · {STUDY.readingMinutes} min de lectură
          </p>
        </div>
      </div>
      {/* Share the header rows so the city ends above the byline and its key starts beside the names. */}
      <div
        aria-hidden
        className={
          'mx-auto w-full max-w-[36rem] min-w-0 @4xl/article:col-start-2 @4xl/article:row-span-2 @4xl/article:row-start-1 ' +
          '@4xl/article:grid @4xl/article:max-w-none @4xl/article:grid-rows-subgrid @4xl/article:items-start @4xl/article:[&>svg]:self-end ' +
          '@4xl/article:[&>p]:mt-0 @4xl/article:[&>p]:gap-x-2 @4xl/article:[&>p]:tracking-normal @5xl/article:[&>p]:gap-x-4 @6xl/article:[&>p]:text-sm'
        }
      >
        <StudyCover locale="ro" />
      </div>
    </header>
  )
}
function Comparison({ id }: { readonly id: 'pop' | 'metro' }) {
  const { url } = useStudyLinks()
  const chart = comparisons[id]
  return (
    <figure className="my-9 space-y-5 border-y py-6">
      <figcaption className="text-base leading-6 font-semibold">{chart.title}</figcaption>
      {chart.rows.map((row) => (
        <div key={row.label}>
          <div className="mb-2 flex items-baseline justify-between gap-2 text-sm leading-5">
            <span>{row.label}</span>
            <strong className="shrink-0 text-base font-semibold tabular-nums">{row.value}</strong>
          </div>
          <svg viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden className="h-3 w-full">
            <rect width="100" height="2" className="fill-muted" />
            <rect width={row.pct} height="2" className="fill-choropleth-5" />
          </svg>
        </div>
      ))}
      <a className={subtle} href={url('metoda', methods[navigation.fromDecember(id === 'pop' ? 1 : 4)])}>
        {chart.source} <ArrowUpRight size={14} />
      </a>
    </figure>
  )
}
function Contents() {
  const { url } = useStudyLinks()
  return (
    <section className={layout.page + ' mt-16 pb-10'} id="capitole">
      <h2 className={type.bandTitle + ' mb-7'}>Cuprins</h2>
      <ol className="gap-12 @4xl/article:columns-2">
        {chapters.slice(1, -1).map((c, i) => (
          <li key={c.id} className="break-inside-avoid border-t">
            {navigation.partHeading(i + 1) && <h3 className={type.label + ' pt-4'}>{navigation.partHeading(i + 1)}</h3>}
            <a href={'#' + c.id} className="group flex min-h-20 items-center gap-2 py-4 hover:text-primary @sm/article:gap-4">
              <span className="text-sm text-muted-foreground tabular-nums">{String(i + 1).padStart(2, '0')}</span>
              <Pixel n={i + 1} />
              <span className={type.contentsTitle + ' flex-1 group-hover:underline'}>{c.title}</span>
              <ArrowDown size={16} className="hidden shrink-0 text-muted-foreground @sm/article:block" />
            </a>
          </li>
        ))}
      </ol>
      <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
        {STUDY.aiUse?.notice.ro}{' '}
        <a className={inline} href={url('metoda', 'autori')}>
          Despre autori
        </a>
      </p>
    </section>
  )
}
// MDX controls where illustrations interrupt the reviewed passages. Number citations
// once per chapter so an illustration never restarts the numbering.
const sections = chapters.map(({ items }) => {
  let citation = 0
  return items.map((block, index) => ({
    block,
    index,
    n: block.refs.length && block.text ? ++citation : 0,
  }))
})

// Native fragment links also work during a slow download. Keep a targeted
// list mounted if the reader followed a note before the controls hydrated.
function ChapterNotes({ index }: { readonly index: number }) {
  const { url } = useStudyLinks()
  const hydrated = useHydrated()
  const notes = sections[index].filter(({ n }) => n > 0)
  if (!notes.length) return null
  return (
    <details suppressHydrationWarning className={hydrated ? 'border-t py-4 [&:not([open])]:hidden' : 'border-t py-4'}>
      <summary className="cursor-pointer text-base font-semibold">Surse și note</summary>
      <ol className="list-decimal space-y-4 pl-6 text-sm">
        {notes.map(({ block, n }) => {
          const method = block.method ?? methods[index]
          return (
            <li key={n} id={`nota-${index}-${n}`} tabIndex={-1} className="scroll-mt-20 py-2 target:bg-muted">
              <References compact refs={block.refs.filter(([, href]) => href !== '?v=metoda#' + method)} />
              <a className={subtle + ' mt-2'} href={url('metoda', method)}>Cum am calculat</a>
            </li>
          )
        })}
      </ol>
    </details>
  )
}

function SectionBody({ index }: { readonly index: number }) {
  const { url } = useStudyLinks()
  const items = sections[index].slice(index === 0 ? 1 : 0)
  const hasSummary = index > 0 && index <= STUDY.chapters.length && !items[0].n && items[0].block.text.endsWith('?') && items[1]?.block.text.startsWith('- ')
  const passages = hasSummary ? items.slice(2) : items
  return (
    <>
      {hasSummary && (
        <aside aria-label="Pe scurt" className="mb-9 border-l-2 border-choropleth-5 pl-4 sm:pl-6">
          <p className="mb-2 text-sm font-medium text-muted-foreground">Pe scurt</p>
          <p className="mb-3 font-semibold text-pretty">{items[0].block.text}</p>
          <div className="text-[0.94em] leading-relaxed [&_li]:text-pretty [&_ul]:marker:text-choropleth-5">
            <BlockText block={items[1].block} n={items[1].n} chapter={index} />
          </div>
        </aside>
      )}
      {passages.map(({ block, index: key, n }) => (
        <Fragment key={key}>
          {block.before === 'explore' ? (
            <div className="flex flex-wrap gap-x-6 gap-y-2 border-y py-4">
              <a className={subtle} href={url('vizual')}>
                <ChartNoAxesColumn size={17} />
                Sinteza vizuală <ArrowRight size={14} />
              </a>
              <a className={subtle} href={url('play')}>
                <Gamepad2 size={17} />
                {pages.play} <ArrowRight size={14} />
              </a>
            </div>
          ) : block.before ? <Comparison id={block.before} /> : null}
          <BlockText block={block} n={n} chapter={index} />
        </Fragment>
      ))}
    </>
  )
}

function ReaderSection({ index }: { readonly index: number }) {
  const { url } = useStudyLinks()
  const c = chapters[index]
  const intro = index === 0
  return (
    <section id={c.id} className={layout.page + ' scroll-mt-14'}>
      {navigation.aliases[index].map((id) => (
        <span key={id} id={id} aria-hidden="true" className="block h-0 scroll-mt-14" />
      ))}
      <div
        className={
          'grid gap-6 py-10 @4xl/article:grid-cols-[minmax(10rem,1fr)_minmax(0,42rem)_minmax(0,0.65fr)] @4xl/article:gap-x-10 @4xl/article:py-16 ' +
          (intro ? '' : STUDY_RULE.quiet)
        }
      >
        <aside className="min-w-0 @4xl/article:row-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 @4xl/article:sticky @4xl/article:top-24 @4xl/article:block">
            {index > 0 && index < chapters.length - 1 && <Pixel n={index} large />}
            <p className={type.label}>{intro ? 'Introducere' : index === chapters.length - 1 ? 'Concluzii' : 'Capitolul ' + String(index).padStart(2, '0')}</p>
            <div className="mt-5 hidden gap-2 @4xl/article:grid">
              {stories[index] && (
                <a href={url('vizual', stories[index])} className={subtle}>
                  <ChartNoAxesColumn size={15} />
                  Vezi sinteza
                </a>
              )}
              <a href={url('metoda', methods[index])} className={subtle}>
                <BookOpen size={15} />
                Metodă și surse
              </a>
              <div className="-ml-2">
                <Share href={url('studiu', c.id)} label="Copiază linkul" />
              </div>
            </div>
          </div>
        </aside>
        <div className="@container/chapter min-w-0 @4xl/article:col-span-2">
          {intro ? (
            <h2 className={type.bandTitle + ' max-w-[32ch]'}>{c.items[0].text}</h2>
          ) : (
            <h2
              className={`${STUDY_DISPLAY} max-w-[32ch] text-[clamp(2rem,6.25cqw,3.25rem)] leading-[1.14] font-semibold tracking-[-0.025em] text-balance`}
            >
              {c.title}
            </h2>
          )}
        </div>
        <div className={type.prose + ' min-w-0 space-y-6 @4xl/article:col-start-2'}>
          <SectionBody index={index} />
          <ChapterNotes index={index} />
          <div className="flex flex-wrap items-center gap-4 border-t pt-4 @4xl/article:hidden">
            <a href={url('metoda', methods[index])} className={subtle}>
              Metodă și surse
            </a>
            {stories[index] && (
              <a href={url('vizual', stories[index])} className={subtle}>
                Sinteză vizuală
              </a>
            )}
            <Share href={url('studiu', c.id)} />
          </div>
        </div>
      </div>
    </section>
  )
}
export function Reader() {
  return (
    <Shell page="studiu" cover={<Cover />}>
      <ReaderSection index={0} />
      <Contents />
      {chapters.slice(1).map((c, i) => (
        <ReaderSection key={c.id} index={i + 1} />
      ))}
    </Shell>
  )
}
