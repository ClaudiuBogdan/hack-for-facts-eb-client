import { panels } from './panels'
import { captions } from './captions'
import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { FigureFooter } from '../findings/figure-footer'
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react'
import { Shell, Share } from './layout'
import { useStudyLinks } from './links'
import { Pixel } from './chapter-art/picture'
import { Horizon } from './synthesis/horizon'
import { useHydrated } from '@tanstack/react-router'
import { ErrorBoundary } from '@/components/errors/ErrorBoundary'
import { STUDY_ARTICLE_LAYOUT as layout } from '@/features/studies/components/study-theme'
import { FindingPlate } from '../findings/frame'
import { loadCharts } from './charts'
import { caveatOf } from './caveats'
import tables from './tables.json'
import { PALETTE } from './synthesis/theme'

// Every finding sits on one page in reading order, grouped in five themes. Each shows its title,
// intro and chart; its data, note and sources open on request. The theme tabs, and on wide screens
// the theme's list of charts, follow the reader and jump on click. Charts load as they come near.
type Key = keyof typeof panels
const themes = [
  { id: 'teritorii', label: 'Orașe și comune', question: 'Unde crește populația?', art: 3, items: ['metro', 'localitati', 'd01', 'rural'] },
  { id: 'generatii', label: 'Generații', question: 'Cum s-a schimbat România?', art: 2, items: ['history', 'd07', 'copii', 'moves'] },
  { id: 'munca', label: 'Locuire și muncă', question: 'Unde construim și unde muncim?', art: 5, items: ['economie', 'd12', 'work', 'judete'] },
  { id: 'servicii', label: 'Servicii', question: 'Cât de aproape sunt școala și spitalul?', art: 6, items: ['sate', 'scoli', 'spitale'] },
  { id: 'administratie', label: 'Administrație', question: 'Ce poate spune un prag de populație?', art: 8, items: ['vecini', 'finante'] },
] as const satisfies readonly { readonly id: string; readonly label: string; readonly question: string; readonly art: number; readonly items: readonly Key[] }[]
type Theme = (typeof themes)[number]
// Follow-up charts come straight after their lead chart, a step smaller.
const more: Partial<Record<Key, readonly Key[]>> = {
  metro: ['d09', 'sold', 'd10'],
  d01: ['distributie'],
  rural: ['d02'],
  moves: ['ilfov'],
  d07: ['d05'],
  scoli: ['d16'],
  spitale: ['access'],
  finante: ['budget'],
}
const findingsOf = (theme: Theme) =>
  theme.items.flatMap((key) => [{ key, sub: false }, ...(more[key] ?? []).map((sub) => ({ key: sub, sub: true }))])
const label = (key: Key) => panels[key][0]

type Details = 'closed' | 'data' | 'notes'
const quiet =
  'inline-flex min-h-10 items-center gap-1 border-b-2 border-transparent -mb-px whitespace-nowrap hover:text-foreground aria-expanded:border-(--blue) aria-expanded:text-foreground'

// Under the chart: the caveat (if any), then two quiet toggles and sharing. One panel opens at a time.
function Row({ id, details, setDetails, target }: {
  readonly id: Key
  readonly details: Details
  readonly setDetails: (details: Details) => void
  readonly target: string
}) {
  const { url } = useStudyLinks()
  if (!useHydrated()) return null
  const caveat = caveatOf(id)
  const toggle = (kind: Exclude<Details, 'closed'>, text: string) => (
    <button
      type="button"
      className={quiet}
      aria-expanded={details === kind}
      aria-controls={target}
      aria-label={text + ' · ' + label(id)}
      onClick={() => setDetails(details === kind ? 'closed' : kind)}
    >
      {text}
      <ChevronDown aria-hidden className={'size-3.5 ' + (details === kind ? 'rotate-180' : '')} />
    </button>
  )
  return (
    <div className="actions mt-6">
      {caveat && <p className="mb-3 max-w-[68ch] text-[13px] leading-5 text-muted-foreground">{caveat}</p>}
      <div className="storyFoot flex items-center gap-6 border-b text-[13px] font-medium text-muted-foreground @min-[381px]/edition:text-sm">
        {toggle('data', 'Vezi datele')}
        {toggle('notes', 'Note și surse')}
        <span className="ml-auto [&_button]:size-10 [&_button]:p-0 [&_button_span]:sr-only">
          <Share href={url('vizual', id)} label={'Copiază linkul · ' + label(id)} />
        </span>
      </div>
    </div>
  )
}

