import { SuppliersNote } from '../profile/suppliers-note'
import { useState, type ReactNode } from 'react'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { ChevronDown, Plus, Search } from 'lucide-react'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useSearchResults } from '@/features/landing/hooks/use-landing-search'
import { formatHubNumber } from '@/features/private-companies/lib/hub-format'
import { humanizeProcurementCaveat, isSourceDisclosure } from '../../lib/caveat-text'
import { procurementHrefOf } from '../../lib/home-links'
import { cutoffRuleText } from '../../lib/profile-period-text'
import { cn } from '@/lib/utils'
import {
  groupProblem,
  perResidentAllowed,
  POPULATIONS,
  takesFilter,
  withCategory,
  withFilter,
  withTitle,
  type AxisId,
  type GroupBy,
  type Measure,
  type Query,
} from '../../lib/analytics-model'
import { useCpvSearch, type Answer } from '../../hooks/use-procurement-analytics'
import { QUESTION_GROUPS, QUESTIONS, questionServed, type Question } from '../../lib/analytics-questions'
import {
  groupTab,
  keyLabel,
  levelLabel,
  measureLabel,
  populationGloss,
  recordsTab,
  undatedText,
  type Namer,
} from '../../lib/analytics-text'
import { typedLei } from '../../lib/typed-lei'
import { cpvFilterOf, PROCEDURES, shownScope } from './analytics-view'

/** The analytics page's controls and shared parts: the period, the quick filter, the questions, the link, the caveats, the group-by, the rows, the method. */

const LABEL = 'block text-muted-foreground'
const CHIP = 'inline-flex min-h-9 items-center gap-1.5 border px-2.5 text-sm transition-colors hover:bg-muted/60'

// ────────────────────────────────────────────────────────────── controls ──

const BUYER_DOC_TYPES: readonly string[] = ['organization', 'public_enterprise']
const PARTY_DOC_TYPES_ALL: readonly string[] = ['organization', 'public_enterprise', 'company']

/** An amount to the last ban: what the filter takes, not the rounded figure the page's sums show. */
const wholeAmountText = (lei: number) => `${formatHubNumber(lei, { digits: Number.isInteger(lei) ? 0 : 2 })}\u00a0lei`

/**
 * „+ Filtru": one box over institutions and firms (the site's search),
 * categories (the CPV names), counties, procedures — and, for what a name
 * cannot find, a title's words and a value.
 */
