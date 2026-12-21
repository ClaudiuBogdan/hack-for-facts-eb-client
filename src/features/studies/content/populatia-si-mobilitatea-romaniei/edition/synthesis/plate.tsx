import type { ReactNode } from 'react'
import { SOURCES } from '../..'
import { FindingPlate, type PlateTable } from '../../findings/frame'

const shortNames: Readonly<Record<string, string>> = {
  LAW: 'Legea 246/2022, anexa 1',
  R11: 'INS, recensământ 2011',
  R21: 'INS, recensământ 2021',
  NOTE: 'Nota de fundamentare, p. 2',
  FXB: 'MF / ANAF, execuție bugetară',
}
const extra: Record<string, [string, string]> = {
  GISCO: ['Eurostat GISCO, spitale (CSV)', 'https://gisco-services.ec.europa.eu/pub/healthcare/2023/csv/RO.csv'],
  MS: ['Ministerul Sănătății', 'https://www.ms.ro/ro/unitati-sanitare/'],
  BORDERS: [
    'Limite ANCPI, geo-spatial.org (Parquet)',
    'https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_polygon.parquet',
  ],
  DECREE_1989: [
    'Decretul-lege nr. 1/1989, pct. 9',
    'https://ro.wikisource.org/wiki/Pagin%C4%83%3AMonitorul_Oficial_al_Rom%C3%A2niei._Partea_I_1989-12-27%2C_nr._4.pdf/1',
  ],
  CIDE: ['Academia Română, tabelul 33', 'https://www.cide.ro/Caiet%20de%20lucru%201%20-%20Dezvoltarea%20generala.pdf#page=134'],
  FC: ['Funky Citizens, scenariul demografic', 'https://funky.ong/reforma-administrativa/raportul-scenariului-i-demografic/'],
  SCL103D: ['INS, SCL103D', 'http://statistici.insse.ro/tempoins/index.jsp?ind=SCL103D&lang=ro&page=tempo3'],
}
function sourceLink(key: string) {
  const ref = SOURCES.find((r) => r.id === key)
  const [name, href] = extra[key] ?? [ref?.original?.label ?? ref?.title.ro, ref?.original?.url ?? ref?.url]
  if (!href || !name) throw new Error('Missing synthesis source ' + key)
  return (
    <a key={key} href={href} title={name} target="_blank" rel="noopener noreferrer">
      {shortNames[key] ?? name}
    </a>
  )
}
export function Plate({
  title,
  intro,
  children,
  note,
  sources,
  columns,
  rows,
}: {
  readonly title: string
  readonly intro?: ReactNode
  readonly children: ReactNode
  readonly note: ReactNode
  readonly sources: readonly string[]
  readonly columns: PlateTable['columns']
  readonly rows: PlateTable['rows']
}) {
  return (
    <FindingPlate
      title={title}
      table={{
        caption: title,
        columns,
        rows,
      }}
      source={
        <>
          <span className="block max-w-3xl text-sm leading-5">{note}</span>
          <span className="mt-1 flex flex-wrap gap-x-3.5 gap-y-0.5 text-[13px] [&_a]:underline [&_a]:decoration-border [&_a]:underline-offset-3 [&_a:hover]:text-primary [&_a:hover]:decoration-current">
            {sources.map(sourceLink)}
          </span>
        </>
      }
    >
      {intro && (
        <p className="mb-7 max-w-[77ch] text-[clamp(16px,1.7cqw,19px)] leading-[1.52] text-pretty text-muted-foreground [&_strong]:text-foreground">
          {intro}
        </p>
      )}
      {children}
    </FindingPlate>
  )
}

export function Choice({
  options,
  active,
  set,
  label,
}: {
  readonly options: readonly (string | { readonly text: string; readonly icon: ReactNode })[]
  readonly active: number
  readonly set: (index: number) => void
  readonly label: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full items-stretch gap-4 border-b border-border text-sm font-medium sm:gap-6"
    >
      {options.map((option, i) => {
        const { text, icon } = typeof option === 'string' ? { text: option, icon: null } : option
        return (
          <button
            type="button"
            key={text}
            onClick={() => set(i)}
            aria-pressed={i === active}
            className="-mb-px inline-flex min-h-11 items-center justify-center gap-1.5 border-b-2 border-transparent px-0.5 py-2 leading-5 text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary motion-safe:transition-colors sm:gap-2"
          >
            {icon}
            {text}
          </button>
        )
      })}
    </div>
  )
}
