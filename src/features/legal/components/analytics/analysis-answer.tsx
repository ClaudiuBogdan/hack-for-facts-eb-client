import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Download } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { downloadMapDataCsv } from '@/lib/map-data-csv'
import type { LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { useLegalAnalytics } from '../../hooks/use-legislation-analytics'
import { rankedCsv } from '../../lib/analytics-csv'
import { fmt, pctOf } from '../../lib/analytics-format'
import { readingSentence, unrecognisedTypeNote } from '../../lib/analytics-notes-text'
import { DATA_LENSES, LENSES, chartRead, crossOf, filterArgs, isDataLens, pick, pickedKey, type DataLens, type Lens, type Question } from '../../lib/analytics-question'
import { labelOfKey, rankedOf, type Move } from '../../lib/analytics-view'
import { everyYear, undrawnActs } from '../../lib/analytics-years'
import { BAND_FIRST_YEAR, actsCount } from '../../lib/analytics-years-band'
import type { PartialYear } from './analysis-years-band'
import { AnalysisActs } from './analysis-acts'
import { LinksView } from './analysis-links'
import { CrossGrid, RankedTable, StackedYears } from './analytics-charts'
import { AnalyticsProblem } from './analytics-notes'

/** A tab's name. Built on render, so it follows the reader's language. */
function tabLabel(tab: Lens): string {
  switch (tab) {
    case 'felul':
      return t`Ce fac`
    case 'emitent':
      return t`Emitenți`
    case 'tip':
      return t`Tip`
    case 'dinamica':
      return t`Versiuni`
    case 'legaturi':
      return t`Legături`
    case 'acte':
      return t`Actele`
  }
}

/** What a data tab's rows are, in the table's head and the file's first column. */
function rowName(tab: DataLens): string {
  switch (tab) {
    case 'felul':
      return t`Ce fac actele`
    case 'emitent':
      return t`Emitent`
    case 'tip':
      return t`Tip`
    case 'dinamica':
      return t`Versiuni listate`
  }
}

/**
 * What the reader should know about a tab's rows, said once under its table. The families' line names its two
 * remainders from the answer itself: acts with no issuer in the source, and issuers outside the reviewed list.
 */
function coverage(q: Question, head: LegalAnalyticsHead | undefined, answer: { readonly rows: readonly { readonly key: string | null; readonly acts: number }[]; readonly total: number }): string {
  if (q.vedere === 'felul') return readingSentence(head?.rules['felul'])
  const derived = t`La legi, ordonanțe și decrete emitentul e derivat din tip și dată.`
  if (q.vedere === 'emitent' && q.familii) {
    // an empty table has no shares: the first clause only
    if (answer.total <= 0) return `${t`Familiile grupează emitenții după o listă verificată.`} ${derived}`
    const share = (key: string) => pctOf(answer.rows.find((row) => row.key === key)?.acts ?? 0, answer.total)
    const without = share('fara_emitent')
    const outside = share('altele')
    return `${t`Familiile grupează emitenții după o listă verificată; ${without} din acte nu au emitent (nici scris în sursă, nici derivat), ${outside} au un emitent din afara listei.`} ${derived}`
  }
  if (q.vedere === 'emitent') return `${t`Emitenții sunt linii (denumiri succesive unite).`} ${derived}`
  if (q.vedere === 'tip') return `${t`Tipul normalizat al actului.`} ${unrecognisedTypeNote()}`
  return t`Versiuni listate de Portal: datele distincte la care Portalul a listat o versiune consolidată (neoficială).`
}

// ────────────────────────────────────────────────────────────── the tabs ──

/** The tabs' row: a scroller on a phone, the tab shown underlined. Its anchor („#acte") is where an old link lands. */
function AnswerTabs() {
  return (
    // The rule is an inset shadow, under the tabs' own underline: a scroller lets no border out.
    <TabsList id="acte" aria-label={t`Răspunsul`} className="hide-scrollbar flex scroll-mt-14 h-auto max-w-full justify-start gap-5 overflow-x-auto rounded-none bg-transparent p-0 shadow-[inset_0_-1px_0_hsl(var(--border))]">
      {LENSES.map((tab) => (
        <TabsTrigger
          key={tab}
          value={tab}
          // The focus ring inside the tab: the scroller would cut one drawn around it.
          className="min-h-11 shrink-0 rounded-none border-b-2 border-transparent px-0 py-0 text-sm font-normal text-muted-foreground transition-none hover:text-foreground focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-none"
        >
          {tabLabel(tab)}
        </TabsTrigger>
      ))}
    </TabsList>
  )
}

/** The tab's level, coarse to fine, where it has two. */
function LevelToggle({ q, move, head }: { readonly q: Question; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  if (q.vedere === 'felul') {
    const kinds = head ? Object.keys(head.values.felulKinds).length : 0
    return (
      <IndicatorToggle<'grupe' | 'feluri'>
        label={t`Nivelul`}
        value={q.fin ? 'feluri' : 'grupe'}
        onChange={(level) => move({ ...q, fin: level === 'feluri' })}
        options={[
          { key: 'grupe', label: t`grupe` },
          { key: 'feluri', label: kinds ? t`feluri (${String(kinds)})` : t`feluri` },
        ]}
      />
    )
  }
  if (q.vedere === 'emitent') {
    return (
      <IndicatorToggle<'familii' | 'emitenti'>
        label={t`Nivelul`}
        value={q.familii ? 'familii' : 'emitenti'}
        onChange={(level) => move({ ...q, familii: level === 'familii' })}
        options={[
          { key: 'familii', label: t`familii` },
          { key: 'emitenti', label: head ? t`emitenți (${fmt(head.issuerCount)})` : t`emitenți` },
        ]}
      />
    )
  }
  return null
}

// ──────────────────────────────────────────────────────────── the answer ──

/** The answer of the tab, in the form the bar chose: ranked, in time, crossed; the links; the acts. */
export function AnalysisAnswer({ q, move, head, lastYearNote }: { readonly q: Question; readonly move: Move; readonly head: LegalAnalyticsHead | undefined; readonly lastYearNote: PartialYear | null }) {
  const base = filterArgs(q)
  return (
    // Each tab is a read, so an arrow key moves the focus only; Enter, Space or a click opens the tab.
    <Tabs
      value={q.vedere}
      activationMode="manual"
      onValueChange={(value) => {
        const tab = LENSES.find((item) => item === value)
        // the issuers open on their families unless a family or an issuer is chosen; a tab that names acts is a table
        if (tab) move({ ...q, vedere: tab, familii: tab === 'emitent' ? q.familie === null && q.emitent === null : q.familii, forma: isDataLens(tab) ? q.forma : 'clasament' })
      }}
    >
      <AnswerTabs />
      <TabsContent value={q.vedere} className="mt-6 focus-visible:ring-offset-0">
        {q.vedere === 'legaturi' ? (
          <LinksView base={base} />
        ) : q.vedere === 'acte' ? (
          <AnalysisActs q={q} move={move} base={base} />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 empty:hidden">
              <LevelToggle q={q} move={move} head={head} />
              {q.forma === 'grila' ? <CrossToggle q={q} move={move} /> : null}
            </div>
            {q.forma === 'timp' ? <SeriesAnswer q={q} lastYearNote={lastYearNote} /> : q.forma === 'grila' ? <GridAnswer q={q} /> : <RankAnswer q={q} move={move} head={head} />}
          </>
        )}
      </TabsContent>
    </Tabs>
  )
}

function RankAnswer({ q, move, head }: { readonly q: Question; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  const tab = q.vedere as DataLens
  // the read the route loader made on the server: one key, so the server's answer is used
  const [, args] = chartRead(q) ?? ['breakdown', filterArgs(q)]
  const answer = useLegalAnalytics('breakdown', args)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  const b = answer.data?.data
  if (!b) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  const rows = rankedOf(b.lens, b.rows, b.total)
  const layerId = answer.data?.layer.layerId ?? ''
  // the rows the layer left out are a row too: the file's counts add up to the selection
  const download = () => downloadMapDataCsv(rankedCsv({ rows, rest: b.rest, total: b.total, layerId, rowName: rowName(tab) }), `legislatie-${tab}.csv`)
  return (
    <div>
      <RankedTable
        rows={rows}
        total={b.total}
        limit={b.lens === 'issuer' ? 50 : 30}
        caption={rowName(tab)}
        denominator={coverage(q, head, b)}
        truncated={b.truncated}
        pickedKey={pickedKey(q)}
        onPick={(key) => move(pick(q, key))}
      />
      <button type="button" onClick={download} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">
        <Download className="size-3.5" aria-hidden="true" />
        {t`Descarcă tabelul (CSV)`}
      </button>
    </div>
  )
}

function SeriesAnswer({ q, lastYearNote }: { readonly q: Question; readonly lastYearNote: PartialYear | null }) {
  const tab = q.vedere as DataLens
  const [every, setEvery] = useState(false)
  const [, args] = chartRead(q) ?? ['series', filterArgs(q)]
  const answer = useLegalAnalytics('series', args)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  const s = answer.data?.data
  if (!s) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  const served = s.years.map((y) => ({ year: y.year, values: y.acts }))
  // A chosen period is drawn whole. Without one the chart starts in 1990 (few acts are older) unless the reader
  // asks for every year; what is not drawn is counted under it.
  const firstServed = served[0]?.year ?? BAND_FIRST_YEAR
  const bounds = q.an ? { from: q.an.from, to: q.an.to } : every ? {} : { from: Math.max(BAND_FIRST_YEAR, firstServed) }
  const drawn = everyYear(served, s.keys.length + 1, bounds)
  const undrawn = undrawnActs(served, drawn)
  const pending = lastYearNote && drawn.some((column) => column.year === lastYearNote.year) ? lastYearNote : undefined
  const otherYears = actsCount(undrawn)
  const undated = actsCount(s.unknownYear)
  const rows = rowName(tab).toLowerCase()
  return (
    <div>
      <StackedYears
        years={drawn}
        labels={[...s.keys.map((k) => labelOfKey(s.lens, k)), t`altele`]}
        lastIsRest
        plain
        caption={t`Acte pe an, după ${rows}`}
        {...(pending ? { pendingFrom: pending } : {})}
        footnote={
          <>
            {undrawn ? t`${otherYears} din alți ani nu sunt pe grafic.` : null} {s.unknownYear ? t`${undated} fără an nu sunt pe grafic.` : null}
          </>
        }
      />
      {q.an === null && firstServed < BAND_FIRST_YEAR ? (
        <button type="button" onClick={() => setEvery(!every)} className="mt-2 min-h-11 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">
          {every ? t`Arată din ${String(BAND_FIRST_YEAR)}` : t`Arată toți anii, din ${String(firstServed)}`}
        </button>
      ) : null}
    </div>
  )
}

function CrossToggle({ q, move }: { readonly q: Question; readonly move: Move }) {
  const tab = q.vedere as DataLens
  const others = DATA_LENSES.filter((other) => other !== tab)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <MonoLabel className="text-muted-foreground">{t`încrucișat cu`}</MonoLabel>
      <IndicatorToggle<DataLens> label={t`A doua privire`} value={crossOf(q)} onChange={(cu) => move({ ...q, cu })} options={others.map((key) => ({ key, label: tabLabel(key) }))} />
    </div>
  )
}

function GridAnswer({ q }: { readonly q: Question }) {
  const tab = q.vedere as DataLens
  const [, args] = chartRead(q) ?? ['grid', filterArgs(q)]
  const answer = useLegalAnalytics('grid', args)
  if (answer.error) return <AnalyticsProblem error={answer.error} />
  const g = answer.data?.data
  if (!g) return <div className="h-64 animate-pulse bg-muted/40" aria-hidden="true" />
  return <CrossGrid rows={rankedOf(g.lens, g.rows, g.total)} cols={[...g.cols.map((c) => labelOfKey(g.by, c.key)), t`altele`]} cells={g.cells} total={g.total} rowCaption={rowName(tab)} />
}