// After the note: the long-form links (with the notes) or the table. The plain page keeps all of it
// on the page, and a table opened before hydration stays open.
function Extras({ id, table, details, setDetails, target }: {
  readonly id: Key
  readonly table: ReactNode
  readonly details: Details
  readonly setDetails: (details: Details) => void
  readonly target: string
}) {
  const [, n, method] = panels[id]
  const { url, chapterLink } = useStudyLinks()
  const link =
    'inline-flex min-h-9 items-center gap-1 font-medium underline decoration-border underline-offset-4 hover:text-primary hover:decoration-current'
  const concentration = id === 'd01' && (
    <a className={link + ' ml-4'} href={url('demografie', 'concentrare')}>Compară populația și salariații</a>
  )
  if (!useHydrated()) {
    return (
      <div className="actions mt-3 border-t pt-1 text-sm">
        <details
          ref={(native) => {
            if (native?.open) setDetails('data')
          }}
          suppressHydrationWarning
          className="min-w-0 [&>div]:max-h-96"
        >
          <summary className="cursor-pointer py-3 font-semibold">Vezi datele</summary>
          {table}
        </details>
        <a className="mr-5 underline" href={url('metoda', method)}>Metodă și surse</a>
        <a className="underline" href={chapterLink(n)}>Capitolul {n}</a>
        {concentration}
      </div>
    )
  }
  return (
    <div id={target} className="actions">
      {details === 'notes' && (
        <p className="flex flex-wrap gap-x-6 border-l-2 border-(--light) pb-1 pl-4 text-[13px]">
          <a className={link} href={chapterLink(n)}>
            Capitolul {n} din studiu <ArrowUpRight aria-hidden className="size-3.5" />
          </a>
          <a className={link} href={url('metoda', method)}>
            Metodă și surse, pe larg <ArrowUpRight aria-hidden className="size-3.5" />
          </a>
          {concentration}
        </p>
      )}
      {details === 'data' && (
        <div className="mt-3 rounded-md border [&>div]:mt-0 [&>div]:max-h-96 [&>div]:overscroll-contain [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-background [&_td]:py-2 [&_td]:whitespace-nowrap [&_th]:px-3 [&_td]:px-3 [&_th]:font-medium [&_th:first-child]:sticky [&_th:first-child]:left-0 [&_th:first-child]:max-w-[35cqw] [&_th:first-child]:bg-background [&_th:first-child]:break-words [&_th:not(:first-child)]:whitespace-nowrap [&_tr:first-child]:border-t-0">
          {table}
        </div>
      )}
    </div>
  )
}

