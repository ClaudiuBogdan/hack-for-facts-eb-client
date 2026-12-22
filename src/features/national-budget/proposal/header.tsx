import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowDownRight, ArrowLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type BudgetLine, total, change } from './api/proposal'
import { lineLink, useBase } from './navigation'
import { amount, billion, percent, comparisonLabel, sign, tone } from './numbers'
import { label } from './names'
import { BudgetSearch } from './search'
import { frame, linkStyle } from './shared'

export function Header({ line }: { readonly line?: BudgetLine }) {
  const base = useBase()
  const values = line?.valuesRon ?? total
  const { delta, percent: rate } = change(values, base)

  return (
    <header className={cn(frame, 'pb-4 pt-4 sm:pb-6 sm:pt-6')}>
      <div className="flex items-center gap-2 text-[13px] font-medium">
        {line ? (
          <Link {...lineLink()} className="inline-flex items-center gap-1.5 text-primary hover:underline">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t`Bugetul de stat`}
          </Link>
        ) : (
          <Link
            to="/national-budget"
            preload={false}
            search={(previous) => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})}
            className="text-foreground/70 hover:text-primary"
          >
            {t`Buget național`}
          </Link>
        )}
        <ChevronRight className="size-3.5 text-foreground/45" aria-hidden="true" />
        <a href="#surse" className="flex items-center gap-1.5 hover:underline">
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-amber-500" />
          <span className="sm:hidden">{t`Proiect · 21 dec. 2026`}</span>
          <span className="hidden sm:inline">{t`Proiect depus la Parlament pe 21 decembrie 2026`}</span>
        </a>
      </div>
      <div className="mt-4 grid items-center gap-4 sm:mt-5 lg:grid-cols-[minmax(0,1.85fr)_minmax(18rem,1fr)] lg:gap-8">
        <div>
          {line && (
            <div className="mb-1.5 text-sm font-medium text-foreground/70">
              {line.kind === 'domain' ? t`Domeniu de cheltuieli` : t`Instituție`} · {t`Proiect 2027`}
            </div>
          )}
          <h1 className="text-balance text-[clamp(1.62rem,7.5vw,2.7rem)] font-[650] leading-[1.12] tracking-[-0.025em] lg:text-[clamp(2.4rem,3.35vw,2.8rem)]">
            {line ? label(line) : t`Bugetul de stat pe 2027`}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-4">
            <p className="flex flex-wrap items-baseline gap-x-2 text-xl font-[550] leading-[1.1] tracking-[-0.02em] sm:text-[1.45rem]">
              {values.draft27 >= 1e9 ? (
                <Trans>
                  <span className="text-[clamp(2.15rem,9vw,2.65rem)] font-[660] sm:text-[clamp(2.75rem,4vw,3.5rem)]">
                    {billion(values.draft27)}
                  </span>{' '}
                  <span>miliarde de lei</span>
                </Trans>
              ) : (
                <span className="text-[2rem] font-semibold sm:text-[2.4rem]">{amount(values.draft27)}</span>
              )}
            </p>
            <a className="group flex items-center gap-2 text-pretty sm:mt-1" href={line ? '#comparatii' : '#schimbari'}>
              <span
                className={cn('shrink-0 rounded-md bg-current/5 px-2 py-1 text-[15px] font-semibold leading-5 tabular-nums', tone(delta))}
              >
                {percent(rate)}
              </span>
              <span className="text-[13px] font-medium text-foreground/70 underline-offset-4 group-hover:underline">
                {t({ message: 'față de', context: 'budget comparison' })} {comparisonLabel(base)}
              </span>
            </a>
          </div>
          {line ? (
            <p className="mt-2 text-[15px] text-foreground/80">
              {sign(delta)}
              {amount(Math.abs(delta))} · {percent((values.draft27 / total.draft27) * 100, false)}{' '}
              {t`din cheltuielile propuse în bugetul de stat`}
            </p>
          ) : (
            <p className="mt-3 text-pretty text-[15px] leading-6 text-foreground/75">
              <Trans>Cheltuieli propuse de Guvern.</Trans>{' '}
              <a className={cn(linkStyle, 'inline-flex items-center gap-1 font-medium text-primary')} href="#total">
                {t`Ce includ toate bugetele publice?`}
                <ArrowDownRight className="size-4 shrink-0" aria-hidden="true" />
              </a>
            </p>
          )}
        </div>
        <div className="flex flex-col items-start lg:items-end lg:self-center">
          <BudgetSearch key={line?.id ?? 'home'} />
          <div className="mt-2 hidden w-full max-w-[24rem] flex-wrap gap-x-4 gap-y-1 text-[13px] sm:flex xl:gap-x-5">
            {[
              ['d65', t`Învățământ`],
              ['d66', t`Sănătate`],
              ['d60', t`Apărare`],
              ['d84', t`Transporturi`],
            ].map(([id, name]) => (
              <Link
                key={id}
                {...lineLink(id)}
                className="py-1 font-medium text-foreground/75 underline decoration-foreground/25 underline-offset-4 hover:text-primary hover:decoration-primary"
              >
                {name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </header>
  )
}

export function ChapterNav({ detail }: { readonly detail: boolean }) {
  const sections = detail
    ? [
        ['alocari', t`Cum se împart banii`],
        ['comparatii', t`Comparații`],
        ['surse', t`Surse`],
      ]
    : [
        ['flux', t`Cum se împart banii`, t`Buget`],
        ['total', t`Toate bugetele`],
        ['schimbari', t`Ce se schimbă`, t`Schimbări`],
        ['tabel', t`Tabel`],
        ['surse', t`Surse`],
      ]
  const [active, setActive] = useState(sections[0][0])
  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-budget] section[id]'))
    const update = () => {
      const current = targets.filter((node) => node.getBoundingClientRect().top <= 90).pop()
      const atEnd = document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 3
      setActive(atEnd ? 'surse' : ((current ?? targets[0])?.id ?? ''))
    }
    update()
    let frameId = 0
    const schedule = () => {
      if (!frameId)
        frameId = window.requestAnimationFrame(() => {
          frameId = 0
          update()
        })
    }
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      window.removeEventListener('scroll', schedule)
      window.cancelAnimationFrame(frameId)
    }
  }, [detail])
  return (
    <nav className="sticky top-0 z-20 border-y bg-background/95 backdrop-blur-md print:hidden" aria-label={t`În această pagină`}>
      <div
        className={cn(
          frame,
          'flex items-center justify-between gap-1 overflow-x-auto [scrollbar-width:none] sm:justify-start sm:gap-6 lg:gap-8',
        )}
      >
        {sections.map(([key, name, short]) => (
          <a
            key={key}
            href={`#${key}`}
            aria-current={active === key ? 'location' : undefined}
            className="flex h-11 shrink-0 items-center gap-2 border-b-2 sm:h-12 border-transparent pt-0.5 text-[12px] min-[370px]:text-[13px] font-medium text-foreground/70 hover:text-primary aria-[current=location]:border-primary aria-[current=location]:font-semibold aria-[current=location]:text-primary sm:text-sm"
          >
            {short ? (
              <>
                <span className="md:hidden">{short}</span>
                <span className="hidden md:inline">{name}</span>
              </>
            ) : (
              name
            )}
          </a>
        ))}
      </div>
    </nav>
  )
}
