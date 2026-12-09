import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Check, ChevronDown, Info, Link2, Plus, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { Chip, Group, Row, SHEET_CLOSE } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useLegalAnalytics } from '@/features/legal/hooks/use-legislation-analytics'
import { fmt } from '@/features/legal/lib/analytics-format'
import { familyLabel, groupLabel, typeLabel, versionsLabel, VERSIONS_BANDS } from '@/features/legal/lib/analytics-labels'
import { YEAR_MAX, YEAR_MIN } from '@/features/legal/lib/analytics-question'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { DEFAULT_QUESTION2, READY_QUESTIONS, filterCount, periodPresets, periodText, type Question2 } from './analytics2.model'

/**
 * The head's row of controls, in the companies and procurement analysis pages' language: the period as a
 * dropdown, a filter by name, the whole filter set, the ready questions, the link, and one marker for every
 * caveat.
 */

/** A control in the row: quiet words, a 44 px target on a phone. */
export const LINK = 'inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-0'
/** A dropdown in the row: a bordered value beside the quiet controls. */
const CHOICE = 'inline-flex h-9 items-center gap-2 border border-foreground/25 bg-background px-3 text-sm transition-colors hover:border-foreground/60'
const OPTION = 'flex min-h-11 items-center justify-between gap-2 border px-2 text-left text-sm sm:min-h-10'

type Move = (next: Question2) => void

// ──────────────────────────────────────────────────────────── the period ──

function yearsOf(head: LegalAnalyticsHead): readonly number[] {
  const min = Math.max(YEAR_MIN, head.years.min ?? YEAR_MIN)
  const max = Math.min(YEAR_MAX, head.years.max ?? new Date().getFullYear())
  return Array.from({ length: Math.max(0, max - min + 1) }, (_, j) => min + j)
}

