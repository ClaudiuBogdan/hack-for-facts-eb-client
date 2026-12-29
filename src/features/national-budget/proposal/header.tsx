import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type BudgetLine, type Kind, total, breakdown, allocationChange } from './api/proposal'
import { lineLink, PATH, useBase } from './navigation'
import { amount, billion, percent, sign, comparisonLabel } from './numbers'
import { label } from './names'
import { BudgetSearch } from './search'
import { frame } from './shared'
import { endName } from './weave/labels'
import type { Focus } from './weave/use-weave'

function Lead({ line }: { readonly line?: BudgetLine }) {
  if (!line)
    return (
      <>
        <Trans>
          Guvernul propune cheltuieli de <strong>{billion(total.draft27)} miliarde de lei</strong> din bugetul de stat.
        </Trans>{' '}
        <span className="paper-desktop">
          <Trans>
            Alege un fir, de exemplu <Link {...lineLink('d60')}>Apărare</Link>, ca să vezi unde ajunge.
          </Trans>
        </span>
        <span className="paper-phone">{t`Atinge un fir.`}</span>
      </>
    )
  const main = breakdown(line)[0]
  if (line.id === 'd60')
    return (
      <Trans>
        Din cele <strong>{billion(main.right.valuesRon.draft27)} miliarde</strong> ale Ministerului Apărării,{' '}
        {billion(line.valuesRon.draft27)} sunt pentru apărare. <Link {...lineLink('i18')}>Vezi ce mai finanțează ministerul.</Link>
      </Trans>
    )
  const value = line.valuesRon.draft27
  return (
    <>
      <strong>{value >= 1e9 ? t`${billion(value)} miliarde de lei` : amount(value)}</strong>
      {' · '}
      {percent((value / total.draft27) * 100, false)} {t`din cheltuielile propuse în bugetul de stat`}.{' '}
      <a href="#alocari">{line.kind === 'domain' ? t`Cine administrează banii?` : t`Cum se împart banii?`}</a>
    </>
  )
}

export function Trace({ focus }: { readonly focus: Focus }) {
  const base = useBase()
  if ('pair' in focus) {
    const { delta } = allocationChange(focus.pair.valuesRon, base)
    return (
      <>
        {label(focus.pair.left)} · {label(focus.pair.right)} · <strong>{amount(focus.size)}</strong>
        {delta !== null && <> · {sign(delta)}{amount(Math.abs(delta))} {t({ message: 'față de', context: 'budget comparison' })} {comparisonLabel(base)}</>}
      </>
    )
  }
  return (
    <>
      {endName(focus, 1200)} · <strong>{amount(focus.amount)}</strong> · {percent((focus.amount / total.draft27) * 100, false)}{' '}
      {t`din bugetul de stat`}
    </>
  )
}

function Guide({ axis, line }: { readonly axis: Kind; readonly line?: BudgetLine }) {
  const who = t`Cine îi administrează`
  const what = t`Pentru ce sunt banii`
  const institution = axis === 'institution'
  if (line)
    return (
      <div className="paper-guide paper-detail-guide">
        <span>
          {institution ? t`Instituție` : t({ message: 'Domeniu', context: 'spending purpose' })} · {t`Bugetul de stat`}
        </span>
        <span>{institution ? what : who}</span>
      </div>
    )
  return (
    <nav className="paper-guide" aria-label={t`Cum citești firele`}>
      <span aria-current="true">{institution ? who : what}</span>
      <Link
        to={PATH}
        preload={false}
        resetScroll={false}
        search={(prev) => ({ ...prev, lista: undefined, vedere: institution ? 'ce' : 'cine' })}
      >
        <span aria-hidden="true">⇄</span>
        {institution ? what : who}
      </Link>
    </nav>
  )
}

export function Header({ line, axis, focus }: { readonly line?: BudgetLine; readonly axis: Kind; readonly focus?: Focus }) {
  return (
    <header className="paper-header">
      <div className="paper-mast">
        <Link
          to="/national-budget"
          preload={false}
          search={(prev) => (typeof prev.lang === 'string' ? { lang: prev.lang } : {})}
          className="paper-brand"
          aria-label={t`TRANSPARENTA.EU · Buget național`}
        >
          TRANSPARENTA.EU
        </Link>
        <a href="#surse" className="paper-edition">{t`Proiect de lege actualizat · 23 decembrie 2026`}</a>
        <BudgetSearch key={line?.id ?? 'home'} />
      </div>
      {line && (
        <Link {...lineLink()} className="paper-back">
          <ArrowLeft aria-hidden="true" size={16} />
          {t`Toate firele`}
        </Link>
      )}
      <div className="paper-heading">
        <h1>{line ? label(line) : t`Bugetul României pe 2027`}</h1>
      </div>
      <div className="paper-lead">
        <p>
          <Lead line={line} />
        </p>
        {focus && (
          <p className="paper-trace" key={'pair' in focus ? focus.pair.left.id + focus.pair.right.id : focus.id}>
            <Trace focus={focus} />
          </p>
        )}
      </div>
      <a href="#surse" className="paper-date paper-phone">{t`Proiect actualizat pe 23 decembrie 2026`}</a>
      <Guide axis={axis} line={line} />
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
        ['schimbari', t`Ce se schimbă`, t`Schimbări`],
        ['total', t`Toate bugetele`],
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
