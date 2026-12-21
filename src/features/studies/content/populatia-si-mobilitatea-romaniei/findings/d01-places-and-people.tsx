import { formatStudyCount } from '@/features/studies/lib/study-format'
import { D01_WORDS, d01TableRows } from './d01.data'
import { HALF } from './d01.half.data'
import { HalfPopulation } from './d01.half'
import { PlacesAndPeopleMorph } from './d01.morph'
import { FindingPlate } from './frame'


function Takeaway() {
  return (
    <p className="mb-6 max-w-2xl text-base leading-6 text-pretty text-muted-foreground">
      La recensământul din 2021, aproape patru din cinci orașe și comune aveau sub 5.000 de locuitori.
      În ele trăia doar o treime din populația țării.
    </p>
  )
}

export function Half() {
  return (
    <FindingPlate
      title={HALF.title}
      source="Recensământul din 2021. Am numărat comunele, orașele și municipiile. Bucureștiul apare o singură dată. Am deplasat unele cercuri ca să nu se suprapună. Atinge un cerc sau treci cu cursorul peste el pentru a vedea poziția inițială de pe harta ANCPI."
      sourceIds={HALF.sourceIds}
      table={{ caption: D01_WORDS.table.caption, columns: D01_WORDS.table.columns, rows: d01TableRows() }}
    >
      <Takeaway />
      <HalfPopulation />
    </FindingPlate>
  )
}

export function Comparison() {
  return (
    <FindingPlate
      title={HALF.title}
      source={`În total, ${formatStudyCount(HALF.allPlaces, 'ro')} de unități administrative și ${formatStudyCount(HALF.allPeople, 'ro')} locuitori. Orașele includ și municipiile. Bucureștiul apare o singură dată.`}
      sourceIds={HALF.sourceIds}
      table={{ caption: D01_WORDS.table.caption, columns: D01_WORDS.table.columns, rows: d01TableRows() }}
    >
      <Takeaway />
      <PlacesAndPeopleMorph comparison />
    </FindingPlate>
  )
}

export function Morph() {
  return (
    <FindingPlate
      title={D01_WORDS.title}
      source={D01_WORDS.source}
      table={{ caption: D01_WORDS.table.caption, columns: D01_WORDS.table.columns, rows: d01TableRows() }}
    >
      <PlacesAndPeopleMorph />
    </FindingPlate>
  )
}
