import { useId } from 'react'
import type { PrototypeDefinition } from '@/development/harness/entry'
import { findClaim } from '@/features/studies/components/use-study'
import { STUDY_ARTICLE_TYPE, STUDY_DISPLAY, STUDY_RULE } from '@/features/studies/components/study-theme'
import { CLAIMS } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { formatStudyCount } from '@/features/studies/lib/study-format'
import { Silhouette } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/age-silhouette'
import { FindingPlate } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/frame'

/**
 * Finding 3, „Aceeași populație, lumi opuse”: Avram Iancu and Sălciua (Alba)
 * had the same census population in 2021, and very different generations.
 * The ages are registered domicile on 1 January 2026 (POP107D), a different
 * count from the census, so they stand apart from 1.271, never inside it.
 * Every number is a ledger claim (`PAIR.*`).
 */

type Place = 'avramIancu' | 'salciua'

/** West to east, as on a map of Alba. */
const PLACES: readonly Place[] = ['avramIancu', 'salciua']

const NAMES: Readonly<Record<Place, string>> = { avramIancu: 'Avram Iancu', salciua: 'Sălciua' }

function claimsOf(key: string) {
  return {
    residents: findClaim(CLAIMS, `PAIR.${key}.residents`),
    children: findClaim(CLAIMS, `PAIR.${key}.children`),
    older: findClaim(CLAIMS, `PAIR.${key}.older`),
  }
}

const PAIR: Readonly<Record<Place, ReturnType<typeof claimsOf>>> = {
  avramIancu: claimsOf('avram-iancu'),
  salciua: claimsOf('salciua'),
}

const count = (value: number) => formatStudyCount(value, 'ro')
const AGES = ['children', 'older'] as const
type Age = (typeof AGES)[number]
const LABELS: Readonly<Record<Age, string>> = { children: 'Copii sub 15 ani', older: '65 de ani și peste' }
const PEOPLE_PER_MARK = 2
const COLUMNS = 16
const CELL_WIDTH = 20
const CELL_HEIGHT = 24
const HALF_WIDTH = (COLUMNS + 1) * CELL_WIDTH
const AXIS_GAP = 6
const COLOURS: Readonly<Record<Age, string>> = { children: 'text-chart-sky', older: 'text-amber-700 dark:text-amber-400' }

/** Each mark stands for two people; an updated claim that no longer halves fails instead of rounding. */
function marks(place: Place, age: Age): number {
  const value = PAIR[place][age].value
  if (value % PEOPLE_PER_MARK !== 0) throw new Error(`Cannot draw ${value} people in pairs (${place}, ${age})`)
  return value / PEOPLE_PER_MARK
}

function height(age: Age): number {
  const max = Math.max(...PLACES.map((place) => marks(place, age)))
  return Math.ceil(max / COLUMNS) * CELL_HEIGHT
}

/**
 * One shared axis: both communes' children grow up from it, their older
 * residents down. The scale and the cell stay the same across the chart.
 */
