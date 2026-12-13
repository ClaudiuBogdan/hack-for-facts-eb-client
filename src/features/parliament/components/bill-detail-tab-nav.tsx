import { useLingui } from '@lingui/react/macro'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { BILL_DETAIL_NAV_ITEMS, type BillDetailTab } from '../lib/bill-detail-nav'
import {
  billDetailTabActiveClassName,
  billDetailTabInactiveClassName,
  billDetailTabLinkClassName,
} from '../lib/bill-detail-theme'

type Props = {
  readonly billId: string
  readonly activeTab: BillDetailTab
}

/** Horizontal tab navigation for bill detail sub-routes */
export function BillDetailTabNav({ billId, activeTab }: Props) {
  const { i18n } = useLingui()
  return (
    <nav
      aria-label={t`Secțiuni proiect de lege`}
      className="flex min-w-0 items-end gap-1 overflow-x-auto border-b border-parliament-border px-4 hide-scrollbar sm:px-6 lg:px-8"
    >
      {BILL_DETAIL_NAV_ITEMS.map((item) => {
        const isActive = activeTab === item.id

        return (
          <Link
            key={item.id}
            to={item.to}
            search={parliamentSiteKeys as never}
            params={{ billId }}
            activeOptions={{ exact: item.id === 'detalii' }}
            className={cn(
              billDetailTabLinkClassName,
              'relative',
              isActive ? billDetailTabActiveClassName : billDetailTabInactiveClassName,
            )}
            aria-current={isActive ? 'page' : undefined}
          >
            {i18n._(item.label)}
            <span
              className={cn(
                'absolute bottom-0 left-0 right-0 h-[3px] bg-parliament-link transition-opacity',
                isActive ? 'opacity-100' : 'opacity-0',
              )}
              aria-hidden
            />
          </Link>
        )
      })}
    </nav>
  )
}
