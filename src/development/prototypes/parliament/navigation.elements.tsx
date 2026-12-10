import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { cn } from '@/lib/utils'
import { ProtoLink, SECTIONS, type NavLook, type NavSection } from './navigation.state'

/**
 * The three navigating elements, each in both looks.
 *
 *   A  WayBackLine      Acasă / Parlament / Voturi                 (the hubs' way-home line, one level longer)
 *   B  SectionBar       Prezentare | Voturi | Stenograme | …       (today's bar, without the head above it)
 *   C  WayBackLine + menu   Acasă / Parlament / Voturi ▾           (A, and the section's name opens the sections)
 *
 * Hub look: the classes of `HubWayHome` (statistics/hub-chrome) and of the pinned bar (`HomeSectionNav`).
 * Parliament look: the classes of today's breadcrumbs and of `ParliamentTabNav`.
 */

type LineLook = {
  readonly nav: string
  readonly link: string
  readonly here: string
  readonly separator: ReactNode
}

const LINE: Readonly<Record<NavLook, LineLook>> = {
  hub: {
    nav: 'text-sm text-muted-foreground',
    // 44 px tall on a phone without moving the line: the padding is taken back by the margin.
    link: '-my-3 inline-block py-3 transition-colors hover:text-foreground',
    here: 'text-foreground',
    separator: (
      <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
        /
      </span>
    ),
  },
  skin: {
    nav: 'text-sm text-parliament-frame-muted',
    link: '-my-3 inline-block py-3 underline-offset-4 transition-colors hover:text-parliament-fg hover:underline',
    here: 'font-semibold text-parliament-fg',
    separator: (
      <span aria-hidden="true" className="mx-1.5 opacity-70">
        ›
      </span>
    ),
  },
}

