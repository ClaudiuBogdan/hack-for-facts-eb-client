import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import type { Column } from './kit/columns'
import { FOOT, GROUNDS } from './kit/kit'
import { ColumnsCard, type Statement } from './kit/statement'
import { BOX, SIGNS } from './section-signs'

/**
 * The company card's words and numbers, finished (`adapters/company.ts`): what the open company page shows and nothing more. It answers
 * one question: how large is this firm, and does it grow? A loss, or a first year, is for the page to explain.
 */
export type CompanyShareModel = Statement & {
  /** The turnover by year, the figure's own last; empty when there is one year only. */
  readonly columns: readonly Column[]
}

export function renderCompanyShare({ data, locale, assets }: { readonly data: CompanyShareModel; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const sign = <g transform={`translate(0 ${FOOT - (BOX.top + BOX.height)})`}>{SIGNS.companies(GROUNDS.companies.tone)}</g>
  return <ColumnsCard ground="companies" sign={sign} statement={data} columns={data.columns} locale={locale} assets={assets} />
}
