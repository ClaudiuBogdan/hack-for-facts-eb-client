import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { t } from '@lingui/core/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { useActiveSection } from '@/lib/hooks/use-active-section'
import { cn } from '@/lib/utils'
import type { HomeSection } from '../../lib/home-links'

// The row scrolls sideways on a phone, so an outward focus outline would be clipped: it is drawn inside.
const ITEM_CLASS = 'relative inline-flex h-12 items-center gap-2 px-2.5 text-sm focus-visible:-outline-offset-2'

/**
 * The bar's frame: the name on the left from `md`, the list on the right; only the list scrolls sideways on a
 * phone, smoothly unless reduced motion is asked for (CSS alone, no script reads the preference).
 */
function BarFrame({ title, listRef, children }: { readonly title: ReactNode; readonly listRef?: Ref<HTMLOListElement>; readonly children: ReactNode }) {
  return (
    <RuledFrame className="flex items-center gap-6 py-0">
      <span className="hidden min-w-0 truncate text-sm font-semibold tracking-tight text-foreground md:block md:max-w-72">{title}</span>
      <ol ref={listRef} className="relative -mx-2.5 flex min-w-0 scroll-smooth overflow-x-auto motion-reduce:scroll-auto md:ml-auto md:mr-0">
        {children}
      </ol>
    </RuledFrame>
  )
}

/**
 * A band's mark in the bar: its icon (the hubs, the companies pages), else its running number (the detail pages that
 * have not moved to icons), unless the page numbers none of its bands (`numbered={false}`).
 */
function SectionMark({ section, position, numbered, faint = false }: { readonly section: HomeSection; readonly position: number; readonly numbered: boolean; readonly faint?: boolean }) {
  if (section.icon) return <section.icon aria-hidden="true" className={cn('size-4 shrink-0', faint ? 'text-primary/50' : 'text-primary')} />
  if (!numbered) return null
  return (
    <MonoLabel className="text-primary" aria-hidden="true">
      {String(position + 1).padStart(2, '0')}
    </MonoLabel>
  )
}

/**
 * A page's pinned bar, as the national budget page draws its own (owner, 25 November 2026): the page's name,
 * then its bands, the one being read underlined. On a phone, when the band being read changes, the list (alone:
 * never the page, never focus) brings its link to the middle, so the reader always sees where they are; it runs
 * only on that change, no scroll listener. Mount it with the bands, so the sections it watches are there when it
 * starts; while they load, draw `HomeSectionNavPending`.
 */
export function HomeSectionNav({ title, sections, numbered = true }: { readonly title: ReactNode; readonly sections: readonly HomeSection[]; readonly numbered?: boolean }) {
  const active = useActiveSection(sections.map((section) => section.id))
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const element = list.current
    const link = active && element ? element.querySelector<HTMLElement>(`a[href="#${active}"]`) : null
    // `scrollIntoView` or `focus()` would scroll the window too, and the page would jerk.
    if (element && link) element.scrollTo({ left: link.offsetLeft - (element.clientWidth - link.offsetWidth) / 2 })
  }, [active])
  return (
    <nav aria-label={t`Secțiunile paginii`} className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <BarFrame title={title} listRef={list}>
        {sections.map((section, position) => {
          const current = active === section.id
          return (
            <li key={section.id} className="shrink-0">
              <a
                href={`#${section.id}`}
                aria-current={current ? 'location' : undefined}
                className={cn(
                  ITEM_CLASS,
                  'transition-colors hover:text-foreground',
                  // the underline fades only where motion is welcome
                  'after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 motion-safe:after:transition-opacity',
                  current ? 'text-foreground after:opacity-100' : 'text-muted-foreground',
                )}
              >
                <SectionMark section={section} position={position} numbered={numbered} />
                {section.label}
              </a>
            </li>
          )
        })}
      </BarFrame>
    </nav>
  )
}

/**
 * The bar while the page loads: the same frame and words, inert (no anchor offers a band that has not arrived,
 * and its scrolling list takes neither focus nor a drag), the marks faint. `title` may be a pulse while the
 * page's name is not known.
 */
export function HomeSectionNavPending({ title, sections, numbered = true }: { readonly title: ReactNode; readonly sections: readonly HomeSection[]; readonly numbered?: boolean }) {
  return (
    <div className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur" aria-hidden="true" inert>
      <BarFrame title={title}>
        {sections.map((section, position) => (
          <li key={section.id} className="shrink-0">
            <span className={cn(ITEM_CLASS, 'text-muted-foreground')}>
              <SectionMark section={section} position={position} numbered={numbered} faint />
              {section.label}
            </span>
          </li>
        ))}
      </BarFrame>
    </div>
  )
}

/** One band of the page: the ruled column, its anchor under the pinned bar, the hubs' rhythm. */
export function HomeBand({ id, labelledBy, className, children }: { readonly id: string; readonly labelledBy: string; readonly className?: string; readonly children: ReactNode }) {
  return (
    <section id={id} className={cn('scroll-mt-14 border-b', className)} aria-labelledby={labelledBy}>
      <RuledFrame className="py-14 sm:py-20">{children}</RuledFrame>
    </section>
  )
}
