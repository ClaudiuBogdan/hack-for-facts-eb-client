import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useSearch } from '@tanstack/react-router'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import { SECTIONS, sectionById, type SectionId } from './navigation.state'

/**
 * What the six tab designs share (owner, 9 December 2026): the head is on the main page only; a list page is the
 * section bar at the top, then the list's own title as the page's `h1`, then the list's parts.
 *
 * Each tab is its own prototype, `/development/parliament/tab-<id>`; the bar links them, and "Prezentare" opens the
 * main-page prototype, so the whole set can be walked through like the real pages.
 */

/** The prototype of each bar entry. */
export const TAB_PROTOTYPE: Readonly<Record<SectionId | 'principal', string>> = {
  principal: 'parliament/main-page',
  voturi: 'parliament/tab-voturi',
  stenograme: 'parliament/tab-stenograme',
  proiecte: 'parliament/tab-proiecte',
  grupuri: 'parliament/tab-grupuri',
  comisii: 'parliament/tab-comisii',
  agenda: 'parliament/tab-agenda',
}

/**
 * The section bar on a list page: the first row of the page, pinned while scrolling. The classes are those of the
 * hubs' pinned bar (`HomeSectionNav`); its entries are links to pages, the current one marked `aria-current="page"`
 * and underlined. On a phone the row scrolls sideways and brings the current entry to the middle.
 */
export function TabBar({ current }: { readonly current: SectionId }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const element = list.current
    const link = element?.querySelector<HTMLElement>('[aria-current="page"]')
    // The list alone moves: `scrollIntoView` would scroll the window too.
    if (element && link) element.scrollTo({ left: link.offsetLeft - (element.clientWidth - link.offsetWidth) / 2 })
  }, [current])

  const entries = [{ key: 'principal' as const, label: 'Prezentare', icon: undefined }, ...SECTIONS.map((section) => ({ key: section.id, label: section.label, icon: section.icon }))]
  return (
    <nav aria-label="Secțiunile Parlamentului" className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur" data-tab-bar>
      <RuledFrame className="flex items-center gap-6 py-0">
        <span className="hidden min-w-0 truncate text-sm font-semibold tracking-tight text-foreground md:block md:max-w-72">Parlament</span>
        <ol ref={list} className="relative -mx-2.5 flex min-w-0 scroll-smooth overflow-x-auto motion-reduce:scroll-auto md:ml-auto md:mr-0">
          {entries.map((entry) => {
            const isCurrent = entry.key === current
            return (
              <li key={entry.key} className="shrink-0">
                <Link
                  to="/development/$"
                  params={{ _splat: TAB_PROTOTYPE[entry.key] }}
                  // The main-page prototype's chosen variant: the bar under the head.
                  search={entry.key === 'principal' ? { v: 'sub' } : {}}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex h-12 items-center gap-2 px-2.5 text-sm transition-colors hover:text-foreground focus-visible:-outline-offset-2',
                    'after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 motion-safe:after:transition-opacity',
                    isCurrent ? 'text-foreground after:opacity-100' : 'text-muted-foreground',
                  )}
                >
                  {entry.icon ? <entry.icon aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
                  {entry.label}
                </Link>
              </li>
            )
          })}
        </ol>
      </RuledFrame>
    </nav>
  )
}

/** The page title of a list: the hubs' headline spacing at a list's size. */
export const TAB_TITLE_CLASS = 'text-[clamp(1.9rem,6vw+0.5rem,2.5rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-5xl'
export const TAB_LEDE_CLASS = 'mt-4 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg'

/**
 * A list page's frame: the bar, then the list's title and sentence (today's, word for word, unless `title` or
 * `lede` say otherwise), then `children`. `aside` sits beside the title from `lg` (a count, a source line).
 */
export function TabPage({
  section,
  title,
  lede,
  aside,
  children,
}: {
  readonly section: SectionId
  readonly title?: ReactNode
  readonly lede?: ReactNode
  readonly aside?: ReactNode
  readonly children: ReactNode
}) {
  const info = sectionById(section)
  return (
    <div className="relative min-h-[80vh] w-full overflow-x-clip bg-background [font-feature-settings:'ss03']" data-tab-page={section}>
      <TabBar current={section} />
      <RuledFrame className="py-8 sm:py-12">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div className="min-w-0">
            <h1 className={TAB_TITLE_CLASS}>{title ?? info.title}</h1>
            <p className={TAB_LEDE_CLASS}>{lede ?? info.description}</p>
          </div>
          {aside ? <div className="min-w-0 shrink-0">{aside}</div> : null}
        </div>
        <div className="mt-8">{children}</div>
      </RuledFrame>
    </div>
  )
}

/**
 * A prototype's own keys, read from the address so a view can be shared. The router JSON-parses search values:
 * `?q=65` arrives as a number, so every value is read as text here.
 */
export function useTabSearch(): Readonly<Record<string, string | undefined>> {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const out: Record<string, string | undefined> = {}
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined || value === null || value === '') continue
    out[key] = typeof value === 'string' ? value : JSON.stringify(value)
  }
  return out
}

/** A link that changes the prototype's own keys and keeps the rest (the variant included). */
export function TabLink({
  patch,
  className,
  children,
  keepScroll = true,
  ariaCurrent,
}: {
  readonly patch: Readonly<Record<string, string | undefined>>
  readonly className?: string
  readonly children: ReactNode
  readonly keepScroll?: boolean
  readonly ariaCurrent?: 'page' | 'true'
}) {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return (
    <Link to="." search={{ ...search, ...patch } as never} hash="" resetScroll={!keepScroll} className={className} aria-current={ariaCurrent}>
      {children}
    </Link>
  )
}
