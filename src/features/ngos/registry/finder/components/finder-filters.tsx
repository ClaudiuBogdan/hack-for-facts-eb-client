import { useId, useState } from 'react'
import { t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { afterFocusMoves } from '@/components/filters/filter-sheet/filter-sheet-focus'
import { ACTIVE, CELL, Chip, FIELD, Group, Row } from '../../components/filter-parts'
import { ACTIVITIES, TRENDS } from '../finder-contract'
import { finderCuiOf, INCOME_BANDS, localityOf, type FinderQuery } from '../finder-search'
import { activitiesLabel, activityBasis, asksLinked, bandLabel, groupNames, trendLabel } from '../finder-words'

/** The advanced filters, as rows and one group of the registry's filter panel, built of its parts. */

type Change = (query: FinderQuery) => void
interface FilterProps {
  readonly query: FinderQuery
  readonly onChange: Change
}

const HINT = 'text-xs leading-snug text-muted-foreground'

/** One value of a closed list, or none: „Oricare" across the row, then the values. */
function Choices<T extends string>({
  values,
  value,
  label,
  onPick,
}: {
  readonly values: readonly T[]
  readonly value: T | null
  readonly label: (value: T) => string
  readonly onPick: (value: T | null) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <button type="button" aria-pressed={value === null} onClick={() => onPick(null)} className={cn(CELL, 'col-span-2 text-left', value === null && ACTIVE)}>
        {t`Oricare`}
      </button>
      {values.map((item) => (
        <button key={item} type="button" aria-pressed={value === item} onClick={() => onPick(item)} className={cn(CELL, 'py-1.5 text-left leading-snug tabular-nums first-letter:uppercase', value === item && ACTIVE)}>
          {label(item)}
        </button>
      ))}
    </div>
  )
}

/** The activity level (any number of them), the income of the newest year, and how it moved. */
export function ActivityFilters({ query, years, onChange }: FilterProps & { readonly years: readonly number[] }) {
  const [last, , first] = years
  return (
    <Group title={t`Activitatea`}>
      <Row label={t`Nivelul`}>
        <div className="grid gap-1.5">
          {ACTIVITIES.map((level) => {
            const picked = query.activity.includes(level)
            return (
              <button
                key={level}
                type="button"
                aria-pressed={picked}
                onClick={() => onChange({ ...query, activity: ACTIVITIES.filter((item) => (item === level ? !picked : query.activity.includes(item))) })}
                className={cn(CELL, 'py-1.5 text-left leading-snug', picked && ACTIVE)}
              >
                {activitiesLabel(level)}
                <span className="block text-xs font-normal text-muted-foreground">{activityBasis(level, years, asksLinked(query))}</span>
              </button>
            )
          })}
        </div>
      </Row>
      <Row label={t`Venituri, lei`}>
        <Choices values={INCOME_BANDS} value={query.income} label={bandLabel} onPick={(income) => onChange({ ...query, income })} />
        {last && first ? <p className={HINT}>{t`Cel mai nou an cu situație financiară, dintre ${first}–${last}. Veniturile de verificat nu intră.`}</p> : null}
      </Row>
      <Row label={t`Evoluția`}>
        <Choices values={TRENDS} value={query.trend} label={trendLabel} onPick={(trend) => onChange({ ...query, trend })} />
        {last && first ? <p className={HINT}>{t`Veniturile din ${first}–${last}, toți cei trei ani, neajustate cu inflația.`}</p> : null}
      </Row>
    </Group>
  )
}

/** A filter typed into: a field until it is set, then a chip. Read when the reader leaves it or presses Enter. */
function TypedFilter({
  label,
  name,
  value,
  placeholder,
  wrongText,
  mono = false,
  read,
  onSet,
}: {
  readonly label: string
  readonly name: string
  readonly value: string | null
  readonly placeholder: string
  readonly wrongText: string
  readonly mono?: boolean
  readonly read: (text: string) => string | null
  readonly onSet: (value: string | null) => void
}) {
  const [text, setText] = useState('')
  // Applied as the focus leaves, before a tap on another filter; only its chip waits for the focus to land.
  const [held, setHeld] = useState(false)
  const [refused, setRefused] = useState(false)
  // The hint waits too, or it would push away what is being tapped.
  const wrong = refused && !held
  const hint = useId()
  const apply = () => {
    if (text.trim() === '') return
    const next = read(text)
    setRefused(next === null)
    if (next === null) return
    setText('')
    onSet(next)
  }
  return (
    <Row label={label}>
      {value !== null && !held ? (
        <Chip label={value} onClear={() => onSet(null)} />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            apply()
          }}
        >
          <input
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setRefused(false)
            }}
            onBlur={() => {
              setHeld(true)
              apply()
              afterFocusMoves(() => setHeld(false))
            }}
            placeholder={placeholder}
            aria-label={name}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? hint : undefined}
            className={cn(FIELD, mono && 'font-mono', wrong && 'border-amber-600/70')}
          />
          {wrong ? (
            <p id={hint} className={cn('mt-1', HINT)}>
              {wrongText}
            </p>
          ) : null}
        </form>
      )}
    </Row>
  )
}

/** Under the county: its neighbours, and a locality by name. */
export function PlaceFilters({ query, onChange }: FilterProps) {
  const noCounty = query.county === null
  return (
    <>
      <Row label={t`Vecinii`}>
        <button
          type="button"
          aria-pressed={query.neighbours}
          disabled={noCounty}
          onClick={() => onChange({ ...query, neighbours: !query.neighbours })}
          className={cn(CELL, 'w-full py-1.5 text-left leading-snug disabled:opacity-60 disabled:hover:bg-background', query.neighbours && ACTIVE)}
        >
          {t`Și județele vecine`}
          {noCounty ? <span className="block text-xs text-muted-foreground">{t`Alege întâi un județ`}</span> : null}
        </button>
      </Row>
      <TypedFilter
        label={t`Localitatea`}
        name={t`Localitatea conține`}
        value={query.locality}
        placeholder={t`„Turda”, „Sectorul 3”`}
        wrongText={t`Scrie numele localității, cu litere.`}
        read={localityOf}
        onSet={(locality) => onChange({ ...query, locality })}
      />
    </>
  )
}

/** Under the registry number: the fiscal code. */
export function CodeFilter({ query, onChange }: FilterProps) {
  return (
    <TypedFilter
      label={t`CIF`}
      name={t`Codul de identificare fiscală`}
      value={query.cui}
      placeholder="RO 12345678"
      wrongText={t`Un CIF are între 2 și 10 cifre.`}
      mono
      read={(text) => finderCuiOf(text.replace(/\s+/gu, ''))}
      onSet={(cui) => onChange({ ...query, cui })}
    />
  )
}

/** Under the code: the six groups out of the list, as the line under the count does it. */
export function GroupsFilter({ query, onChange }: FilterProps) {
  return (
    <Row label={t`Grupuri`}>
      <button type="button" aria-pressed={query.hideGroups} onClick={() => onChange({ ...query, hideGroups: !query.hideGroups })} className={cn(CELL, 'w-full py-1.5 text-left leading-snug', query.hideGroups && ACTIVE)}>
        {t`Fără grupurile aparte`}
        <span className="block text-xs font-normal text-muted-foreground">{groupNames()}</span>
      </button>
    </Row>
  )
}
