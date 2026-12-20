import { number, type changeCell } from './national-values'
import { FigureFooter } from './figure-footer'
import { useContext, useId, type ReactNode } from 'react'
import { StudySourceList } from '@/features/studies/components/study-source-list'
import { CLAIMS, SOURCES, STUDY } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { StudyProvider } from '@/features/studies/components/study-context'
import { STUDY_ARTICLE_LAYOUT, STUDY_ARTICLE_TYPE, STUDY_RULE } from '@/features/studies/components/study-theme'

/** The real study record, claim ledger and sources, as the article page provides them. */
export function FindingStudy({ children }: { readonly children: ReactNode }) {
  return <StudyProvider value={{ study: STUDY, claims: CLAIMS, sources: SOURCES, locale: 'ro' }}>{children}</StudyProvider>
}

type TableCell = string | number | ReturnType<typeof changeCell>

export interface PlateTable {
  readonly caption: string
  readonly columns: readonly string[]
  readonly rows: readonly (readonly TableCell[])[]
}

function cellLabel(cell: TableCell) {
  if (typeof cell === 'number') return number(cell)
  return typeof cell === 'string' ? cell : cell.label
}

function FigureTable({ table }: { readonly table: PlateTable }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums [&_tr]:border-t [&_th]:py-3 [&_th]:pr-6 [&_td]:pr-6">
        <caption className="sr-only">{table.caption}</caption>
        <thead>
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={cellLabel(row[0])}>
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row">
                    {cellLabel(cell)}
                  </th>
                ) : (
                  <td key={index} data-trend={typeof cell === 'object' ? cell.trend : undefined}>
                    {cellLabel(cell)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function FindingPlate({
  title,
  source,
  sourceIds,
  table,
  children,
}: {
  readonly title: string
  readonly source: ReactNode
  readonly sourceIds?: readonly string[]
  readonly table: PlateTable
  readonly children: ReactNode
}) {
  const heading = useId()
  const footer = useContext(FigureFooter)
  return (
    <FindingStudy>
      <div className={STUDY_ARTICLE_LAYOUT.root}>
        <div className={footer ? 'w-full' : STUDY_ARTICLE_LAYOUT.page}>
          <figure aria-labelledby={heading} className={footer ? 'm-0' : `my-10 max-w-5xl ${STUDY_RULE.strong} pt-6 @4xl/article:pt-8`}>
            <div className="@container/figure min-w-0">
              <h3
                id={heading}
                className={
                  footer
                    ? 'max-w-[34em] text-[clamp(25px,3.05cqw,36px)] leading-[1.13] font-[645] tracking-[-0.033em] text-balance'
                    : `${STUDY_ARTICLE_LAYOUT.measure} ${STUDY_ARTICLE_TYPE.figureTitle}`
                }
              >
                {title}
              </h3>
              <div className={footer ? 'mt-5' : 'mt-8'}>{children}</div>
              {footer ? (
                footer.related
              ) : (
                <details className="mt-5">
                  <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">Vezi datele</summary>
                  <FigureTable table={table} />
                </details>
              )}
              <p
                className={
                  footer ? 'mt-4 text-sm leading-5 text-pretty text-muted-foreground' : 'mt-8 text-xs leading-5 text-muted-foreground'
                }
              >
                {source}
              </p>
              {sourceIds ? <StudySourceList sourceIds={sourceIds} className="mt-3" /> : null}
              {footer?.links(<FigureTable table={table} />)}
            </div>
          </figure>
        </div>
      </div>
    </FindingStudy>
  )
}
