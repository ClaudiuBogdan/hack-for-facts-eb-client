import { useState, type Ref } from 'react'
import { t } from '@lingui/core/macro'
import { Check, ChevronDown, Info, Link2, Plus, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { useLegalAnalytics } from '../../hooks/use-legislation-analytics'
import { felulOptions, foldName, yearsOf } from '../../lib/analytics-choices'
import { fmt } from '../../lib/analytics-format'
import { familyLabel, groupLabel, typeLabel } from '../../lib/analytics-labels'
import { filterCount, readyQuestions, type Question } from '../../lib/analytics-question'
import type { Move } from '../../lib/analytics-view'
import { periodPresets, periodText } from '../../lib/analytics-years-band'

/**
 * The head's row of controls, in the companies and procurement analysis pages' language: the period as a
 * dropdown, a filter by name, the whole filter set, the ready questions, the link, and one marker for every
 * caveat. Every control only writes the address.
 */

/** A control in the row: quiet words, a 44 px target on a phone. */
const LINK = 'inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground sm:min-h-0'
/** A dropdown in the row: a bordered value beside the quiet controls, a 44 px target on a phone. */
const CHOICE = 'inline-flex min-h-11 items-center gap-2 border border-foreground/25 bg-background px-3 text-sm transition-colors hover:border-foreground/60 sm:h-9 sm:min-h-0'
const OPTION = 'flex min-h-11 items-center justify-between gap-2 border px-2 text-left text-sm sm:min-h-10'
/** A row of the quick filter's list: 44 px on a phone. */
const ROW = 'min-h-11 sm:min-h-0'

// ──────────────────────────────────────────────────────────── the period ──

/** „Perioada: toți anii": ready periods, the last years one click each, any two years from the lists. */
export function PeriodMenu({ q, move, head }: { readonly q: Question; readonly move: Move; readonly head: LegalAnalyticsHead | undefined }) {
  const [open, setOpen] = useState(false)
  if (!head) return <span className="inline-block h-9 w-44 animate-pulse border bg-muted/40" aria-hidden="true" />
  const years = yearsOf(head.years)
  const last = years[years.length - 1] ?? new Date().getFullYear()
  const first = years[0] ?? last
  const recent = years.slice(-12).reverse()
  const same = (an: Question['an']) => (an === null ? q.an === null : q.an !== null && q.an.from === an.from && q.an.to === an.to)
  const choose = (an: Question['an']) => {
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
                <button key={year} type="button" aria-pressed={on} onClick={() => choose({ from: year, to: year })} className={cn('min-h-11 border text-sm tabular-nums sm:min-h-10', on ? 'border-primary bg-primary/5 font-medium' : 'hover:bg-muted')}>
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
        <p className="text-xs text-muted-foreground">{t`O perioadă lasă deoparte actele fără număr sau an.`}</p>
      </PopoverContent>
    </Popover>
  )
}

/** A year from the layer's years: the native picker, 16 px on a phone so it does not zoom. */
export function YearSelect({ label, years, value, onChange }: { readonly label: string; readonly years: readonly number[]; readonly value: number; readonly onChange: (year: number) => void }) {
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

/** „+ Adaugă un filtru": type a name (a type, a kind, an issuer) and pick it. */
export function AddFilter({
  q,
  move,
  head,
  describedBy,
}: {
  readonly q: Question
  readonly move: Move
  readonly head: LegalAnalyticsHead | undefined
  /** Why it is disabled, for assistive technology. */
  readonly describedBy?: string | undefined
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  // every lineage only once someone types (the head lists the first 300), over the whole corpus as the head's are
  const searching = open && text.trim().length >= 2
  const all = useLegalAnalytics('breakdown', { lens: 'issuer', limit: 1000 }, searching)
  const needle = foldName(text)
  const issuers = (searching && all.data ? all.data.data.rows.flatMap((r) => (r.key === null ? [] : [{ lineage: r.key, acts: r.acts }])) : (head?.issuers ?? []).map((i) => ({ lineage: i.lineage, acts: i.acts })))
    .filter((x) => needle === '' || foldName(x.lineage).includes(needle))
    .slice(0, needle === '' ? 8 : 12)
  const done = (next: Question) => {
    setOpen(false)
    setText('')
    move(next)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {/* its lists come from the head: nothing to offer before it */}
      <PopoverTrigger disabled={!head} aria-describedby={describedBy} className={cn(LINK, 'disabled:pointer-events-none disabled:opacity-50')}>
        <Plus className="size-3.5" aria-hidden="true" />
        {t`Adaugă un filtru`}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,24rem)] p-0">
        {/* The issuers are matched here, accents folded; the short lists by the command list itself. */}
        <Command label={t`Adaugă un filtru`} filter={(value, search) => (foldName(value).includes(foldName(search)) ? 1 : 0)}>
          <CommandInput value={text} onValueChange={setText} placeholder={t`Un tip, un fel de act, un emitent…`} />
          <CommandList label={t`Filtre`} className="max-h-[min(60vh,24rem)]">
            <CommandEmpty>{t`Nimic cu acest nume.`}</CommandEmpty>
            {head ? (
              <>
                <CommandGroup heading={t`Tip`}>
                  {head.types.flatMap((ty) =>
                    ty.key === null || q.tip.includes(ty.key)
                      ? []
                      : [
                          <CommandItem key={ty.key} value={`tip ${typeLabel(ty.key) ?? ty.key}`} onSelect={() => done({ ...q, tip: [...q.tip, ty.key ?? ''].sort() })} className={ROW}>
                            <span className="flex-1">{typeLabel(ty.key) ?? ty.key}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">{fmt(ty.acts)}</span>
                          </CommandItem>,
                        ],
                  )}
                </CommandGroup>
                <CommandGroup heading={t`Ce fac`}>
                  {felulOptions(head.values.felulGroups).map((g) => (
                    <CommandItem key={g} value={`fel ${groupLabel(g) ?? g}`} onSelect={() => done({ ...q, felul: g })} className={ROW}>
                      {groupLabel(g) ?? g}
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandGroup heading={t`Familii de emitenți`}>
                  {head.values.issuerFamilies.map((fam) => (
                    <CommandItem key={fam} value={`familie ${familyLabel(fam) ?? fam}`} onSelect={() => done({ ...q, familie: fam })} className={ROW}>
                      {familyLabel(fam) ?? fam}
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandGroup heading={t`Emitenți`}>
                  {issuers.map((x) => (
                    <CommandItem key={x.lineage} value={`emitent ${x.lineage}`} onSelect={() => done({ ...q, emitent: x.lineage })} className={ROW}>
                      {/* a joint issuer comes as one long run of names: two lines at most, the whole name kept */}
                      <span className="line-clamp-2 flex-1 break-words" title={x.lineage}>
                        {x.lineage}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">{fmt(x.acts)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            ) : null}
          </CommandList>
          {/* What the counts beside the names are, said once under the list. */}
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">{t`Cifrele de lângă opțiuni: acte din tot ce s-a publicat, fără filtre.`}</p>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

// ──────────────────────────────────────────────────────── small controls ──

/** „Filtre", with how many are on in the accent's square. */
export function FiltersButton({
  q,
  onClick,
  disabled = false,
  describedBy,
  ref,
}: {
  readonly q: Question
  readonly onClick: () => void
  /** The sheet needs the head: disabled until it is read. */
  readonly disabled?: boolean
  /** Why it is disabled, for assistive technology. */
  readonly describedBy?: string | undefined
  readonly ref?: Ref<HTMLButtonElement>
}) {
  const count = filterCount(q)
  return (
    <button ref={ref} type="button" onClick={onClick} disabled={disabled} aria-describedby={describedBy} className={cn(LINK, 'disabled:pointer-events-none disabled:opacity-50')}>
      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
      {t`Filtre`}
      {count > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{count}</span> : null}
    </button>
  )
}

/** The ready questions: each only sets the address. */
export function QuestionsMenu({ move }: { readonly move: Move }) {
  const [open, setOpen] = useState(false)
  const ready = readyQuestions()
  const groups = [...new Set(ready.map((question) => question.group))]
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
            {ready
              .filter((question) => question.group === group)
              .map((question) => (
                <button
                  key={question.text}
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    move(question.to)
                  }}
                  className="block min-h-11 w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted sm:min-h-9"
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
