import type { ReactNode } from 'react'
import type { ParliamentBillDetail } from '@/schemas/parliament'
import { cn } from '@/lib/utils'
import type { BillDetailTab } from '../lib/bill-detail-nav'
import {
  BILL_DETAIL_SURFACE,
  billDetailCardClassName,
  billDetailPageContainerClassName,
} from '../lib/bill-detail-theme'
import { BillDetailHero } from './bill-detail-hero'
import { BillDetailTabNav } from './bill-detail-tab-nav'
import { ParliamentToTopButton } from './parliament-to-top-button'
import { ParliamentRecordWayBack } from './parliament-way-back-line'

type Props = {
  readonly bill: ParliamentBillDetail
  readonly activeTab: BillDetailTab
  readonly children: ReactNode
}

/**
 * Full shell for bill detail pages: the way back (owner, 9 Dec 2026: „Acasă / Parlament / Proiecte / <number>" in
 * place of the dark header), the hero with the bill's title as the page's one h1, then the tabs. The originating
 * chamber, the header's badge, is in the hero („Inițiat în …").
 */
export function BillProfileLayout({ bill, activeTab, children }: Props) {
  return (
    <div className="min-h-screen" style={{ backgroundColor: BILL_DETAIL_SURFACE }}>
      <ParliamentRecordWayBack container={billDetailPageContainerClassName} section="proiecte" record={bill.number} />
      <BillDetailHero bill={bill} />

      <div className={cn(billDetailPageContainerClassName, 'pb-10 pt-6')}>
        <div className={billDetailCardClassName}>
          <BillDetailTabNav billId={bill.billId} activeTab={activeTab} />
          <div className="px-4 py-8 sm:px-6 lg:px-8">{children}</div>
        </div>
      </div>
      <ParliamentToTopButton />
    </div>
  )
}
