import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import { useCountyShapes } from '@/features/statistics/hooks/use-county-shapes'
import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import type { ElectionsReferendumKey } from '@/schemas/elections-search'
import { useAllElectionEvents, useReferendumCounties, useReferendums } from '../hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../lib/analytics-format'
import { NOT_SHADED, SHADES } from '../lib/map-shades'
import { shadeOf } from '../lib/party-map'
import {
  DEFAULT_REFERENDUM,
  REFERENDUM_MAP_KEYS,
  REFERENDUM_QUESTIONS,
  isSecondQuestionDay,
  referendumDaysOf,
  type ReferendumCounty,
  type ReferendumQuestion,
  type ReferendumValidity,
} from '../lib/referendums'
import { NOTE_COUNT, countsNoteText, distinctNotes, type CountsNote } from '../lib/turnout'
import { CountyShapesMap, MapLegend, MapTable, type MapCell } from './harta-maps'
import { HartaCountyMap, type CountyMapCell } from './harta-county-map'
import { countyCodes, countyName, shareSteps, stateOf, turnoutCounts } from './harta-shared'
import { CountsNotes, NoteMarks } from './prezenta-charts'

/**
 * The Referendumuri view (owner, 1 December 2026; `docs/design/elections/pages.md`, Referendumuri): each national
 * question with its wording and the API's shares, the day's validity as published (Rezultate); the share of „Da” by
 * county (Hartă); who voted and who is on the lists, a county rate only where the API serves one (Prezență).
 */

const NOTE = 'text-sm text-muted-foreground'
const CHIP = 'h-11 px-3 text-sm data-[state=on]:bg-foreground data-[state=on]:text-background sm:h-8'
const RETRY = 'ml-1 underline underline-offset-2 hover:text-foreground'

/** A count's notes split by the count they qualify: who voted, or who is on the lists. */
const notesFor = (notes: readonly CountsNote[], count: 'voted' | 'registered') => notes.filter((note) => NOTE_COUNT[note] === count)

type Validity = { readonly of: (occurrence: string) => ReferendumValidity | null; readonly status: 'pending' | 'error' | 'success'; readonly refetch: () => unknown }

/** The validity of each ballot day, from the events' list the page already reads; its state, so loading is not missing. */
function useValidity(): Validity {
  const events = useAllElectionEvents()
  return {
    status: events.status,
    refetch: () => void events.refetch(),
    of: (occurrence) => {
      for (const event of events.data?.items ?? []) {
        const found = event.occurrences.find((item) => item.occurrenceKey === occurrence)
        if (found) return found.referendumValidity ?? null
      }
      return null
    },
  }
}

/** The validity as published, as a status mark: a small shape and plain text (owner, 26 November 2026). */
function ValidityMark({ validity, state }: { readonly validity: ReferendumValidity | null; readonly state: Validity }) {
  if (state.status === 'pending') return <span aria-hidden="true" className="inline-block h-4 w-32 animate-pulse bg-muted/50" />
  if (state.status === 'error') {
    return (
      <span className={NOTE}>
        {t`Validitatea nu a putut fi citită.`}
        <button type="button" className={RETRY} onClick={() => void state.refetch()}>
          {t`Reîncearcă`}
        </button>
      </span>
    )
  }
  if (!validity) return <span className={NOTE}>{t`validitatea nu e în date`}</span>
  const text = validity === 'valid_binding' ? t`valid, cu efect obligatoriu` : validity === 'valid_consultative' ? t`valid, consultativ` : t`nevalid: cvorum neatins`
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-foreground">
      <span aria-hidden="true" className={cn('size-2 shrink-0', validity === 'quorum_not_met' ? 'rotate-45 border border-foreground' : validity === 'valid_consultative' ? 'rounded-full border border-foreground' : 'rounded-full bg-foreground')} />
      {text}
    </span>
  )
}

/** A question's number on a day with two (2009, 2019). */
const numberOf = (key: ElectionsReferendumKey) => (REFERENDUM_QUESTIONS[key].question === 'q1' ? 1 : 2)