// The plate's own note (p) and #d01's source list show only under „Note și surse” once interactive.
// Literal class names: Tailwind reads the source text, so they cannot be assembled from parts.
const frame = [
  '[&_figure>div>h3]:max-w-[26em] [&_figure>div>h3]:text-[clamp(23px,2.9cqw,32px)] [&_figure>div>h3]:leading-[1.12]',
  '[&_p.mb-7]:mb-5 [&_p.mb-7]:max-w-[64ch] [&_p.mb-7]:text-foreground/80 [&_p.mb-5.max-w-3xl]:text-foreground/80',
  '[&[data-details=closed]>*>*>figure>div>p]:hidden [&[data-details=closed]>*>*>figure>div>p+div:not(.actions)]:hidden [&[data-details=data]>*>*>figure>div>p]:hidden [&[data-details=data]>*>*>figure>div>p+div:not(.actions)]:hidden',
  '[&[data-details=notes]>*>*>figure>div>p]:mt-4 [&[data-details=notes]>*>*>figure>div>p]:border-l-2 [&[data-details=notes]>*>*>figure>div>p]:border-(--light) [&[data-details=notes]>*>*>figure>div>p]:pl-4 [&[data-details=notes]>*>*>figure>div>p]:text-foreground/80',
  '[&[data-details=notes]>*>*>figure>div>p+div:not(.actions)]:mt-0 [&[data-details=notes]>*>*>figure>div>p+div:not(.actions)]:border-l-2 [&[data-details=notes]>*>*>figure>div>p+div:not(.actions)]:border-(--light) [&[data-details=notes]>*>*>figure>div>p+div:not(.actions)]:pt-3 [&[data-details=notes]>*>*>figure>div>p+div:not(.actions)]:pl-4',
  '[&>*>*>figure>div>p]:text-[13px] [&>*>*>figure>div>p]:leading-5 [&>*>*>figure>div>p_span]:text-[13px]',
].join(' ')

function StaticChart({ id }: { readonly id: Key }) {
  const { title, intro, columns, rows, links } = tables[id]
  const note = id === 'd07' ? 'Populația rezidentă la 1 ianuarie. Estimarea pentru 2026 este provizorie.' : captions[id].note
  return (
    <FindingPlate title={title} table={{ caption: title, columns, rows }}
      source={<>{note}<span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {links.map(([name, href], i) => <a key={i} href={href} className="underline" target="_blank" rel="noopener noreferrer">{name}</a>)}
      </span></>}>
      <p className="mb-5 max-w-3xl text-base leading-7 text-muted-foreground">{intro}</p>
    </FindingPlate>
  )
}

// Reuse the same metadata and table when offline, while loading, or after a chart error.
function Finding({ id, sub }: { readonly id: Key; readonly sub: boolean }) {
  const root = useRef<HTMLElement>(null)
  const hydrated = useHydrated()
  const [Chart, setChart] = useState<ComponentType | null>(null)
  const [details, setDetails] = useState<Details>('closed')
  const target = useId()
  useEffect(() => {
    const node = root.current
    if (!node) return
    let active = true
    let requested = false
    function request() {
      if (requested) return
      requested = true
      void loadCharts[id]().then((component) => {
        if (active) setChart(() => component)
      }).catch(() => { /* Keep the native table and sources on a chunk failure. */ })
    }
    if (!window.IntersectionObserver) {
      request()
      return () => {
        active = false
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) request()
    }, { rootMargin: '70% 0px' })
    observer.observe(node)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [id])
  return (
    <section
      ref={root}
      id={id}
      data-details={hydrated ? details : undefined}
      className={
        'story scroll-mt-28 py-[clamp(36px,5cqw,60px)] first:pt-0 ' +
        (sub ? 'related [&_figure>div>h3]:!text-[clamp(20px,2.4cqw,26px)] ' : '[&:not(:first-child)]:border-t ') +
        frame
      }
    >
      <FigureFooter.Provider
        value={{
          related: <Row id={id} details={details} setDetails={setDetails} target={target} />,
          links: (table) => <Extras id={id} table={table} details={details} setDetails={setDetails} target={target} />,
        }}
      >
        {Chart ? (
          <ErrorBoundary fallback={() => <StaticChart id={id} />}>
            <Chart />
          </ErrorBoundary>
        ) : <StaticChart id={id} />}
      </FigureFooter.Provider>
    </section>
  )
}