/** „Perioada: toți anii": ready periods, the last years one click each, any two years from the lists. */
export function PeriodMenu({ q, move, head }: { readonly q: Question2; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  const [open, setOpen] = useState(false)
  if (!head) return <span className="inline-block h-9 w-44 animate-pulse border bg-muted/40" aria-hidden="true" />
  const years = yearsOf(head)
  const last = years[years.length - 1] ?? new Date().getFullYear()
  const first = years[0] ?? last
  const recent = years.slice(-12).reverse()
  const same = (an: Question2['an']) => (an === null ? q.an === null : q.an !== null && q.an.from === an.from && q.an.to === an.to)
  const choose = (an: Question2['an']) => {
    setOpen(false)
    move({ ...q, an })
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={CHOICE}>
        <span>
          <span className="text-muted-foreground">{t`Perioada`}:</span> <span className="font-semibold tabular-nums text-foreground">{periodText(q.an)}</span>
        </span>
        <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,22rem)] space-y-3 p-3">
        <div className="grid grid-cols-2 gap-1">
          {periodPresets(last).map((preset) => (
            <button key={preset.label} type="button" aria-pressed={same(preset.an)} onClick={() => choose(preset.an)} className={cn(OPTION, same(preset.an) ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted')}>
              {preset.label}
            </button>
          ))}
        </div>
        <div>
          <MonoLabel className="block text-muted-foreground">{t`Un an`}</MonoLabel>
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {recent.map((year) => {
              const on = same({ from: year, to: year })
              return (
                <button key={year} type="button" aria-pressed={on} onClick={() => choose({ from: year, to: year })} className={cn('min-h-10 border text-sm tabular-nums', on ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted')}>
                  {year}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <MonoLabel className="block text-muted-foreground">{t`Între doi ani`}</MonoLabel>
          <div className="mt-1.5 flex items-center gap-2">
            <YearSelect label={t`De la`} years={years} value={q.an?.from ?? first} onChange={(from) => move({ ...q, an: { from, to: Math.max(from, q.an?.to ?? last) } })} />
            <span aria-hidden="true">–</span>
            <YearSelect label={t`Până la`} years={years} value={q.an?.to ?? last} onChange={(to) => move({ ...q, an: { from: Math.min(to, q.an?.from ?? first), to } })} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t`O perioadă lasă deoparte actele fără an.`}</p>
      </PopoverContent>
    </Popover>
  )
}

function YearSelect({ label, years, value, onChange }: { readonly label: string; readonly years: readonly number[]; readonly value: number; readonly onChange: (year: number) => void }) {
  return (
    <select aria-label={label} className="min-h-11 w-full border bg-background px-2 text-base tabular-nums sm:min-h-10 sm:text-sm" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {years.map((year) => (
        <option key={year} value={year}>
          {year}
        </option>
      ))}
    </select>
  )
}

// ──────────────────────────────────────────────────── a filter by name ──

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/gu, '')
    .toLowerCase()
    .trim()

/** „+ Adaugă un filtru": type a name (a type, a kind, an issuer) and pick it. */
export function AddFilter({ q, move, head }: { readonly q: Question2; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  // every lineage only once someone types (the head lists the first 300), over the whole corpus as the head's are
  const searching = open && text.trim().length >= 2
  const all = useLegalAnalytics('breakdown', { lens: 'issuer', limit: 1000 }, searching)
  const needle = fold(text)
  const issuers = (searching && all.data ? all.data.data.rows.flatMap((r) => (r.key === null ? [] : [{ lineage: r.key, acts: r.acts }])) : (head?.issuers ?? []).map((i) => ({ lineage: i.lineage, acts: i.acts })))
    .filter((x) => needle === '' || fold(x.lineage).includes(needle))
    .slice(0, needle === '' ? 8 : 12)
  const done = (next: Question2) => {
    setOpen(false)
    setText('')
    move(next)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={LINK}>
        <Plus className="size-3.5" aria-hidden="true" />
        {t`Adaugă un filtru`}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,24rem)] p-0">
        {/* The issuers are matched here, accents folded; the short lists by the command list itself. */}
        <Command filter={(value, search) => (fold(value).includes(fold(search)) ? 1 : 0)}>
          <CommandInput value={text} onValueChange={setText} placeholder={t`Un tip, un fel de act, un emitent…`} />
          <CommandList className="max-h-[min(60vh,24rem)]">
            <CommandEmpty>{t`Nimic cu acest nume.`}</CommandEmpty>
            {head ? (
              <>
                <CommandGroup heading={t`Tip`}>
                  {head.types.flatMap((ty) =>
                    ty.key === null || q.tip.includes(ty.key)
                      ? []
                      : [
                          <CommandItem key={ty.key} value={`tip ${typeLabel(ty.key) ?? ty.key}`} onSelect={() => done({ ...q, tip: [...q.tip, ty.key ?? ''].sort() })}>
                            <span className="flex-1">{typeLabel(ty.key) ?? ty.key}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">{fmt(ty.acts)}</span>
                          </CommandItem>,
                        ],
                  )}
                </CommandGroup>
                <CommandGroup heading={t`Ce fac`}>
                  {felulOptions(head.values.felulGroups).map((g) => (
                    <CommandItem key={g} value={`fel ${groupLabel(g) ?? g}`} onSelect={() => done({ ...q, felul: g })}>
                      {groupLabel(g) ?? g}
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandGroup heading={t`Familii de emitenți`}>
                  {head.values.issuerFamilies.map((fam) => (
                    <CommandItem key={fam} value={`familie ${familyLabel(fam) ?? fam}`} onSelect={() => done({ ...q, familie: fam })}>
                      {familyLabel(fam) ?? fam}
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandGroup heading={t`Emitenți`}>
                  {issuers.map((x) => (
                    <CommandItem key={x.lineage} value={`emitent ${x.lineage}`} onSelect={() => done({ ...q, emitent: x.lineage })}>
                      <span className="flex-1 truncate">{x.lineage}</span>
                      <span className="text-xs tabular-nums text-muted-foreground">{fmt(x.acts)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** The Felul classes a filter offers: the layer's groups, then the weak placements, then the unplaced. */
function felulOptions(groups: readonly string[]): string[] {
  const firm = groups.filter((g) => g !== 'uncertain' && g !== 'unplaced')
  return [...firm, 'uncertain', 'unplaced']
}

// ──────────────────────────────────────────────────────── small controls ──

/** „Filtre", with how many are on in the accent's square. */
export function FiltersButton({ q, onClick }: { readonly q: Question2; readonly onClick: () => void }) {
  const count = filterCount(q)
  return (
    <button type="button" onClick={onClick} className={LINK}>
      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      {t`Filtre`}
      {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
    </button>
  )
}

/** The ready questions: each only sets the address. */
export function QuestionsMenu({ move }: { readonly move: Move }) {
  const [open, setOpen] = useState(false)
  const groups = [...new Set(READY_QUESTIONS.map((question) => question.group))]
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={LINK}>
        {t`Întrebări`}
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[min(70vh,var(--radix-popover-content-available-height))] w-[min(92vw,22rem)] overflow-y-auto p-2">
        {groups.map((group) => (
          <div key={group} className="py-1">
            <MonoLabel className="block px-2 py-1 text-muted-foreground">{group}</MonoLabel>
            {READY_QUESTIONS.filter((question) => question.group === group).map((question) => (
              <button
                key={question.text}
                type="button"
                onClick={() => {
                  setOpen(false)
                  move(question.to)
                }}
                className="block min-h-9 w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                {question.text}
              </button>
            ))}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  )
}

/** Copies this page's address: every control writes it, so a question is a link. */
export function CopyLink() {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <button type="button" onClick={copy} className={cn(LINK, 'size-11 justify-center sm:size-auto')} aria-label={copied ? t`Copiat` : t`Copiază legătura`} title={copied ? t`Copiat` : t`Copiază legătura`}>
      {copied ? <Check className="size-4" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
    </button>
  )
}

/** Every caveat behind one marker: an „i", amber with a count when something about this answer is off. */
export function NotesMarker({ warnings, notes }: { readonly warnings: readonly string[]; readonly notes: readonly string[] }) {
  const count = warnings.length
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-1 text-xs tabular-nums sm:h-6 sm:min-h-0 sm:min-w-0',
          count > 0 ? 'text-amber-700 hover:text-amber-800 dark:text-amber-400' : 'text-muted-foreground hover:text-foreground',
        )}
        aria-label={count > 0 ? t`Atenționări: ${count}` : t`Despre aceste cifre`}
      >
        {count > 0 ? <TriangleAlert className="size-3.5" aria-hidden="true" /> : <Info className="size-3.5" aria-hidden="true" />}
        {count > 0 ? count : null}
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-[min(70vh,var(--radix-popover-content-available-height))] w-[min(92vw,26rem)] space-y-2 overflow-y-auto text-sm">
        {warnings.map((warning) => (
          <p key={warning} className="border-l-2 border-amber-600/60 pl-3 text-foreground">
            {warning}
          </p>
        ))}
        {notes.map((note) => (
          <p key={note} className="text-muted-foreground">
            {note}
          </p>
        ))}
      </PopoverContent>
    </Popover>
  )
}

// ──────────────────────────────────────────────────────── the filter sheet ──

/** The whole filter set: from the right on a desktop, over the page on a phone. */
export function FilterSheet2({ q, move, open, onOpenChange, head }: { readonly q: Question2; readonly move: Move; readonly open: boolean; readonly onOpenChange: (open: boolean) => void; readonly head: LegalAnalyticsHead }) {
  const [issuerSearch, setIssuerSearch] = useState('')
  const years = yearsOf(head)
  const first = years[0] ?? YEAR_MIN
  const last = years[years.length - 1] ?? first
  const searching = open && issuerSearch.trim().length >= 2
  const allIssuers = useLegalAnalytics('breakdown', { lens: 'issuer', limit: 1000 }, searching)
  const needle = fold(issuerSearch)
  const issuers = (searching && allIssuers.data ? allIssuers.data.data.rows.flatMap((r) => (r.key === null ? [] : [{ lineage: r.key, acts: r.acts }])) : head.issuers.map((i) => ({ lineage: i.lineage, acts: i.acts })))
    .filter((x) => needle === '' || fold(x.lineage).includes(needle))
    .slice(0, 60)
  const toggleType = (k: string) => move({ ...q, tip: q.tip.includes(k) ? q.tip.filter((x) => x !== k) : [...q.tip, k].sort() })
  const pressed = (on: boolean) => (on ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted')
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" closeClassName={SHEET_CLOSE} className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t`Filtre`}</SheetTitle>
        </SheetHeader>
        <p className="mt-2 text-xs text-muted-foreground">{t`Cifrele de lângă opțiuni: acte din tot ce s-a publicat, fără filtre.`}</p>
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
            <p className="text-xs text-muted-foreground">{t`„Legislația așa cum este”: actele care stabilesc reguli și stau singure, încadrate ferm. Definiție provizorie; starea (în vigoare, abrogat) nu e un filtru aici.`}</p>
          </Group>
          <Group title={t`Când`}>
            <Row label={t`De la`}>
              <YearSelect label={t`De la`} years={years} value={q.an?.from ?? first} onChange={(from) => move({ ...q, an: { from, to: Math.max(from, q.an?.to ?? last) } })} />
            </Row>
            <Row label={t`Până la`}>
              <YearSelect label={t`Până la`} years={years} value={q.an?.to ?? last} onChange={(to) => move({ ...q, an: { from: Math.min(to, q.an?.from ?? first), to } })} />
            </Row>
            <p className="text-xs text-muted-foreground">{t`O perioadă lasă deoparte actele fără an.`}</p>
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
                  <input value={issuerSearch} onChange={(e) => setIssuerSearch(e.target.value)} placeholder={t`Caută un emitent`} className="min-h-11 w-full border bg-background px-2.5 text-base sm:min-h-10 sm:text-sm" />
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
          <button type="button" onClick={() => move({ ...DEFAULT_QUESTION2, vedere: q.vedere, familii: q.familii, fin: q.fin, forma: q.forma, cu: q.cu, ordine: q.ordine })} className="mt-6 min-h-11 w-full border text-sm hover:bg-muted">
            {t`Scoate toate filtrele`}
          </button>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