/** A question's chip: its year, the question's number on a day with two, the 2007 days by month. */
function chipOf(key: ElectionsReferendumKey): string {
  const year = REFERENDUM_QUESTIONS[key].day.slice(0, 4)
  if (key === 'r2007a') return t`${year} · mai`
  if (key === 'r2007b') return t`${year} · nov.`
  if (isSecondQuestionDay(key)) {
    const n = numberOf(key)
    return t`${year} · întrebarea ${n}`
  }
  return year
}

function QuestionChips({ value, onChange }: { readonly value: ElectionsReferendumKey; readonly onChange: (key: ElectionsReferendumKey) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <span id={id} className="text-xs font-medium text-muted-foreground">
        {t`Referendumul`}
      </span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-labelledby={id}
        className="flex-wrap justify-start"
        value={value}
        onValueChange={(next) => {
          if (next && next !== value) onChange(next as ElectionsReferendumKey)
        }}
      >
        {REFERENDUM_MAP_KEYS.map((key) => (
          <ToggleGroupItem key={key} value={key} className={CHIP}>
            {chipOf(key)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}

function YesNo({ question }: { readonly question: ReferendumQuestion }) {
  const format = useAnalyticsFormat()
  if (question.yes === null || question.no === null) return <p className={NOTE}>{t`Răspunsurile nu sunt în date.`}</p>
  const yes = format.pct(question.yes)
  const no = format.pct(question.no)
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm font-medium tabular-nums text-foreground">
        <span>{t`Da ${yes}`}</span>
        <span>{t`Nu ${no}`}</span>
      </div>
      <div className="flex h-3 overflow-hidden bg-muted" aria-hidden="true">
        <div className="bg-[#1e3a8a]" style={{ width: `${100 * question.yes}%` }} />
        <div className="bg-[#a8a29e]" style={{ width: `${100 * question.no}%` }} />
      </div>
    </div>
  )
}

/** Who voted and who is on the lists, each count with its own notes' marks, numbered against `all`. */
function CountsLine({ voted, registered, notes, all, lead }: { readonly voted: number | null; readonly registered: number | null; readonly notes: readonly CountsNote[]; readonly all: readonly CountsNote[]; readonly lead?: string }) {
  const format = useAnalyticsFormat()
  return (
    <p className={NOTE}>
      {lead ? `${lead} ` : ''}
      {voted === null ? t`Câți au votat nu e în date.` : t`Au votat ${format.n(voted)}`}
      {voted !== null ? <NoteMarks notes={notesFor(notes, 'voted')} all={all} /> : null}
      {registered === null ? ` · ${t`înscrișii pe liste nu sunt în date`}` : ` · ${t`înscriși pe liste ${format.n(registered)}`}`}
      {registered !== null ? <NoteMarks notes={notesFor(notes, 'registered')} all={all} /> : null}
    </p>
  )
}

/** Rezultate: every day, newest first; each question's wording, its shares, the counts; the validity beside the date. */
function Results() {
  const read = useReferendums()
  const validity = useValidity()
  const format = useAnalyticsFormat()
  const state = stateOf([read], t`Nu am putut citi referendumurile.`)
  if (state || !read.data) return state
  const days = referendumDaysOf(read.data, validity.of)
  if (days.length === 0) return <p className={NOTE}>{t`Niciun referendum în date.`}</p>
  const all = distinctNotes(days.flatMap((day) => day.questions.map((question) => question.notes)))
  const date = new Intl.DateTimeFormat(format.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })
  return (
    <div>
      <ol className="space-y-8">
        {days.map((day) => (
          <li key={day.occurrence} className="space-y-4 border-t pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="text-lg font-semibold text-foreground">{date.format(new Date(`${day.day}T12:00:00Z`))}</h3>
              <ValidityMark validity={day.validity} state={validity} />
            </div>
            {day.questions.map((question) => (
              <div key={question.key} className="max-w-3xl space-y-2">
                {isSecondQuestionDay(question.key) ? <p className="text-xs font-medium text-muted-foreground">{t`Întrebarea ${numberOf(question.key)}`}</p> : null}
                <p className="text-base text-foreground">{question.wording ? `„${question.wording}”` : t`Întrebarea nu e în date.`}</p>
                <YesNo question={question} />
                <CountsLine voted={question.voted} registered={question.registered} notes={question.notes} all={all} />
              </div>
            ))}
          </li>
        ))}
      </ol>
      <CountsNotes notes={all} />
    </div>
  )
}

/** Cells for a county share or rate (0–1): five equal steps between the lowest and the highest county. */
function shareCellsOf(counties: readonly ReferendumCounty[], value: (county: ReferendumCounty) => number | null, label: (name: string, value: string) => string, pct: (value: number) => string) {
  const values = counties.flatMap((county) => {
    const v = value(county)
    return v === null ? [] : [v]
  })
  const steps = values.length ? shareSteps(values, pct) : null
  const cells = new Map<string, MapCell>()
  for (const county of counties) {
    const v = value(county)
    const name = countyName(county.code)
    cells.set(county.code, v === null || !steps ? { className: NOT_SHADED, label: t`${name}: nu e în date` } : { className: SHADES[shadeOf(v, steps.edges)] ?? SHADES[0], label: label(name, pct(v)) })
  }
  return { cells, legend: steps?.legend ?? [] }
}

/** Hartă: the share of „Da” by county for one question. */
export function ReferendumAnswerMap({ question, answer = 'da', chosen, onActivate }: {
  readonly question: ElectionsReferendumKey; readonly answer?: 'da' | 'nu'; readonly chosen?: string; readonly onActivate?: (code: string) => void
}) {
  const format = useAnalyticsFormat()
  const read = useReferendumCounties(question)
  const geometry = useCountyMapGeometry({ defer: !!onActivate })
  const pct = (value: number) => format.pct(value)
  const state = stateOf(onActivate ? [read] : [read, geometry], t`Nu am putut citi harta.`, onActivate ? geometry.placeholder : undefined)
  if (state || !read.data || (!onActivate && !geometry.data)) {
    return <div className="space-y-6">{state}</div>
  }
  const valueOf = (county: ReferendumCounty) => answer === 'da' ? county.yes : county.no
  const label = answer === 'da' ? t`Da` : t`Nu`
  const { cells, legend } = shareCellsOf(read.data.counties, valueOf, (name, value) => t`${name}: ${label} ${value}`, pct)
  const served = new Map(read.data.counties.map((county) => [county.code, county]))
  const title = t`Partea răspunsului „${label}”, ${chipOf(question)}, pe județe`
  const share = (code: string) => {
    const county = served.get(code)
    return county ? valueOf(county) : null
  }
  const rows = countyCodes(geometry.data).sort((a, b) => (share(b) ?? -1) - (share(a) ?? -1))
  const hartaCells = new Map<string, CountyMapCell>()
  if (onActivate) {
    for (const county of read.data.counties) {
      const value = valueOf(county)
      hartaCells.set(county.code, { ...cells.get(county.code)!, value, basis: 'published', details: [
        ...(value === null ? [] : [t`Pondere publicată`]),
        turnoutCounts(county.voted, county.registered, format.n),
        ...county.notes.map(countsNoteText),
        ...(county.verified ? [] : [t`Cifre neverificate integral`]),
      ] })
    }
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
        {onActivate ? <HartaCountyMap key={`${question}-${answer}-${chosen}`} geometry={geometry} cells={hartaCells} label={title} chosen={chosen} onActivate={onActivate} />
          : <CountyShapesMap geometry={geometry.data!} cells={cells} label={title} />}
        <MapLegend steps={legend} extra={[t`gri: „${label}” nu e în date`, t`punctat: nu e în date`]} />
      </div>
      <MapTable open={!!onActivate && geometry.isError}
        summary={t`Toate județele`}
        caption={title}
        columns={[t`Județ`, label]}
        rows={rows.map((code) => {
          const yes = share(code)
          return { key: code, name: countyName(code), cells: [yes === undefined || yes === null ? t`nu e în date` : pct(yes)] }
        })}
      />
    </div>
  )
}

/**
 * Prezență: the question's national counts and its counties, each read on its own (one failing leaves the other), the
 * notes of both numbered in one list. A county rate map where the API serves rates, else the counts.
 */
function Turnout({ question }: { readonly question: ElectionsReferendumKey }) {
  const format = useAnalyticsFormat()
  const national = useReferendums()
  const read = useReferendumCounties(question)
  const geometry = useCountyShapes({ enabled: true })
  const validity = useValidity()
  // The picker is above the map: a page opened on the turnout still names the question it shows.
  const shown = chipOf(question)
  const pct = (value: number) => format.pct(value)
  const found = national.data
    ? referendumDaysOf(national.data, validity.of)
        .flatMap((day) => day.questions)
        .find((item) => item.key === question)
    : undefined
  const counties = read.data?.counties ?? []
  const all = distinctNotes([found?.notes ?? [], ...counties.map((county) => county.notes)])
  const nationalState = stateOf([national], t`Nu am putut citi cifrele din toată țara.`)
  const nation =
    nationalState ??
    (found ? (
      <CountsLine lead={t`În toată țara, ${shown}:`} voted={found.voted} registered={found.registered} notes={found.notes} all={all} />
    ) : (
      <p className={NOTE}>{t`Cifrele din toată țara nu sunt în date.`}</p>
    ))
  const countyState = stateOf([read, geometry], t`Nu am putut citi prezența.`)
  const served = new Map(counties.map((county) => [county.code, county]))
  const title = t`Prezența pe județe, ${chipOf(question)}`
  let body
  if (countyState || !read.data || !geometry.data) body = countyState
  else if (!read.data.rated) {
    body = (
      <>
        <p className={NOTE}>{t`Pentru acest referendum API-ul nu dă o rată pe județe: tabelul arată cei care au votat și înscrișii pe liste.`}</p>
        <MapTable
          open
          summary={t`Toate județele`}
          caption={title}
          columns={[t`Județ`, t`Au votat`, t`Înscriși pe liste`]}
          rows={countyCodes(geometry.data).map((code) => {
            const county = served.get(code)
            return {
              key: code,
              name: countyName(code),
              cells: [
                county?.voted === null || county?.voted === undefined ? (
                  t`nu e în date`
                ) : (
                  <span key="v">
                    {format.n(county.voted)}
                    <NoteMarks notes={notesFor(county.notes, 'voted')} all={all} />
                  </span>
                ),
                county?.registered === null || county?.registered === undefined ? (
                  t`nu e în date`
                ) : (
                  <span key="r">
                    {format.n(county.registered)}
                    <NoteMarks notes={notesFor(county.notes, 'registered')} all={all} />
                  </span>
                ),
              ],
            }
          })}
        />
      </>
    )
  } else {
    const { cells, legend } = shareCellsOf(counties, (county) => county.rate, (name, value) => t`${name}: ${value}`, pct)
    body = (
      <>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
          <CountyShapesMap geometry={geometry.data} cells={cells} label={title} />
          <MapLegend steps={legend} extra={[t`gri: rata nu e în date`, t`punctat: nu e în date`]} />
        </div>
        <MapTable
          summary={t`Toate județele`}
          caption={title}
          columns={[t`Județ`, t`Prezența`]}
          rows={countyCodes(geometry.data)
            .sort((a, b) => (served.get(b)?.rate ?? -1) - (served.get(a)?.rate ?? -1))
            .map((code) => {
              const rate = served.get(code)?.rate
              return { key: code, name: countyName(code), cells: [rate === undefined || rate === null ? t`nu e în date` : pct(rate)] }
            })}
        />
      </>
    )
  }
  return (
    <div className="space-y-6">
      {nation}
      {body}
      <CountsNotes notes={all} />
    </div>
  )
}

/** The question the map and the turnout draw: 1991 has no counties (the address never names it), so the newest by default. */
const questionOf = (referendum: ElectionsReferendumKey | undefined): ElectionsReferendumKey =>
  referendum && REFERENDUM_MAP_KEYS.includes(referendum) ? referendum : DEFAULT_REFERENDUM

/** The one question picker, above the map and the turnout (owner, 1 December 2026): both draw the question it holds. */
export function ReferendumPicker({ referendum, onReferendum }: { readonly referendum: ElectionsReferendumKey | undefined; readonly onReferendum: (key: ElectionsReferendumKey) => void }) {
  return <QuestionChips value={questionOf(referendum)} onChange={onReferendum} />
}

export function ReferendumSection({ section, referendum }: { readonly section: string; readonly referendum: ElectionsReferendumKey | undefined }) {
  if (section === 'rezultate') return <Results />
  const question = questionOf(referendum)
  if (section === 'harta') return <ReferendumAnswerMap question={question} />
  return <Turnout question={question} />
}
