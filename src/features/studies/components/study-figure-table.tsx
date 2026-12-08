import { Trans } from '@lingui/react/macro'
import type { StudyFigureDefinition } from '../registry/study-figure-types'
import { localized } from '../registry/study-types'
import { useStudy } from './use-study'

/**
 * A figure's data as a table, closed until asked for: the accessible
 * alternative to the drawing and the same rows a download carries. The
 * `<details>` works without script; the table scrolls inside itself on a
 * narrow screen, never the page.
 */
export function StudyFigureTable({ figure, className = '' }: { readonly figure: StudyFigureDefinition; readonly className?: string }) {
  const { locale } = useStudy()
  return (
    <details className={`group/table ${className}`}>
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-block w-3 text-muted-foreground transition-transform group-open/table:rotate-90">
          ›
        </span>
        <span className="underline decoration-border decoration-1 underline-offset-4 group-hover/table:decoration-foreground">
          <Trans>Vezi datele ca tabel</Trans>
        </span>
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[30rem] border-t border-foreground text-left text-sm tabular-nums">
          <caption className="sr-only">{localized(figure.table.caption, locale)}</caption>
          <thead>
            <tr>
              {figure.table.columns.map((column) => (
                <th key={column.ro} scope="col" className="border-b py-2 pr-4 align-bottom text-xs font-medium text-muted-foreground">
                  {localized(column, locale)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {figure.table.rows(locale).map((row) => (
              <tr key={row.join('|')}>
                {row.map((cell, index) =>
                  index === 0 ? (
                    <th key={`${index}-${cell}`} scope="row" className="border-b py-2 pr-4 font-medium">
                      {cell}
                    </th>
                  ) : (
                    <td key={`${index}-${cell}`} className="border-b py-2 pr-4">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