/** The sections as a list of links: the content of model C's menu. */
function SectionMenuList({ look, current, onNavigate }: { readonly look: NavLook; readonly current: NavSection; readonly onNavigate: () => void }) {
  return (
    <nav aria-label="Secțiunile Parlamentului">
      {/* On a phone the sheet's close button sits in the top right corner: the name keeps the list below it. */}
      <p className="px-3 pb-2 pt-1 text-sm font-semibold text-foreground sm:hidden">Secțiunile Parlamentului</p>
      <ul className="flex flex-col">
        {SECTIONS.map((section) => {
          const isCurrent = section.id === current.id
          return (
            <li key={section.id}>
              <ProtoLink
                to={{ screen: 'sectiune', section: section.id }}
                ariaCurrent={isCurrent ? 'page' : undefined}
                onNavigate={onNavigate}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm transition-colors',
                  look === 'hub' ? 'hover:bg-muted' : 'hover:bg-parliament-surface',
                  isCurrent ? 'font-semibold text-foreground' : 'text-foreground',
                )}
              >
                <section.icon aria-hidden="true" className={cn('size-4 shrink-0', look === 'hub' ? 'text-primary' : 'text-parliament-resource')} />
                <span className="min-w-0 flex-1">{section.label}</span>
                {isCurrent ? <span className="text-xs font-normal text-muted-foreground">aici</span> : null}
              </ProtoLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/** Model C's control: a popover from `sm`, a bottom sheet on a phone. `label` set = the whole name is the button. */
function SectionMenu({ look, current, label }: { readonly look: NavLook; readonly current: NavSection; readonly label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <ResponsivePopover
      open={open}
      onOpenChange={setOpen}
      align="start"
      title="Secțiunile Parlamentului"
      description="Alege o secțiune a Parlamentului."
      className="min-h-0 p-2 pb-6 sm:pb-2"
      popoverClassName="w-64"
      trigger={
        <button
          type="button"
          aria-label={label ? undefined : 'Alte secțiuni ale Parlamentului'}
          className={cn(
            // 44 px target on a phone, taken back by the margin so the line keeps its height.
            '-my-3 inline-flex min-h-11 items-center gap-1 py-3 align-middle transition-colors',
            label ? LINE[look].here : 'px-1.5',
            look === 'hub' ? 'hover:text-primary' : 'hover:text-parliament-link',
          )}
        >
          {label}
          <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </button>
      }
      content={<SectionMenuList look={look} current={current} onNavigate={() => setOpen(false)} />}
    />
  )
}

/**
 * Models A and C: the way-back line. `section` absent = the main page ("Acasă / Parlament"); `record` set = a
 * record page, one level deeper. With `menu`, the section's name opens the list of sections (model C).
 */
export function WayBackLine({
  look,
  section,
  record,
  menu = false,
  className,
}: {
  readonly look: NavLook
  readonly section?: NavSection
  readonly record?: ReactNode
  readonly menu?: boolean
  readonly className?: string
}) {
  const line = LINE[look]
  return (
    <nav aria-label="Ești aici" className={cn(line.nav, className)}>
      <Link to="/" className={line.link}>
        Acasă
      </Link>
      {line.separator}
      {section ? (
        <ProtoLink to={{ screen: 'principal' }} className={line.link}>
          Parlament
        </ProtoLink>
      ) : (
        <span className={line.here}>Parlament</span>
      )}
      {section ? (
        <>
          {line.separator}
          {record ? (
            <>
              <ProtoLink to={{ screen: 'sectiune', section: section.id }} className={line.link}>
                {section.label}
              </ProtoLink>
              {menu ? <SectionMenu look={look} current={section} /> : null}
              {line.separator}
              <span className={line.here}>{record}</span>
            </>
          ) : menu ? (
            <SectionMenu look={look} current={section} label={section.label} />
          ) : (
            <span className={line.here}>{section.label}</span>
          )}
        </>
      ) : null}
    </nav>
  )
}

/**
 * Model B: one bar on every Parliament page. `current` absent = the main page ("Prezentare"). On a phone the row
 * scrolls sideways and brings the current entry into view, as today's bar does.
 */
export function SectionBar({
  look,
  current,
  sticky = true,
  keepScroll = false,
  onNavigate,
}: {
  readonly look: NavLook
  readonly current?: NavSection
  readonly sticky?: boolean
  /** A tab change leaves the page where it is scrolled; `onNavigate` lets the page settle the position after. */
  readonly keepScroll?: boolean
  readonly onNavigate?: () => void
}) {
  const list = useRef<HTMLOListElement>(null)
  const currentId = current?.id ?? 'principal'
  useEffect(() => {
    const element = list.current
    const link = element?.querySelector<HTMLElement>('[aria-current="page"]')
    // The list alone moves: `scrollIntoView` would scroll the window too.
    if (element && link) element.scrollTo({ left: link.offsetLeft - (element.clientWidth - link.offsetWidth) / 2 })
  }, [currentId])

  const entries: readonly { readonly key: string; readonly label: string; readonly section?: NavSection }[] = [
    { key: 'principal', label: 'Prezentare' },
    ...SECTIONS.map((section) => ({ key: section.id, label: section.label, section })),
  ]

  if (look === 'hub') {
    return (
      <nav aria-label="Secțiunile Parlamentului" className={cn('z-20 border-b bg-background/90 backdrop-blur', sticky && 'sticky top-0')}>
        <RuledFrame className="flex items-center gap-6 py-0">
          <span className="hidden min-w-0 truncate text-sm font-semibold tracking-tight text-foreground md:block md:max-w-72">Parlament</span>
          <ol ref={list} className="relative -mx-2.5 flex min-w-0 scroll-smooth overflow-x-auto motion-reduce:scroll-auto md:ml-auto md:mr-0">
            {entries.map((entry) => {
              const isCurrent = entry.key === currentId
              return (
                <li key={entry.key} className="shrink-0">
                  <ProtoLink
                    to={entry.section ? { screen: 'sectiune', section: entry.section.id } : { screen: 'principal' }}
                    ariaCurrent={isCurrent ? 'page' : undefined}
                    keepScroll={keepScroll}
                    onNavigate={onNavigate}
                    className={cn(
                      'relative inline-flex h-12 items-center gap-2 px-2.5 text-sm transition-colors hover:text-foreground focus-visible:-outline-offset-2',
                      'after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 motion-safe:after:transition-opacity',
                      isCurrent ? 'text-foreground after:opacity-100' : 'text-muted-foreground',
                    )}
                  >
                    {entry.section ? <entry.section.icon aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
                    {entry.label}
                  </ProtoLink>
                </li>
              )
            })}
          </ol>
        </RuledFrame>
      </nav>
    )
  }

  return (
    <nav aria-label="Secțiunile Parlamentului" className={cn('z-20 border-y-2 border-parliament-border-strong bg-parliament-page', sticky && 'sticky top-0')}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ol ref={list} className="hide-scrollbar relative flex min-w-0 items-end gap-1 overflow-x-auto">
          {entries.map((entry) => {
            const isCurrent = entry.key === currentId
            return (
              <li key={entry.key} className="shrink-0">
                <ProtoLink
                  to={entry.section ? { screen: 'sectiune', section: entry.section.id } : { screen: 'principal' }}
                  ariaCurrent={isCurrent ? 'page' : undefined}
                  className={cn(
                    'relative block whitespace-nowrap px-4 py-3 text-base transition-colors sm:px-5',
                    'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-parliament-focus',
                    isCurrent ? 'font-bold text-parliament-fg' : 'font-normal text-parliament-frame-muted hover:text-parliament-fg',
                  )}
                >
                  {entry.label}
                  <span className={cn('absolute bottom-0 left-0 right-0 h-[3px] bg-parliament-fg transition-opacity', isCurrent ? 'opacity-100' : 'opacity-0')} aria-hidden />
                </ProtoLink>
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
