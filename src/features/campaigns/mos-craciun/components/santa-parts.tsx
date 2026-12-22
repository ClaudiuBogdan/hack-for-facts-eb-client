import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import ledge from '@/features/landing/components/christmas/art/christmas-ledge.avif?no-inline'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'

/** The heading of a band. The same words the film says over it. */
export function BandTitle({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return (
    <h2 data-reveal className={cn('text-[2.125rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-foreground text-balance sm:text-5xl', className)}>
      {children}
    </h2>
  )
}

/** From the joke to the thing itself: where the platform shows the same about somebody real. */
export function RealLink({ to, children, className }: { readonly to: '/companies' | '/procurement' | '/justice'; readonly children: ReactNode; readonly className?: string }) {
  const language = useLinkLanguage()
  return (
    <Link to={to} search={language} preload="intent" className={cn('group inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline', className)}>
      {children}
      <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  )
}

/** What somebody in a picture says. */
export function Bubble({ children, tail = 'left', className }: { readonly children: ReactNode; readonly tail?: 'left' | 'right'; readonly className?: string }) {
  return (
    <span className={cn('santa-bubble absolute z-10 whitespace-nowrap rounded-lg border bg-background px-3 py-1.5 text-sm font-semibold text-foreground shadow-sm', className)}>
      {children}
      <span aria-hidden="true" className={cn('absolute -bottom-[5px] size-2.5 rotate-45 border-b border-r bg-background', tail === 'left' ? 'left-4' : 'right-4')} />
    </span>
  )
}

/** Snow that has settled on a card's top edge. */
export function SnowOnTop() {
  return <img src={ledge} alt="" draggable={false} loading="lazy" decoding="async" className="pointer-events-none absolute -top-[23px] left-1 z-10 h-[26px] w-[calc(100%-0.5rem)] max-w-none select-none drop-shadow-[0_0_1px_rgba(70,95,150,0.55)]" />
}
