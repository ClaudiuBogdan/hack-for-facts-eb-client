import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { floorDayText } from '@/features/procurement/lib/floor-day-text'
import { HUB_CAPTION_CLASS, HubLoadError } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { fetchCompanyPnrrContracts } from '../../api/company-pnrr-contracts'
import { count, dateText, moneyText } from '../../lib/company-profile-format'
import { contractRoleText } from '../../lib/company-profile-text'

const SHOWN = 5
const TITLE_ID = 'company-pnrr-contracts-title'
const STALE_TIME = 60 * 60 * 1000

/**
 * The contracts of PNRR beneficiaries that name the company, at the end of the public-money band. Each value is the
 * whole contract's, whatever the company's part in it: nothing is added up, here or in the sums above. Read in the
 * browser, only for a company whose page is open; a company in no such contract has no list.
 */
export function CompanyPnrrContracts({ cui, enabled }: { readonly cui: string; readonly enabled: boolean }) {
  const [open, setOpen] = useState(false)
  const { data, isError, refetch } = useQuery({
    queryKey: ['company-pnrr-contracts', cui],
    queryFn: ({ signal }) => fetchCompanyPnrrContracts(cui, signal),
    enabled,
    staleTime: STALE_TIME,
  })
  if (!enabled || (!data && !isError) || data?.nodes.length === 0) return null
  const heading = (
    <h3 id={TITLE_ID} className={cn(HUB_CAPTION_CLASS, 'text-base')}>
      <Trans>Contracte cu beneficiari PNRR</Trans>
    </h3>
  )
  if (!data) {
    return (
      <section aria-labelledby={TITLE_ID} className="mt-14">
        {heading}
        <div className="mt-4">
          <HubLoadError onRetry={() => void refetch()} />
        </div>
      </section>
    )
  }
  const { nodes: contracts, totalCount: total, capturedAt } = data
  return (
    <section aria-labelledby={TITLE_ID} className="mt-14">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        {heading}
        <p className="text-xs text-muted-foreground">
          <Trans>Valoarea întregului contract, declarată de cumpărător</Trans>
        </p>
      </div>
      <ol className="mt-4 divide-y divide-border/70 border-y border-border/70">
        {(open ? contracts : contracts.slice(0, SHOWN)).map((contract) => (
          <li key={contract.contractorKey} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-3">
            <span className="min-w-0">
              <MonoLabel className="block text-muted-foreground">{contract.signedAt ? dateText(contract.signedAt) : t`fără dată`}</MonoLabel>
              <span className="mt-1.5 block text-sm text-foreground wrap-anywhere">{contract.beneficiaryName ?? t`Cumpărător fără nume publicat`}</span>
              <span className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-xs text-muted-foreground">
                {contractRoleText(contract)}
                {contract.projectKey ? (
                  <Link
                    to="/pnrr/proiecte/$projectKey"
                    params={{ projectKey: contract.projectKey }}
                    aria-label={t`Proiectul PNRR al cumpărătorului, ${contract.beneficiaryName ?? t`fără nume publicat`}`}
                    className="inline-flex min-h-9 items-center font-medium text-foreground underline underline-offset-4 hover:text-primary sm:min-h-0"
                  >
                    <Trans>Proiectul PNRR al cumpărătorului</Trans>
                  </Link>
                ) : null}
              </span>
            </span>
            {/* Said on every row: beside a subcontractor's part a bare amount would read as its share. */}
            <span className="self-center text-right">
              <span className="block text-sm font-semibold tabular-nums text-foreground">{contract.fullContractValue === null ? '—' : moneyText(contract.fullContractValue)}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                <Trans>tot contractul</Trans>
              </span>
            </span>
          </li>
        ))}
      </ol>
      {contracts.length > SHOWN ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 sm:min-h-9"
        >
          {open ? t`Arată mai puține` : t`Arată toate cele ${count(contracts.length)}`}
        </button>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        {[
          total > contracts.length ? t`Sunt aici cele mai noi ${count(contracts.length)} din ${count(total)}.` : null,
          capturedAt ? t`Date din ${floorDayText(capturedAt)}, de pe platforma proiecte.pnrr.gov.ro.` : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
    </section>
  )
}
