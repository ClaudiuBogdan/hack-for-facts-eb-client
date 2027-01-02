import { t } from '@lingui/core/macro'

interface Shortcut {
  /** In capitals, as the catalogue has it. */
  readonly code: string
  readonly title: string
  readonly note: string
}

interface Topic {
  readonly label: string
  /** Each one is searched for as it is printed. */
  readonly subjects: readonly string[]
}

/** Datasets for frequent questions. Functions, not constants: `t` reads the active locale. */
export const shortcuts = (): readonly Shortcut[] => [
  { code: 'TEC00118', title: t`Rata inflației`, note: t`Prețurile de consum, variația anuală` },
  { code: 'NAMA_10_GDP', title: t`Produsul intern brut`, note: t`Producție, cheltuieli și venituri, pe an` },
  { code: 'UNE_RT_M', title: t`Șomajul, lună de lună`, note: t`După sex și vârstă` },
  { code: 'DEMO_PJAN', title: t`Populația la 1 ianuarie`, note: t`După vârstă și sex` },
  { code: 'DEMO_MLEXPEC', title: t`Speranța de viață`, note: t`După vârstă și sex` },
  { code: 'TPS00103', title: t`Cheltuieli cu pensiile`, note: t`Ca procent din PIB` },
  { code: 'PRC_HRI_DWE_M', title: t`Prețul chiriilor`, note: t`Indice lunar, după tipul locuinței` },
  { code: 'GOV_10A_TAXAG', title: t`Taxe și impozite`, note: t`Din conturile naționale` },
  { code: 'HLTH_SHA11_HP', title: t`Cheltuieli de sănătate`, note: t`După furnizorul de servicii` },
]

/** Subjects the search knows in Romanian. The published catalogue cannot be filtered by topic, only searched. */
export const topics = (): readonly Topic[] => [
  { label: t`Economie`, subjects: [t`PIB`, t`export`, t`industrie`] },
  { label: t`Bani publici`, subjects: [t`datorie publică`, t`taxe`, t`deficit`] },
  { label: t`Muncă și venituri`, subjects: [t`șomaj`, t`venit mediu`, t`pensii`] },
  { label: t`Populație`, subjects: [t`migrație`, t`speranța de viață`, t`sărăcie`] },
  { label: t`Sănătate și educație`, subjects: [t`spitale`, t`medici`, t`educație`] },
  { label: t`Mediu și teritoriu`, subjects: [t`emisii`, t`deșeuri`, t`agricultură`, t`transport`] },
]