function GenerationsChart() {
  const id = useId()
  const axis = height('children') + AXIS_GAP
  const width = HALF_WIDTH * 2
  return (
    <svg viewBox={`0 0 ${width} ${axis + AXIS_GAP + height('older')}`} className="block w-full">
      <defs>
        {AGES.map((age) => (
          <g key={age} id={`${id}-${age}`}>
            <Silhouette age={age} />
          </g>
        ))}
      </defs>
      <path d={`M0 ${axis}H${width}`} className="stroke-muted-foreground" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {PLACES.map((place, index) => (
        <g key={place} transform={`translate(${index * HALF_WIDTH + CELL_WIDTH / 2}, 0)`}>
          {AGES.map((age) => (
            <g key={age} className={COLOURS[age]}>
              {Array.from({ length: marks(place, age) }, (_, i) => {
                const row = Math.floor(i / COLUMNS)
                const y = age === 'children' ? axis - AXIS_GAP - (row + 1) * CELL_HEIGHT : axis + AXIS_GAP + row * CELL_HEIGHT
                return <use key={i} href={`#${id}-${age}`} x={(i % COLUMNS) * CELL_WIDTH} y={y} />
              })}
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}

/** How many more of an age group one commune has, and which one; a tie would leave the sentence nothing to say. */
function comparison(age: Age): { readonly gap: string; readonly place: string } {
  const difference = PAIR.avramIancu[age].value - PAIR.salciua[age].value
  if (difference === 0) throw new Error(`The two communes now have as many people in ${age}`)
  return { gap: count(Math.abs(difference)), place: difference > 0 ? NAMES.avramIancu : NAMES.salciua }
}

function Counts({ age }: { readonly age: Age }) {
  return (
    <div className={`relative my-3 grid grid-cols-2 items-center ${COLOURS[age]}`}>
      <p className="absolute left-1/2 w-1/4 -translate-x-1/2 text-sm leading-4 font-semibold text-balance text-foreground">{LABELS[age]}</p>
      {PLACES.map((place) => (
        <p key={place} className={`text-3xl font-semibold tracking-tight tabular-nums ${STUDY_DISPLAY}`}>
          {count(PAIR[place][age].value)}
        </p>
      ))}
    </div>
  )
}

function CensusComparison() {
  if (PAIR.avramIancu.residents.value !== PAIR.salciua.residents.value) {
    throw new Error('The census figures no longer support the equal-population comparison')
  }
  return (
    <div className="relative grid grid-cols-2">
      {PLACES.map((place) => (
        <div key={place}>
          <p className={`text-lg font-semibold tracking-tight ${STUDY_DISPLAY}`}>{NAMES[place]}</p>
          <p className={`mt-1 text-4xl font-bold tracking-tight tabular-nums ${STUDY_DISPLAY}`}>{count(PAIR[place].residents.value)}</p>
          <p className="text-sm text-muted-foreground">de rezidenți</p>
        </div>
      ))}
      <span className="absolute inset-0 flex items-center justify-center text-3xl font-semibold text-muted-foreground">=</span>
    </div>
  )
}

const AGE_BASIS = 'Populația după domiciliu la 1 ianuarie 2026'

function tableRows(): readonly (readonly string[])[] {
  return [
    ['Rezidenți la recensământul din 2021', ...PLACES.map((place) => count(PAIR[place].residents.value)), 'Același număr'],
    ...AGES.map((age) => {
      const { gap, place } = comparison(age)
      return [`${LABELS[age]}, după domiciliu la 1 ianuarie 2026`, ...PLACES.map((key) => count(PAIR[key][age].value)), `${gap} în plus în ${place}`]
    }),
  ]
}

function GenerationsPlate() {
  const children = comparison('children')
  const older = comparison('older')
  return (
    <FindingPlate
      title="La recensământul din 2021, două comune din Alba aveau exact aceeași populație."
      source="Surse — INS, Recensământul Populației și Locuințelor 2021 și seria POP107D. Vârstele sunt raportate după adresa din acte, care poate fi diferită de locul în care trăiește persoana."
      table={{ caption: 'Sălciua și Avram Iancu, județul Alba', columns: ['Indicator', ...PLACES.map((place) => NAMES[place]), 'Diferență'], rows: tableRows() }}
    >
      <div className="mx-auto max-w-2xl text-center" aria-hidden="true">
        <CensusComparison />
        <p className={`mt-5 pt-4 text-balance ${STUDY_RULE.quiet} ${STUDY_ARTICLE_TYPE.label}`}>{AGE_BASIS}</p>
        <Counts age="children" />
        <GenerationsChart />
        <Counts age="older" />
        <p className="text-sm text-balance text-muted-foreground">Fiecare siluetă reprezintă două persoane.</p>
        <p className="mt-4 text-base font-semibold text-balance">
          În {children.place} erau cu {children.gap} mai mulți copii, iar în {older.place} cu {older.gap} mai mulți vârstnici.
        </p>
      </div>
    </FindingPlate>
  )
}

function Generations() {
  // Keep the visually hidden table inside the figure's width on phones.
  return (
    <div className="relative overflow-hidden">
      <GenerationsPlate />
    </div>
  )
}

export const prototype = {
  title: 'Două comune din Alba',
  variants: { people: { title: 'Generații', component: Generations } },
} satisfies PrototypeDefinition
