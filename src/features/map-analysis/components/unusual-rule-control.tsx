import { useId, useState, type FormEvent } from 'react'
import { t } from '@lingui/core/macro'
import { Info } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn, formatNumber } from '@/lib/utils'
import { countText, type EntityKind } from '../stats/format'
import { UNUSUAL_PRESETS, type UnusualPresetId, type ValueScale } from '../stats/stats'
import { Segments } from './report-parts'
import { parseUnusualK, unusualPresetOf } from './unusual-k'

/**
 * How far is „neobișnuit”: three presets and „Altul…”, a number field (1–6, step 0,5). The k is the reader's (the
 * public page keeps it in the link); the author's default is where it starts. „Cum alegem” says the rule in words, with
 * the count each preset would give on this series.
 */

type RuleChoice = UnusualPresetId | 'other'

function presetLabel(id: UnusualPresetId): string {
  if (id === 'wide') return t`Wide`
  if (id === 'moderate') return t`Moderate`
  return t`Extremes only`
}

export function UnusualRuleControl({ k, onChange }: Readonly<{ k: number; onChange: (k: number) => void }>) {
  const preset = unusualPresetOf(k)
  const [otherOpen, setOtherOpen] = useState(false)
  // What the reader is typing; null while the field shows the k applied.
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const fieldId = useId()
  const errorId = useId()
  const showField = otherOpen || preset === undefined
  const choice: RuleChoice = showField ? 'other' : preset!

  const choose = (next: RuleChoice) => {
    setDraft(null)
    setInvalid(false)
    if (next === 'other') {
      setOtherOpen(true)
      return
    }
    setOtherOpen(false)
    const chosen = UNUSUAL_PRESETS.find((entry) => entry.id === next)
    if (chosen && chosen.k !== k) onChange(chosen.k)
  }

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = draft === null ? k : parseUnusualK(draft)
    if (next === undefined) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setDraft(null)
    // A k that is a preset is that preset: the segments say so, as „Cum alegem” does. The field goes away, so the focus
    // moves to that preset's segment (by its id: on the public page the k arrives with the address, a moment later).
    const nextPreset = unusualPresetOf(next)
    if (nextPreset !== undefined) {
      setOtherOpen(false)
      event.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-value="${nextPreset}"]`)?.focus()
    }
    if (next !== k) onChange(next)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segments<RuleChoice>
        value={choice}
        label={t`How far a value must be to count as unusual`}
        onChange={choose}
        options={[...UNUSUAL_PRESETS.map((entry) => ({ value: entry.id, label: presetLabel(entry.id) })), { value: 'other' as const, label: t`Other…` }]}
      />
      {showField ? (
        <form onSubmit={apply} className="flex items-center gap-1.5" noValidate>
          <label htmlFor={fieldId} className="text-sm text-muted-foreground">
            k
          </label>
          <Input
            id={fieldId}
            inputMode="decimal"
            autoComplete="off"
            value={draft ?? formatNumber(k)}
            onChange={(event) => {
              setDraft(event.target.value)
              setInvalid(false)
            }}
            aria-label={t`k, from 1 to 6`}
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            className={cn('h-8 w-16 rounded-none border-foreground/25 px-2 tabular-nums shadow-none', invalid && 'border-destructive')}
          />
          <button
            type="submit"
            className="inline-flex h-8 items-center border border-foreground/25 px-2.5 text-sm hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t`Apply`}
          </button>
        </form>
      ) : null}
      {invalid ? (
        <p id={errorId} role="alert" className="basis-full text-sm text-destructive">
          {t`Choose a number from 1 to 6, in steps of 0.5.`}
        </p>
      ) : null}
    </div>
  )
}

/**
 * „Cum alegem”: the rule in plain words, and what each preset would count on this series. When half or more of the
 * values are alike (`alike`), the middle half has no width, so k changes nothing: it says that instead.
 */
export function UnusualRuleExplainer({
  k,
  scale,
  counts,
  kind,
  alike,
  leftOut = false,
}: Readonly<{
  k: number
  scale: ValueScale
  counts: Readonly<Record<UnusualPresetId, number>>
  kind: EntityKind
  alike: boolean
  /** Values of 0 or less were left out of a logarithmic rule. */
  leftOut?: boolean
}>) {
  const times = formatNumber(k)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          // Level with the presets, also when the „Altul…” field's error makes their box taller.
          className="inline-flex h-8 items-center gap-1.5 self-start px-1 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info className="size-4" aria-hidden="true" />
          {t`How we choose`}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} className="w-80 max-w-[calc(100vw-1.5rem)] space-y-2 p-3 text-sm">
        {alike ? (
          <>
            <p>
              {leftOut
                ? t`At least half of the values above zero are the same, so the rule lists every value that differs from them, whatever k.`
                : t`At least half of the values are the same, so the rule lists every value that differs from them, whatever k.`}
            </p>
            <p className="text-muted-foreground">{t`The rule and the count do not change when you choose another scale for the chart.`}</p>
          </>
        ) : (
          <>
            <p>{t`A value is unusual when it lies outside the middle half of the values (from Q1 to Q3) by more than ${times} times the width of that half.`}</p>
            <p className="text-muted-foreground">
              {scale === 'log'
                ? leftOut
                  ? t`The series' values above zero differ in size by many times over, so the distances are measured on the logarithmic scale: what counts is how many times larger a value is, not by how much. Values of 0 or less are left out of the rule.`
                  : t`The series' values differ in size by many times over, all above zero, so the distances are measured on the logarithmic scale: what counts is how many times larger a value is, not by how much.`
                : t`The distances are measured on the values as they are.`}
            </p>
            <p className="text-muted-foreground">{t`A smaller k finds more values; a larger one, only the extremes. The rule and the count do not change when you choose another scale for the chart.`}</p>
          </>
        )}
        <div className="border-t pt-2">
          <p className="text-xs text-muted-foreground">{t`On this series:`}</p>
          <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5">
            {UNUSUAL_PRESETS.map((entry) => (
              <div key={entry.id} className={cn('col-span-2 grid grid-cols-subgrid', entry.k === k && 'font-medium')}>
                <dt>{`${presetLabel(entry.id)} (k = ${formatNumber(entry.k)})`}</dt>
                <dd className="text-right tabular-nums">{countText(kind, counts[entry.id])}</dd>
              </div>
            ))}
          </dl>
        </div>
      </PopoverContent>
    </Popover>
  )
}