// The theme and the finding in view: a band from under the sticky bars to just above the middle.
function useInView() {
  const [current, setCurrent] = useState<{ readonly theme: Theme['id']; readonly key: Key | '' }>({ theme: themes[0].id, key: '' })
  useEffect(() => {
    if (!window.IntersectionObserver) return
    const seen = new Map<string, boolean>()
    const keys = themes.flatMap((t) => findingsOf(t).map((f) => f.key))
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) seen.set(entry.target.id, entry.isIntersecting)
      const theme = themes.find((t) => seen.get(t.id))
      const key = [...keys].reverse().find((k) => seen.get(k))
      if (theme) setCurrent({ theme: theme.id, key: key ?? '' })
    }, { rootMargin: '-110px 0px -55% 0px' })
    for (const id of [...themes.map((t) => t.id), ...keys]) {
      const node = document.getElementById(id)
      if (node) observer.observe(node)
    }
    return () => observer.disconnect()
  }, [])
  // Keep the current theme's tab visible in the strip on narrow screens.
  useEffect(() => {
    const strip = document.querySelector<HTMLElement>('nav[aria-label="Temele sintezei"] ul')
    const tab = strip?.querySelector<HTMLElement>('[aria-current="true"]')
    if (strip && tab) strip.scrollTo({ left: tab.offsetLeft - 20, behavior: 'smooth' })
  }, [current.theme])
  return current
}

// Lazy charts above a linked finding change height as they load. Follow the target until the
// reader takes control.
function useChartAnchor() {
  useEffect(() => {
    if (!window.ResizeObserver) return
    let stop: (() => void) | undefined
    function follow() {
      stop?.()
      let id = location.hash.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {
        return
      }
      if (!(id in panels || themes.some((t) => t.id === id))) return
      const events = new AbortController()
      const observer = new ResizeObserver(() => document.getElementById(id)?.scrollIntoView())
      const stage = document.querySelector('.visualEdition')
      if (stage) observer.observe(stage)
      stop = () => {
        observer.disconnect()
        events.abort()
      }
      for (const name of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(name, stop, { passive: true, signal: events.signal })
      }
    }
    follow()
    window.addEventListener('hashchange', follow)
    return () => {
      stop?.()
      window.removeEventListener('hashchange', follow)
    }
  }, [])
}

