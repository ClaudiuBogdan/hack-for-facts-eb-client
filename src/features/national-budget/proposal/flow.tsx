import { useMemo, useRef, type PointerEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronRight, ArrowRight } from 'lucide-react'
import { type BudgetLine, type Base, type Kind, total, change, domains, institutions } from './api/proposal'
import { Header } from './header'
import { type Band, BILLION, MILLION, covers, hitBand } from './flow-layout'
import { label } from './names'
import { lineLink, PATH, listLink, route, useBase } from './navigation'
import { amount, billion, comparisonLabel, number, percent, sign, tone } from './numbers'
import { Delta } from './shared'
import { Edge } from './weave/edge'
import { ends, unitName } from './weave/labels'
import { CROSSING, useWeave } from './weave/use-weave'

function place(e: PointerEvent<HTMLDivElement>) {
  const box = e.currentTarget.getBoundingClientRect()
  return [e.clientX - box.left, e.clientY - box.top] as const
}

function OverviewLink({ value, active }: { readonly value: 'ce' | 'cine'; readonly active: boolean }) {
  return (
    <Link
      to={PATH}
      preload={false}
      aria-current={active ? 'true' : undefined}
      resetScroll={false}
      search={(prev) => ({ ...prev, lista: undefined, vedere: value })}
    >
      {value === 'ce' ? t`Pentru ce` : t`Cine`}
    </Link>
  )
}

function Under({ line }: { readonly line?: BudgetLine }) {
  const base = useBase()
  const { delta, percent: rate } = change(line?.valuesRon ?? total, base)
  return (
    <div className="paper-under">
      <a href={line ? '#comparatii' : '#schimbari'}>
        {t`Față de`} {comparisonLabel(base)}{' '}
        <strong className={tone(delta)}>
          {sign(delta)}
          {amount(Math.abs(delta))} ({percent(rate)})
        </strong>
      </a>
      {line ? (
        <a href="#alocari">{t`Sume exacte`} ↓</a>
      ) : (
        <div className="paper-desktop">
          <Link {...listLink(true)}>
            <Trans>Toate cele {institutions.length} de instituții</Trans>
          </Link>
          <Link {...listLink(false)}>
            <Trans>Toate cele {domains.length} de domenii</Trans>
          </Link>
        </div>
      )}
    </div>
  )
}

export function Flow({ line }: { readonly line?: BudgetLine }) {
  const vedere = route.useSearch({select: search => search.vedere})
  const axis = line?.kind ?? (vedere === 'ce' ? 'domain' : 'institution')
  const byInstitution = axis === 'institution'
  const jump = line ? '#alocari' : '#tabel'
  return (
    <section id="flux" className="budget-paper" data-detail={line ? '' : undefined} aria-label={t`Cum se împart banii`}>
      <a href={jump} className="paper-skip">{t`Sari la lista cu sumele exacte`}</a>
      <ThreadDiagram axis={axis} line={line} />
      {!line && (
        <nav className="paper-phone-links" aria-label={t`Explorează bugetul`}>
          <OverviewLink value="ce" active={!byInstitution} />
          <OverviewLink value="cine" active={byInstitution} />
          <a href="#schimbari">{t`Compară`}</a>
          <a href="#tabel">{t`Lista`}</a>
        </nav>
      )}
      <Under line={line} />
      {!line && <Ranking byInstitution={byInstitution} />}
    </section>
  )
}

