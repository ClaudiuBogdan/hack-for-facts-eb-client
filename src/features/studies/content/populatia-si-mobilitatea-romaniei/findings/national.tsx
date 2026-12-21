import type { ReactNode } from 'react'
import { findClaim } from '@/features/studies/components/use-study'
import { CLAIMS, SOURCES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { FindingPlate, type PlateTable } from './frame'

const names: Readonly<Record<string, string>> = {
  R11DATA: 'Dorin Spoaller, prelucrare RPL 2011 adaptată (CC BY 4.0)',
  FXB: 'MF / ANAF, execuția bugetelor locale',
  BALANCE: 'INS, bilanțul populației',
  SILC: 'Eurostat, EU-SILC',
  R101: 'INS, recensăminte, tabelul 1.01',
  POP107D: 'INS, POP107D',
  POP105A: 'INS, POP105A',
  POP311A: 'INS, POP311A',
  LOC104B: 'INS, LOC104B',
  FOM104D: 'INS, FOM104D',
  LAW: 'Legea 246/2022, anexa 1',
  R21: 'INS, recensământ 2021',
  R11: 'INS, recensământ 2011',
  ADM26: 'Ministerul Educației, repartizare 2026',
  FUA: 'Eurostat, FUA–LAU 2021',
  R516: 'INS, RPL 5.16',
  R519: 'INS, RPL 5.19',
  NOTE: 'Nota de fundamentare, p. 2',
  OSM: '© Contribuitorii OpenStreetMap, ODbL',
}

export function NationalFigure({
  title,
  intro,
  note,
  claims,
  table,
  children,
  interactive = false,
}: {
  readonly title: string
  readonly intro: ReactNode
  readonly note: ReactNode
  readonly claims: readonly string[]
  readonly table: PlateTable
  readonly interactive?: boolean
  readonly children: ReactNode
}) {
  const sources = new Set(claims.flatMap((id) => findClaim(CLAIMS, id).sourceIds))
  return (
    <FindingPlate
      title={title}
      table={table}
      source={
        <>
          <span className="block max-w-3xl text-sm leading-5 text-pretty">{note}</span>
          <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {Array.from(sources, (id) => {
              const source = SOURCES.find((entry) => entry.id === id)
              if (!source) throw new Error(`Missing study source ${id}`)
              return (
                <a
                  key={id}
                  href={source.url}
                  target="_blank"
                  rel="noopener"
                  className="underline decoration-border underline-offset-4 hover:decoration-foreground"
                >
                  {names[id] ?? source.title.ro}
                </a>
              )
            })}
          </span>
        </>
      }
    >
      <p className="mb-7 max-w-3xl text-base leading-6 text-pretty text-muted-foreground @2xl/figure:text-lg @2xl/figure:leading-7 [&_strong]:font-semibold [&_strong]:text-foreground">
        {intro}
      </p>
      <div aria-hidden={interactive ? undefined : true}>{children}</div>
    </FindingPlate>
  )
}
