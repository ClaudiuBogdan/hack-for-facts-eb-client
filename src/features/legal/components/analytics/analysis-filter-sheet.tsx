import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Chip, Group, Row, SHEET_CLOSE } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { useLegalAnalytics } from '../../hooks/use-legislation-analytics'
import { felulOptions, foldName, yearsOf } from '../../lib/analytics-choices'
import { fmt } from '../../lib/analytics-format'
import { familyLabel, groupLabel, typeLabel, versionsLabel, VERSIONS_BANDS } from '../../lib/analytics-labels'
import { DEFAULT_QUESTION, YEAR_MIN, filterCount, type Question } from '../../lib/analytics-question'
import type { Move } from '../../lib/analytics-view'
import { YearSelect } from './analysis-controls'

const OPTION = 'flex min-h-11 items-center justify-between gap-2 border px-2 text-left text-sm sm:min-h-10'
const pressed = (on: boolean) => (on ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted')

/** The whole filter set, what is counted first: from the right on a desktop, over the page on a phone. */
export function AnalysisFilterSheet({
  q,
  move,
  open,
  onOpenChange,
  onCloseAutoFocus,
  head,
}: {
  readonly q: Question
  readonly move: Move
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** Where the focus goes when the sheet closes: the control that opened it (no trigger of its own here). */
  readonly onCloseAutoFocus: (event: Event) => void
  readonly head: LegalAnalyticsHead
}) {
  const [issuerSearch, setIssuerSearch] = useState('')
  const years = yearsOf(head.years)
  const first = years[0] ?? YEAR_MIN
  const last = years[years.length - 1] ?? first
  // the full lineage list (the head lists the first 300) only once someone searches; over the whole corpus, as the
  // head's list is, so the counts keep one basis while the reader types
  const searching = open && issuerSearch.trim().length >= 2
  const allIssuers = useLegalAnalytics('breakdown', { lens: 'issuer', limit: 1000 }, searching)
  const needle = foldName(issuerSearch)
  const issuers = (searching && allIssuers.data ? allIssuers.data.data.rows.flatMap((r) => (r.key === null ? [] : [{ lineage: r.key, acts: r.acts }])) : head.issuers.map((i) => ({ lineage: i.lineage, acts: i.acts })))
    .filter((x) => needle === '' || foldName(x.lineage).includes(needle))
    .slice(0, 60)
  const toggleType = (k: string) => move({ ...q, tip: q.tip.includes(k) ? q.tip.filter((x) => x !== k) : [...q.tip, k].sort() })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" closeClassName={SHEET_CLOSE} onCloseAutoFocus={onCloseAutoFocus} className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t`Filtre`}</SheetTitle>
        </SheetHeader>
        {/* the stock's option counts the stock: the caption says so */}
        <p className="mt-2 text-xs text-muted-foreground">{t`Cifrele de lângă opțiuni: acte fără niciun filtru, din tot ce s-a publicat; la „Legislația așa cum este”, actele din stoc.`}</p>
        <div className="mt-4 divide-y">
          <Group title={t`Ce numărăm`}>
            <div className="grid gap-1">
              <button type="button" aria-pressed={q.populatie === 'flux'} onClick={() => move({ ...q, populatie: 'flux' })} className={cn(OPTION, pressed(q.populatie === 'flux'))}>
                <span>{t`Tot ce s-a publicat`}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{fmt(head.totals.acts)}</span>
              </button>
              <button type="button" aria-pressed={q.populatie === 'stoc'} onClick={() => move({ ...q, populatie: 'stoc' })} className={cn(OPTION, pressed(q.populatie === 'stoc'))}>
                <span>{t`Legislația așa cum este`}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{fmt(head.totals.inStock)}</span>
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t`„Legislația așa cum este”: actele care stau singure, încadrate ferm, de cinci feluri: reguli noi, norme de aplicare, parametri periodici, acorduri internaționale, organizarea instituțiilor. Definiție provizorie; starea (în vigoare, abrogat) nu e un filtru aici.`}
            </p>
          </Group>
          <Group title={t`Când`}>
            <Row label={t`De la`}>
              <YearSelect label={t`De la`} years={years} value={q.an?.from ?? first} onChange={(from) => move({ ...q, an: { from, to: Math.max(from, q.an?.to ?? last) } })} />
            </Row>
            <Row label={t`Până la`}>
              <YearSelect label={t`Până la`} years={years} value={q.an?.to ?? last} onChange={(to) => move({ ...q, an: { from: Math.min(to, q.an?.from ?? first), to } })} />
            </Row>
            <p className="text-xs text-muted-foreground">{t`O perioadă lasă deoparte actele fără număr sau an.`}</p>
          </Group>
          <Group title={t`Ce`}>
            <Row label={t`Tip`}>
              <div className="grid grid-cols-2 gap-1">
                {head.types.map((ty) =>
                  ty.key === null ? null : (
                    <button key={ty.key} type="button" aria-pressed={q.tip.includes(ty.key)} onClick={() => toggleType(ty.key ?? '')} className={cn(OPTION, pressed(q.tip.includes(ty.key)))}>
                      <span className="truncate">{typeLabel(ty.key) ?? ty.key}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{fmt(ty.acts)}</span>
                    </button>
                  ),
                )}
              </div>
            </Row>
            <Row label={t`Ce fac`}>
              <div className="grid gap-1">
                {felulOptions(head.values.felulGroups).map((g) => (
                  <button key={g} type="button" aria-pressed={q.felul === g} onClick={() => move({ ...q, felul: q.felul === g ? null : g })} className={cn(OPTION, pressed(q.felul === g))}>
                    {groupLabel(g) ?? g}
                  </button>
                ))}
              </div>
            </Row>
            <Row label={t`Versiuni`}>
              <div className="grid grid-cols-2 gap-1">
                {VERSIONS_BANDS.map((j) => (
                  <button key={j} type="button" aria-pressed={q.dinamica === j} onClick={() => move({ ...q, dinamica: q.dinamica === j ? null : j })} className={cn(OPTION, pressed(q.dinamica === j))}>
                    {versionsLabel(j)}
                  </button>
                ))}
              </div>
            </Row>
          </Group>
          <Group title={t`Cine`}>
            <Row label={t`Familia`}>
              <div className="grid grid-cols-2 gap-1">
                {head.values.issuerFamilies.map((fam) => (
                  <button key={fam} type="button" aria-pressed={q.familie === fam} onClick={() => move({ ...q, familie: q.familie === fam ? null : fam })} className={cn(OPTION, pressed(q.familie === fam))}>
                    {familyLabel(fam) ?? fam}
                  </button>
                ))}
              </div>
            </Row>
            <Row label={t`Emitent`}>
              {q.emitent !== null ? (
                <Chip label={q.emitent} onClear={() => move({ ...q, emitent: null })} />
              ) : (
                <>
                  <input value={issuerSearch} onChange={(e) => setIssuerSearch(e.target.value)} aria-label={t`Caută un emitent`} placeholder={t`Caută un emitent`} className="min-h-11 w-full border bg-background px-2.5 text-base sm:min-h-10 sm:text-sm" />
                  <div className="max-h-72 overflow-y-auto border">
                    {issuers.map((x) => (
                      <button key={x.lineage} type="button" onClick={() => move({ ...q, emitent: x.lineage })} className="flex min-h-11 w-full items-center justify-between gap-3 px-2.5 text-left text-sm hover:bg-muted sm:min-h-10">
                        <span className="truncate">{x.lineage}</span>
                        <span className="text-xs tabular-nums text-muted-foreground">{fmt(x.acts)}</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{t`${fmt(head.issuerCount)} emitenți; caută unul după nume.`}</p>
                </>
              )}
            </Row>
          </Group>
        </div>
        {filterCount(q) > 0 ? (
          // every filter goes, the population with them; the tab, its level, the form and the order stay
          <button type="button" onClick={() => move({ ...DEFAULT_QUESTION, vedere: q.vedere, familii: q.familii, fin: q.fin, forma: q.forma, cu: q.cu, ordine: q.ordine })} className="mt-6 min-h-11 w-full border text-sm hover:bg-muted">
            {t`Scoate toate filtrele`}
          </button>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