// Wide screens: the theme's charts beside them, the one in view marked. Follow-up charts show under
// their lead while that group is being read, so the list stays one line per lead.
function ChartList({ theme, current }: { readonly theme: Theme; readonly current: Key | '' }) {
  const item = (key: Key, sub: boolean) => (
    <a
      href={'#' + key}
      aria-current={key === current ? 'true' : undefined}
      className={
        '-ml-px flex items-center border-l-2 border-transparent text-pretty text-muted-foreground hover:text-foreground aria-[current=true]:border-(--blue) aria-[current=true]:text-foreground ' +
        (sub ? 'min-h-9 py-1.5 pl-8 text-[13px] leading-[18px]' : 'min-h-11 py-2 pl-4 text-[15px] leading-5 font-[560]')
      }
    >
      {label(key)}
    </a>
  )
  return (
    <ol className="flex flex-col border-l">
      {theme.items.map((lead) => {
        const subs = more[lead] ?? []
        const open = current !== '' && (lead === current || subs.includes(current))
        return (
          <li key={lead}>
            {item(lead, false)}
            {open && subs.length > 0 && (
              <ol className="mb-1">
                {subs.map((sub) => (
                  <li key={sub}>{item(sub, true)}</li>
                ))}
              </ol>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function Visuals() {
  useChartAnchor()
  const hydrated = useHydrated()
  const { url } = useStudyLinks()
  const current = useInView()
  return (
    <Shell page="vizual">
      <div className={'@container/page ' + PALETTE}>
        <div
          className={
            layout.page +
            " visualEdition [&_:is(button,summary)]:cursor-pointer [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-3 [&_:focus-visible]:outline-primary [&_:is(h1,h2,h3)]:[font-variation-settings:'opsz'_32]"
          }
        >
          <header className="flex flex-col gap-8 pt-9 pb-10 @min-[761px]/page:flex-row @min-[761px]/page:items-center @min-[761px]/page:justify-between @min-[761px]/page:gap-12 @min-[761px]/page:pt-20 @min-[761px]/page:pb-20">
            <div className="min-w-0 flex-1">
              <h1 className="text-[clamp(38px,5.2cqw,72px)] leading-[1.0] font-[720] tracking-[-0.046em] text-balance @min-[761px]/page:whitespace-nowrap">
                România pe scurt
              </h1>
              <p className="mt-4 max-w-[40ch] text-[clamp(17px,1.7vw,22px)] leading-[1.45] text-pretty text-muted-foreground @min-[761px]/page:mt-5">
                Unde crește populația, unde se construiește și cât de aproape sunt școlile și spitalele?
              </p>
            </div>
            <div
              aria-hidden
              className="w-full max-w-[520px] shrink-0 @min-[761px]/page:w-[min(46%,600px)] @min-[761px]/page:max-w-none [&>svg]:h-auto [&>svg]:w-full [&>svg]:max-w-none"
            >
              <Horizon />
            </div>
          </header>

          <nav
            aria-label="Temele sintezei"
            className={'sticky z-20 -mx-5 border-b bg-background/95 px-5 backdrop-blur ' + (hydrated ? 'top-14' : 'top-0')}
          >
            <ul className="flex gap-[clamp(18px,3.4vw,36px)] overflow-x-auto [scrollbar-width:none]">
              {themes.map((t) => (
                <li key={t.id} className="shrink-0">
                  <a
                    href={'#' + t.id}
                    aria-current={hydrated && t.id === current.theme ? 'true' : undefined}
                    className="-mb-px flex h-11 items-center border-b-2 border-transparent text-sm font-[560] whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=true]:border-(--blue) aria-[current=true]:text-foreground"
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {themes.map((t) => (
            <section
              key={t.id}
              id={t.id}
              aria-labelledby={t.id + '-q'}
              className="scroll-mt-24 border-b pt-[clamp(32px,5vw,64px)] last-of-type:border-b-0 @min-[1000px]/page:grid @min-[1000px]/page:grid-cols-[240px_minmax(0,1fr)] @min-[1000px]/page:gap-x-14"
            >
              <div className="@min-[1000px]/page:sticky @min-[1000px]/page:top-[124px] @min-[1000px]/page:self-start @min-[1000px]/page:pb-10">
                <div className="flex items-end justify-between gap-4 @min-[1000px]/page:flex-col @min-[1000px]/page:items-start">
                  <h2 id={t.id + '-q'} className="text-[clamp(30px,3vw,32px)] leading-[1.08] font-[720] tracking-[-0.03em] text-balance">
                    {t.question}
                  </h2>
                  <div aria-hidden className="w-20 shrink-0 @min-[1000px]/page:order-first @min-[1000px]/page:mb-4 @min-[1000px]/page:w-24 [&>svg]:h-auto [&>svg]:w-full">
                    <Pixel n={t.art} />
                  </div>
                </div>
                {hydrated && (
                  <nav aria-label={'Graficele temei ' + t.label} className="mt-6 hidden @min-[1000px]/page:block">
                    <ChartList theme={t} current={current.theme === t.id ? current.key : ''} />
                  </nav>
                )}
              </div>
              <div className="@container/edition mt-8 min-w-0 border-t pt-9 @min-[1000px]/page:mt-0 @min-[1000px]/page:border-t-0 @min-[1000px]/page:pt-0">
                {findingsOf(t).map(({ key, sub }) => (
                  <Finding key={key} id={key} sub={sub} />
                ))}
              </div>
            </section>
          ))}

          <a
            href={url('play')}
            className="mt-6 flex items-center gap-4 border-y py-7 text-[clamp(20px,2.6vw,30px)] leading-tight font-semibold tracking-tight hover:text-primary [&>svg:first-child]:w-[14%] [&>svg:first-child]:max-w-28 [&>svg:last-child]:ml-auto [&>svg:last-child]:shrink-0"
          >
            <Pixel n={1} />
            <span>Explorează localitatea ta și vecinii ei</span>
            <ArrowRight aria-hidden />
          </a>
        </div>
      </div>
    </Shell>
  )
}
