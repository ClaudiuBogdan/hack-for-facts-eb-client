import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import type { Column } from './kit/columns'
import { FOOT, GROUNDS } from './kit/kit'
import { ColumnsCard, type Statement } from './kit/statement'
import { BOX, SIGNS } from './section-signs'

/**
 * The words and numbers of a public enterprise's card, finished (`adapters/enterprise.ts`). It answers two questions at once: how large is it,
 * and was anything left? A loss stands where a profit does, in the same words' size and colour: nobody is judged.
 */
export type EnterpriseShareModel = Statement & {
  readonly second: string
  /** The sales by year, the figure's own last; empty when there is one year only. */
  readonly columns: readonly Column[]
}

export function renderEnterpriseShare({ data, locale, assets }: { readonly data: EnterpriseShareModel; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const sign = <g transform={`translate(0 ${FOOT - (BOX.top + BOX.height)})`}>{SIGNS['public-enterprises'](GROUNDS.enterprises.tone)}</g>
  return <ColumnsCard ground="enterprises" sign={sign} statement={data} columns={data.columns} locale={locale} assets={assets} />
}
