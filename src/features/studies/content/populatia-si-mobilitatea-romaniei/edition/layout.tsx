import { studyShareLink } from './share-link'
import { editionDate } from './edition-date'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useHydrated } from '@tanstack/react-router'
import { ArrowUp, Check, ChevronDown, Copy, List, Menu, X } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { keepStudyLanguage } from '@/features/studies/components/study-links'
import { STUDY_ARTICLE_LAYOUT as layout, STUDY_ARTICLE_TYPE as type } from '@/features/studies/components/study-theme'
import { STUDY } from '..'
import { chapters } from './outline'
import { useStudyLinks, pages, pageRoute, subtle, type Page } from './links'

export function Share({ href, label = 'Copiază linkul' }: { readonly href?: string; readonly label?: string }) {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (status) {
      const id = setTimeout(() => setStatus(''), 2600)
      return () => clearTimeout(id)
    }
  }, [status])
  if (!useHydrated()) return null
  async function copy() {
    const link = studyShareLink(new URL(href ?? location.href, location.href))
    try {
      await navigator.clipboard.writeText(link)
      setStatus('Link copiat')
    } catch {
      window.prompt('Copiază adresa', link)
    }
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={copy}
      className="shrink-0 gap-2 text-muted-foreground"
      aria-label={status || label}
      title={label}
    >
      {status ? <Check size={16} /> : <Copy size={16} />}
      <span aria-live="polite" className={status ? '' : 'hidden @5xl/article:inline'}>
        {status || label}
      </span>
    </Button>
  )
}
function Directory({ onClick }: { readonly onClick?: () => void }) {
  const { chapterLink } = useStudyLinks()
  return (
    <div className="max-h-[70dvh] overflow-y-auto">
      {chapters.map((c, i) => (
        <a key={c.id} href={chapterLink(i)} onClick={onClick} className="flex items-center gap-3 border-b px-2 py-3 text-sm hover:bg-muted">
          <span className="w-5 shrink-0 text-muted-foreground tabular-nums">{i > 0 && i < chapters.length - 1 ? String(i).padStart(2, '0') : '·'}</span>
          {c.title}
        </a>
      ))}
    </div>
  )
}
const pageKeys = Object.keys(pages) as Page[]

function PageLink({ page, className, onClick }: { readonly page: Page; readonly className: string; readonly onClick?: () => void }) {
  return (
    <Link
      to={pageRoute(page)}
      params={{ slug: STUDY.slug }}
      preload={false}
      search={keepStudyLanguage}
      activeOptions={{ exact: true, includeSearch: false }}
      onClick={onClick}
      className={className}
    >
      {pages[page]}
    </Link>
  )
}