export function AddFilter({
  query,
  namer,
  onChange,
  trigger,
  triggerClassName,
}: {
  readonly query: Query
  readonly namer: Namer
  readonly onChange: (query: Query) => void
  /** What the trigger shows and how it looks; „+ Filtru" as a chip when not given. */
  readonly trigger?: ReactNode
  readonly triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  // D6: for direct purchases a firm is never offered as the supplier by name, so firms are not searched for there.
  const search = useSearchResults({ docTypes: query.tip === 'directe' ? BUYER_DOC_TYPES : PARTY_DOC_TYPES_ALL, suggestions: false })
  const cpv = useCpvSearch(search.term)
  const term = search.term.trim().toLocaleLowerCase('ro-RO')
  const counties = [...namer.counties.entries()].filter(([code, name]) => term.length >= 2 && (name.toLocaleLowerCase('ro-RO').includes(term) || code.toLocaleLowerCase('ro-RO') === term)).slice(0, 4)
  // Only what the population takes and the API serves (PROC-002, PROC-003).
  const procedures = takesFilter(query.tip, 'procedura') ? PROCEDURES.filter((key) => term.length >= 2 && keyLabel('procedura', 'tip', key, namer).toLocaleLowerCase('ro-RO').includes(term)) : []
  const amount = typedLei(search.term)
  const pick = (next: Query) => {
    setOpen(false)
    search.reset()
    onChange(next)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={triggerClassName ?? cn(CHIP, 'text-muted-foreground')}>
        {trigger ?? (
          <>
            <Plus className="size-3.5" aria-hidden="true" />
            {t`Filtru`}
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,26rem)] p-0">
        {/* Room above the field, so it does not sit on the panel's edge. */}
        <Command shouldFilter={false} className="pt-1.5">
          <CommandInput value={search.term} onValueChange={search.setTerm} placeholder={t`Instituție, firmă, categorie, județ…`} />
          <CommandList className="max-h-[60vh]">
            {term.length < 2 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">{t`Scrie un nume, un CUI, o categorie („medicamente", „drumuri") sau un județ.`}</p>
            ) : (
              <CommandEmpty>{t`Nimic găsit.`}</CommandEmpty>
            )}
            {search.results.length > 0 ? (
              <CommandGroup heading={t`Instituții și firme`}>
                {search.results.slice(0, 6).map((hit) => {
                  const href = procurementHrefOf(hit)
                  const cui = href?.split('/').pop()
                  if (!href || !cui) return null
                  const supplier = href.includes('/suppliers/')
                  // D6: no firm is offered by name as a direct purchase's supplier — the registry names it, not its direct purchases.
                  if (supplier && query.tip === 'directe') return null
                  return (
                    // The last term's rows, dimmed while the next is read, are not picked for it (as in the panel).
                    <CommandItem key={hit.id} value={`org-${hit.id}`} disabled={!search.isCurrent} onSelect={() => pick(withFilter(query, supplier ? 'furnizor' : 'cumparator', 'cui', cui))}>
                      <span className="min-w-0 flex-1 truncate">{hit.title}</span>
                      <MonoLabel className="text-muted-foreground">{supplier ? t`firmă` : t`instituție`}</MonoLabel>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ) : null}
            {/* Only the answer for what is typed now: the last term's rows, kept while the next is read, must not be picked for it. */}
            {cpv.settled && (cpv.data ?? []).length > 0 ? (
              <CommandGroup heading={t`Categorii`}>
                {(cpv.data ?? []).map((hit) => {
                  const next = cpvFilterOf(hit.value)
                  if (!next) return null
                  return (
                    <CommandItem key={hit.value} value={`cpv-${hit.value}`} onSelect={() => pick(withCategory(query, next.value))}>
                      <span className="min-w-0 flex-1 truncate">{hit.label}</span>
                      <MonoLabel className="tabular-nums text-muted-foreground">{hit.value}</MonoLabel>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            ) : null}
            {counties.length > 0 && (takesFilter(query.tip, 'loc') || takesFilter(query.tip, 'loc_firma')) ? (
              <CommandGroup heading={t`Județe`}>
                {takesFilter(query.tip, 'loc')
                  ? counties.map(([code, name]) => (
                      <CommandItem key={`buyer-${code}`} value={`buyer-${code}`} onSelect={() => pick(withFilter(query, 'loc', 'judet', code))}>
                        {t`Instituții din ${name}`}
                      </CommandItem>
                    ))
                  : null}
                {/* No firm's place: no source serves one (PROC-002). */}
                {takesFilter(query.tip, 'loc_firma')
                  ? counties.map(([code, name]) => (
                      <CommandItem key={`firm-${code}`} value={`firm-${code}`} onSelect={() => pick(withFilter(query, 'loc_firma', 'judet', code))}>
                        {t`Firme din ${name}`}
                      </CommandItem>
                    ))
                  : null}
              </CommandGroup>
            ) : null}
            {procedures.length > 0 ? (
              <CommandGroup heading={t`Proceduri`}>
                {procedures.map((key) => (
                  <CommandItem key={key} value={`proc-${key}`} onSelect={() => pick(withFilter(query, 'procedura', 'tip', key))}>
                    {keyLabel('procedura', 'tip', key, namer)}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {term.length >= 3 ? (
              <CommandGroup heading={t`Altfel`}>
                {/* No title search for direct purchases (their titles are withheld, D6), nor where the API refuses one (PROC-003). */}
                {takesFilter(query.tip, 'titlu') ? (
                  <CommandItem value="title" onSelect={() => pick(withTitle(query, search.term.trim()))}>
                    <Search className="size-3.5" aria-hidden="true" />
                    {t`Titlul conține „${search.term.trim()}"`}
                  </CommandItem>
                ) : null}
                {takesFilter(query.tip, 'valoare') && amount !== null && amount > 0 ? (
                  <>
                    <CommandItem value="min" onSelect={() => pick({ ...query, valoare: { min: amount, max: query.valoare?.max ?? null } })}>
                      {t`Valoare de cel puțin ${wholeAmountText(amount)}`}
                    </CommandItem>
                    <CommandItem value="max" onSelect={() => pick({ ...query, valoare: { min: query.valoare?.min ?? null, max: amount } })}>
                      {t`Valoare de cel mult ${wholeAmountText(amount)}`}
                    </CommandItem>
                  </>
                ) : null}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** The ready questions, as a menu once the reader has one of their own. */
export function QuestionsMenu({ onChange, triggerClassName }: { readonly onChange: (query: Query) => void; readonly triggerClassName?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={triggerClassName ?? cn(CHIP)}>
        {t`Întrebări`}
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70vh] w-[min(92vw,30rem)] overflow-y-auto p-3">
        <QuestionList
          onPick={(question) => {
            setOpen(false)
            onChange(question.query)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

/** Copies the address with the period written out: a link a journalist cites must not move with the next month. */

// ─────────────────────────────────────────────────────────────── figures ──

// ────────────────────────────────────────────────────── group-by and measure ──

/** The bar's two controls, the level and the measure: 44 px on a phone, 40 from a small screen up, as the filters' (no small buttons). */
const CONTROL_HEIGHT = '[&>button]:min-h-11 sm:[&>button]:min-h-10 sm:[&>button]:px-4'

/** The tabs, each with its levels coarse to fine; `opens` is the level a tab opens on, when not its first (a county map before eight regions). */
const TABS: readonly { readonly axis: AxisId | 'timp' | 'inregistrari'; readonly levels: readonly { readonly id: string }[]; readonly opens?: string }[] = [
  { axis: 'inregistrari', levels: [{ id: 'toate' }] },
  { axis: 'cumparator', levels: [{ id: 'cui' }] },
  { axis: 'furnizor', levels: [{ id: 'cui' }] },
  {
    axis: 'cpv',
    levels: [
      { id: 'diviziune' },
      { id: 'grup' },
      { id: 'clasa' },
      { id: 'categorie' },
      { id: 'cod' },
    ],
  },
  { axis: 'loc', levels: [{ id: 'regiune' }, { id: 'judet' }, { id: 'localitate' }], opens: 'judet' },
  { axis: 'loc_firma', levels: [{ id: 'regiune' }, { id: 'judet' }, { id: 'localitate' }], opens: 'judet' },
  { axis: 'procedura', levels: [{ id: 'tip' }] },
  { axis: 'timp', levels: [{ id: 'year' }, { id: 'quarter' }, { id: 'month' }] },
]

function groupOf(axis: AxisId | 'timp' | 'inregistrari', level: string): GroupBy {
  if (axis === 'inregistrari') return { axis }
  return axis === 'timp' ? { axis, bucket: level as 'year' | 'quarter' | 'month' } : { axis, level }
}

/** „După": the axis the answer ranks by, its level where it has several, and the measure. */
export function GroupBar({ query, onChange, className }: { readonly query: Query; readonly onChange: (query: Query) => void; readonly className?: string }) {
  const current = query.dupa
  const currentLevel = current.axis === 'timp' ? current.bucket : current.axis === 'inregistrari' ? 'toate' : current.level
  const tab = TABS.find((item) => item.axis === current.axis)
  const levels = (tab?.levels ?? []).filter((level) => groupProblem(query, groupOf(current.axis, level.id)) === null)
  const measures: Measure[] = POPULATIONS[query.tip].money === 'none' ? ['numar'] : ['numar', 'lei']
  if (perResidentAllowed(current)) measures.push('locuitor')
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="tablist" aria-label={t`După ce`} className="flex flex-wrap gap-x-4 gap-y-1 border-b">
          {TABS.map((item) => {
            const readable = item.levels.filter((level) => groupProblem(query, groupOf(item.axis, level.id)) === null)
            const firstReadable = readable.find((level) => level.id === item.opens) ?? readable[0]
            if (!firstReadable) return null
            const active = item.axis === current.axis
            return (
              <button
                key={item.axis}
                type="button"
                role="tab"
                data-axis={item.axis}
                aria-selected={active}
                onClick={() => onChange({ ...query, dupa: groupOf(item.axis, firstReadable.id) })}
                className={cn('-mb-px border-b-2 px-0.5 pb-2 text-sm', active ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
              >
                {item.axis === 'inregistrari' ? recordsTab(query.tip) : groupTab(item.axis)}
              </button>
            )
          })}
        </div>
        {/* The records are ordered by their table's headers: no measure to choose. */}
        {current.axis === 'inregistrari' ? null : (
          <IndicatorToggle<Measure>
            label={t`Măsura`}
            value={query.masura}
            onChange={(masura) => onChange({ ...query, masura })}
            options={measures.map((key) => ({ key, label: measureLabel(key, query.tip) }))}
            className={CONTROL_HEIGHT}
          />
        )}
      </div>
      {/* The tab's levels, coarse to fine, as the measure's own control: only those the question can be grouped by (a county
          picked has no counties to rank), and none when one is left. As tall as the filters' controls, and unlabelled so it
          starts where the tabs and a wrapped measure do (its name, „Nivelul", is for a screen reader). */}
      {levels.length > 1 ? (
        <IndicatorToggle<string>
          label={t`Nivelul`}
          value={currentLevel}
          onChange={(level) => onChange({ ...query, dupa: groupOf(current.axis, level) })}
          options={levels.map((level) => ({ key: level.id, label: levelLabel(level.id) }))}
          // Five CPV levels on a phone: three to a row, the last taking the row's rest, no empty cell.
          className={cn(CONTROL_HEIGHT, 'self-start', levels.length > 3 && 'grid-flow-row grid-cols-3', levels.length % 3 === 2 && '[&>button:last-child]:col-span-2')}
        />
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────── the selection ──

// ─────────────────────────────────────────────────────────── the method ──

export function MethodBody({ query, answer, className }: { readonly query: Query; readonly answer: Answer; readonly className?: string }) {
  const now = answer.figures.data?.now ?? null
  const ranking = answer.ranking.data
  const sum = ranking ? ranking.buckets.reduce((total, bucket) => total + bucket.count, 0) : null
  const adds = now?.records != null && sum !== null ? sum === now.records : null
  // The source-reported and source-catalogue notes sit on the source line.
  const caveats = now?.caveats.filter((caveat) => !isSourceDisclosure(caveat)) ?? []
  return (
    <div className={cn('space-y-2', className)}>
        <p>{populationGloss(query.tip)}</p>
        {answer.period ? (
          <p>
            {answer.figures.data?.before
              ? t`Lunile: ${answer.period.from} – ${answer.period.to}; schimbarea se măsoară față de aceleași luni cu ani în urmă, ${answer.period.previous.from} – ${answer.period.previous.to}.`
              : t`Lunile: ${answer.period.from} – ${answer.period.to}.`}
          </p>
        ) : null}
        {answer.cutoff ? <p>{cutoffRuleText()}</p> : null}
        {answer.concentration.data?.firms != null ? <SuppliersNote /> : null}
        {query.valoare ? <p>{t`Un filtru de valoare păstrează doar înregistrările cu valoare publicată; și numărul lor se schimbă.`}</p> : null}
        {query.titlu ? <p>{t`„Titlul conține" caută în titlu, fără diacritice ignorate: „deszăpezire" și „deszapezire" dau răspunsuri diferite.`}</p> : null}
        {adds !== null ? <p>{adds ? t`Rândurile listei, cu „Restul" și cele necunoscute, se adună la total.` : t`Rândurile listei nu se adună exact la total: citirile nu sunt din același moment.`}</p> : null}
        {now?.undated ? <p>{undatedText(now.undated)}</p> : null}
        {caveats.length ? <p className="text-xs">{t`Notele sursei:`}</p> : null}
        {caveats.length ? (
          <ul className="list-disc space-y-1 pl-5 text-xs">
            {caveats.map((caveat) => (
              <li key={caveat}>{humanizeProcurementCaveat(caveat)}</li>
            ))}
          </ul>
        ) : null}
        {answer.scopes.now ? <pre className="overflow-x-auto bg-muted/60 p-2 font-mono text-xs">{JSON.stringify(shownScope(answer.scopes.now))}</pre> : null}
    </div>
  )
}

// ──────────────────────────────────────────────────────────── questions ──

export function QuestionList({ onPick, columns = false }: { readonly onPick: (question: Question) => void; readonly columns?: boolean }) {
  return (
    <div className={cn(columns ? 'grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-4')}>
      {QUESTION_GROUPS.map((group) => (
        <div key={group.id}>
          <MonoLabel className={LABEL}>{i18n._(group.title)}</MonoLabel>
          <ul className="mt-2 space-y-1.5">
            {/* A question about a filter its population cannot take now is not offered (PROC-003). */}
            {QUESTIONS.filter((item) => item.group === group.id && questionServed(item)).map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onPick(item)} className="text-left text-sm leading-snug text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
                  {i18n._(item.text)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

