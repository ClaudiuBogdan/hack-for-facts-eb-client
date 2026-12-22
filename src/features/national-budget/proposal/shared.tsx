import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { Link, useHydrated } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import type { BudgetSource } from '@/schemas/budget-proposal'
import { BASES, change, type Base, type BudgetLine, type Kind } from './api/proposal'
import { axisName, percent, reference, tone } from './numbers'
import { baseParam, PATH, route, useBase } from './navigation'

export const frame = 'mx-auto w-full max-w-[1332px] px-4 sm:px-7 md:pr-16 lg:pl-10 lg:pr-[4.5rem]'
export const eyebrow = 'text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground/70'
export const sectionTitle = 'text-balance text-[1.6rem] font-[650] leading-[1.15] tracking-[-0.03em] sm:text-[2rem] lg:text-[2.25rem]'
export const linkStyle =
  'underline decoration-current/35 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2'

export function Outbound({
  url,
  children,
  className,
}: {
  readonly url: string
  readonly children: ReactNode
  readonly className?: string
}) {
  return (
    <a className={cn(linkStyle, className)} target="_blank" rel="noopener noreferrer" href={url}>
      {children}
      <ArrowUpRight aria-hidden="true" className="ml-0.5 inline size-[1em] align-[-0.12em]" />
    </a>
  )
}

export function Annex({ source }: { readonly source: BudgetSource }) {
  const { annex, page } = source
  return <Outbound url={source.url}>{t`Anexa ${annex}, p. ${page}`}</Outbound>
}

export function Delta({ line, base }: { readonly line: BudgetLine; readonly base: Base }) {
  const { delta, percent: pct } = change(line.valuesRon, base)
  return <span className={cn('whitespace-nowrap font-medium tabular-nums tracking-tight', tone(delta))}>{percent(pct)}</span>
}

export function ReferenceSelect({ hash }: { readonly hash: string }) {
  const navigate = route.useNavigate()
  const current = useBase()
  if (!useHydrated()) {
    return (
      <span className="flex flex-wrap gap-3 text-sm">
        {BASES.map((base) => (
          <Link
            key={base}
            to={PATH}
            preload={false}
            hash={hash}
            search={(old) => ({ ...old, baza: baseParam(base) })}
            className={base === current ? 'font-semibold' : linkStyle}
          >
            {reference(base)}
          </Link>
        ))}
      </span>
    )
  }
  return (
    <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium">
      <span className="opacity-80">{t`Compară cu`}</span>
      <span className="relative min-w-0">
        <select
          aria-label={t`Compară cu`}
          value={current}
          onChange={(event) => {
            const value = event.currentTarget.value
            const base = BASES.find((item) => item === value)
            if (base)
              void navigate({ search: (old) => ({ ...old, baza: baseParam(base) }), hash, hashScrollIntoView: false, resetScroll: false })
          }}
          className="h-10 w-full max-w-[13.9rem] cursor-pointer appearance-none rounded-lg border border-border bg-background pl-3 pr-7 text-sm font-semibold text-foreground hover:border-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          {BASES.map((base) => (
            <option key={base} value={base}>
              {base === 'old27' ? t`Prognoza veche pe 2027` : reference(base)}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-foreground" />
      </span>
    </label>
  )
}

export function AxisChooser({ kind, hash }: { readonly kind: Kind; readonly hash: string }) {
  return (
    <div className={cn('inline-flex items-center', hash === 'flux' ? 'gap-3 sm:gap-6' : 'gap-5')}>
      {(['domain', 'institution'] as const).map((item) => (
        <Link
          to={PATH}
          key={item}
          preload={false}
          hash={hash}
          search={(old) => ({ ...old, lista: item === 'institution' ? 'institutii' : undefined })}
          aria-current={item === kind ? 'true' : undefined}
          className={cn(
            'relative inline-flex min-h-11 items-center gap-2 border-b-2 text-sm font-semibold hover:text-primary',
            hash === 'flux' ? 'text-balance text-[13px] leading-4 min-[350px]:text-sm' : 'whitespace-nowrap',
            item === kind ? 'border-primary text-primary' : 'border-transparent text-foreground/75',
          )}
        >
          {hash === 'flux' ? (item === 'domain' ? t`Pentru ce sunt banii?` : t`Cine îi administrează?`) : axisName(item)}
        </Link>
      ))}
    </div>
  )
}

export function Section({ id, children, className }: { readonly id: string; readonly children: ReactNode; readonly className?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-14 border-t py-11 sm:py-16', className)}>
      <div className={frame}>{children}</div>
    </section>
  )
}