function Navigation({ page }: { readonly page: Page }) {
  const [toc, setToc] = useState(false),
    [open, setOpen] = useState(false)
  const [nativeOpen, setNativeOpen] = useState(false)
  const enhanced = useHydrated() && !nativeOpen
  const progress = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  useEffect(() => {
    if (page !== 'studiu') return
    const sections = chapters.map((x) => document.getElementById(x.id))
    const nav = progress.current
    if (!nav) return
    let node = nav.parentElement
    while (node && !/(auto|scroll)/.test(getComputedStyle(node).overflowY)) node = node.parentElement
    const root = node || document.documentElement
    const sync = () => {
      const y = nav.getBoundingClientRect().bottom + 100
      let i = 0
      sections.forEach((s, j) => {
        if (s && s.getBoundingClientRect().top <= y) i = j
      })
      setCurrent(i)
      nav.style.transform = 'scaleX(' + Math.min(1, root.scrollTop / Math.max(1, root.scrollHeight - root.clientHeight)) + ')'
    }
    sync()
    window.addEventListener('scroll', sync, true)
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('scroll', sync, true)
      window.removeEventListener('resize', sync)
    }
  }, [page, enhanced])
  const links = pageKeys.map((key) => (
    <PageLink
      key={key}
      page={key}
      onClick={() => setOpen(false)}
      className="flex min-h-11 items-center border-b-2 border-transparent py-2 text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
    />
  ))
  // The unenhanced directory stays in normal flow so an anchor never lands
  // underneath an open sticky menu. Links work even if hydration fails.
  if (!enhanced) {
    // Let someone already using the directory finish before switching menus.
    const retain = (menu: HTMLDetailsElement | null) => {
      if (menu?.open) setNativeOpen(true)
    }
    const syncMenu = (event: React.SyntheticEvent<HTMLDetailsElement>) =>
      setNativeOpen(!!event.currentTarget.parentElement?.querySelector('details[open]'))
    return (
      <nav aria-label="Navigare în studiu" className="border-y bg-background">
        <div className={layout.page + ' flex flex-wrap items-start justify-between gap-2'}>
          <details ref={retain} onToggle={syncMenu} suppressHydrationWarning className="min-w-0 flex-1 open:basis-full @4xl/article:open:basis-auto">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <List size={17} /> Cuprins <ChevronDown size={14} />
            </summary>
            <Directory />
          </details>
          <details ref={retain} onToggle={syncMenu} suppressHydrationWarning className="open:basis-full @4xl/article:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <Menu size={17} /> Pagini
            </summary>
            {links}
          </details>
          <div className="hidden min-h-14 gap-6 @4xl/article:flex">{links}</div>
        </div>
      </nav>
    )
  }
  return (
    <nav aria-label="Navigare în studiu" className="sticky top-0 z-30 border-y bg-background/95 backdrop-blur-sm">
      <div
        className={
          layout.page +
          ' flex h-14 items-center justify-between gap-2 @4xl/article:grid @4xl/article:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @4xl/article:gap-x-5'
        }
      >
        <div className="flex min-w-0 items-center gap-2">
          <Popover open={toc} onOpenChange={setToc}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="-ml-2 shrink-0 gap-2">
                <List size={17} />
                Cuprins
                <ChevronDown size={14} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(24rem,90vw)] p-2">
              <Directory onClick={() => setToc(false)} />
            </PopoverContent>
          </Popover>
          {page === 'studiu' && current > 0 ? (
            <span
              title={chapters[current].title}
              className="hidden min-w-0 truncate border-l pl-3 text-sm text-muted-foreground @6xl/article:block"
            >
              {chapters[current].title}
            </span>
          ) : null}
        </div>
        <div className="hidden h-full items-stretch gap-6 @4xl/article:flex">{links}</div>
        <div className="flex items-center gap-1 justify-self-end">
          <Share />
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1 @4xl/article:hidden" aria-label="Paginile studiului">
                {open ? <X size={17} /> : <Menu size={17} />}
                <span className="hidden @sm/article:inline">{pages[page]}</span>
                <span className="text-xs @sm/article:hidden">Pagini</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="grid gap-1">
              {links}
            </PopoverContent>
          </Popover>
        </div>
      </div>
      {page === 'studiu' ? (
        <div aria-hidden ref={progress} className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-choropleth-5" />
      ) : null}
    </nav>
  )
}
export function Shell({ page, cover, children }: { readonly page: Page; readonly cover?: ReactNode; readonly children: ReactNode }) {
  const { url } = useStudyLinks()
  useEffect(() => {
    function position() {
      if (!location.hash) return
      let hash = location.hash.slice(1)
      try {
        hash = decodeURIComponent(hash)
      } catch {
        return
      }
      const target = document.getElementById(hash)
      if (!target) return
      if (target instanceof HTMLDetailsElement) target.open = true
      target.closest('details')?.setAttribute('open', '')
      target.scrollIntoView()
    }
    const id = requestAnimationFrame(position)
    window.addEventListener('hashchange', position)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('hashchange', position)
    }
  }, [page])
  return (
    <div lang="ro" id="sus" className={layout.root + ' study-reader bg-background text-neutral-950 dark:text-foreground'}>
      {cover}
      <Navigation page={page} />
      {children}
      <footer className="mt-20 border-t py-10">
        <div className={layout.page}>
          <div className="flex flex-wrap justify-between gap-5">
            <a href={url('studiu')} className="font-semibold">
              România dincolo de granițele administrative
            </a>
            <a
              href="#sus"
              className={subtle}
              onClick={(event) => {
                if (page !== 'play') return
                event.preventDefault()
                document.getElementById('sus')?.scrollIntoView()
              }}
            >
              Înapoi sus <ArrowUp size={15} />
            </a>
          </div>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
            {pageKeys.map((key) => (
              <PageLink key={key} page={key} className={subtle} />
            ))}
          </div>
          <p className="mt-8 text-sm text-muted-foreground">TRANSPARENTA.EU · {STUDY.status === 'published' ? 'Ediție web' : 'Ediție de lucru'} · {editionDate}</p>
        </div>
      </footer>
    </div>
  )
}
export function Heading({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const { url } = useStudyLinks()
  return (
    <header className={layout.page + ' pt-10 pb-8 @4xl/article:pt-16'}>
      <a href={url('studiu')} className={subtle}>
        ← România dincolo de granițele administrative
      </a>
      <h1 className={type.chapterTitle + ' mt-6'}>{title}</h1>
      <div className={type.dek + ' mt-5 max-w-3xl'}>{children}</div>
    </header>
  )
}