// Keep high-frequency hover updates out of the rankings and navigation links.
function ThreadDiagram({ axis, line }: { readonly axis: Kind; readonly line?: BudgetLine }) {
  const byInstitution = axis === 'institution'
  const jump = line ? '#alocari' : '#tabel'
  const { chart, stage, art, first, second, transition, focus, trace, aim, unit } = useWeave(axis, line)
  const entries = useMemo(() => (chart ? [...ends(chart, true), ...ends(chart, false)] : []), [chart])
  const held = focus && !('parts' in focus) ? focus : undefined
  const press = useRef<{ x: number; y: number; band?: Band } | undefined>(undefined)
  const navigate = route.useNavigate()
  const value = line?.valuesRon.draft27 ?? total.draft27
  const scale = value >= BILLION ? BILLION : MILLION
  const mark = number(value / scale, line ? 2 : 0)
  const unitText = scale === BILLION ? t`miliarde de lei` : t`milioane de lei`
  const fallback = t`${mark} ${unitText}`

  return (
    <>
      <Header line={line} axis={axis} focus={focus} />
      <div
        className="thread-stage"
        ref={stage}
        role="group"
        aria-label={t`Urmărește un fir între instituții și domenii`}
        data-tracing={focus ? '' : undefined}
        data-ready={chart ? '' : undefined}
        data-single={line && chart?.right.group.length === 1 ? '' : undefined}
        onPointerMove={(e) => {
          if (e.target !== e.currentTarget || !chart || chart.phone || e.pointerType === 'touch') return
          const [x, y] = place(e)
          const hit = hitBand(chart, x, y, held)
          // Where strands cross, leave time to follow the current one underneath.
          aim(hit, hit && held && covers(chart, held, x, y) ? CROSSING : undefined)
        }}
        onPointerLeave={() => trace()}
        onPointerDown={(e) => {
          press.current = undefined
          if (e.button !== 0 || e.target !== e.currentTarget) return
          // A mouse press opens the strand that it highlights, even if the hand moves slightly.
          const band = chart && !chart.phone && e.pointerType !== 'touch' ? hitBand(chart, ...place(e)) : undefined
          if (band) trace(band)
          press.current = { x: e.clientX, y: e.clientY, band }
        }}
        onPointerCancel={() => {
          press.current = undefined
        }}
        onPointerUp={(e) => {
          const from = press.current
          press.current = undefined
          if (!from || !chart || e.target !== e.currentTarget || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) return
          const band = from.band ?? hitBand(chart, ...place(e))
          if (!band) return
          const target = line
            ? line.kind === 'domain'
              ? band.pair.right
              : band.pair.left
            : byInstitution
              ? band.pair.right
              : band.pair.left
          void navigate(lineLink(target.id))
        }}
      >
        <canvas aria-hidden="true" ref={art} className="thread-art" />
        <canvas aria-hidden="true" ref={first} className="thread-contrast" />
        <canvas aria-hidden="true" ref={second} className="thread-contrast" />
        <canvas aria-hidden="true" ref={transition} className="thread-change" />
        {chart && unit ? (
          <>
            <div className="thread-unit" aria-hidden="true" style={{ left: chart.phone && !line ? undefined : unit.x, top: unit.y }}>
              {unitText}
              <small>
                <i />
                <Trans>1 fir = {unitName(chart.unit)}</Trans>
              </small>
            </div>
            <div className="thread-ends">
              {entries.map((entry) => {
                const linked =
                  focus &&
                  ('parts' in focus ? entry.row.parts.some((band) => focus.parts.includes(band)) : entry.row.parts.includes(focus))
                return (
                  <Edge
                    key={entry.row.id}
                    entry={entry}
                    chart={chart}
                    focus={linked ? focus : undefined}
                    onTrace={trace}
                    onAim={aim}
                  />
                )
              })}
            </div>
            {line && (
              <div className="thread-share" aria-hidden="true">
                <span>
                  <b>{percent((value / total.draft27) * 100, false)}</b>
                  {t`din bugetul de stat`}
                </span>
                <i style={{ height: `${(value / total.draft27) * 100}%` }} />
              </div>
            )}
          </>
        ) : (
          <div className="thread-fallback">
            <span aria-label={fallback}>
              <b>{mark}</b>
              {unitText}
            </span>
            <a href={jump}>{t`Vezi sumele exacte`} ↓</a>
          </div>
        )}
      </div>
    </>
  )
}
function MobileRow({ line, base, max }: { readonly line: BudgetLine; readonly base: Base; readonly max: number }) {
  return (
    <Link {...lineLink(line.id)} className="block border-b py-3 leading-5 last:border-0 hover:bg-muted/40">
      <div className="flex items-center justify-between gap-2 font-semibold tracking-tight">
        <span className="text-pretty">{label(line)}</span>
        <span className="flex shrink-0 items-center gap-0.5 tabular-nums">
          {billion(line.valuesRon.draft27)}
          <ChevronRight className="size-4 text-foreground/55" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3 text-[13px]">
        <span className="h-1.5 flex-1 overflow-hidden rounded-sm bg-muted" aria-hidden="true">
          <span
            className="block h-full rounded-sm bg-slate-500 dark:bg-slate-400"
            style={{ width: `${(line.valuesRon.draft27 / max) * 100}%` }}
          />
        </span>
        <span className="min-w-[4.5rem] text-right">
          <Delta line={line} base={base} />
        </span>
      </div>
    </Link>
  )
}

function Ranking({ byInstitution }: { readonly byInstitution: boolean }) {
  const base = useBase()
  const lines = byInstitution ? institutions : domains
  return (
    <div className="paper-ranking">
      <h2 className="sr-only">{byInstitution ? t`Cine administrează banii?` : t`Pentru ce sunt banii?`}</h2>
      <p className="pt-3 text-[13px] leading-5 text-foreground/75">
        <Trans>Același buget în ambele liste. Primele 10 sume în mld. lei și schimbarea față de {comparisonLabel(base)}.</Trans>
      </p>
      {lines.slice(0, 10).map((line) => (
        <MobileRow key={line.id} line={line} base={base} max={lines[0].valuesRon.draft27} />
      ))}
      <Link {...listLink(byInstitution)} className="mt-2 inline-flex items-center gap-1.5 py-3 text-sm font-semibold text-primary">
        {byInstitution ? (
          <Trans>Toate cele {institutions.length} de instituții</Trans>
        ) : (
          <Trans>Toate cele {domains.length} de domenii</Trans>
        )}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  )
}
