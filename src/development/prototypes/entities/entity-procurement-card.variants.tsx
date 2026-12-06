import { t } from '@lingui/core/macro'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CardFigures, ConnectedCard, QuietValue } from '@/features/challenges/components/analysis/connected/entity-connected-parts'
import type { Fact } from '@/features/challenges/components/analysis/connected/entity-connected-format'
import { SupplierRankRows } from '@/features/procurement/components/buyer/buyer-rows'
import { useProcurementBuyer } from '@/features/procurement/hooks/use-procurement-buyer'
import { hasAnyRecord, type BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { awardsNote, changeText } from '@/features/procurement/lib/buyer-text'
import { countText, directPurchasesCount, moneyFigure, monthText } from '@/features/procurement/lib/home-format'
import { periodBeforeText } from '@/features/procurement/lib/profile-period-text'

/** `?cui=&year=`: any institution, any year; Sibiu's 2025 by default. */
function useChoice() {
  const search = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)
  return { cui: search.get('cui') ?? '4270740', year: Number(search.get('year') ?? 2025) }
}

function facts(profile: BuyerProfile): readonly Fact[] {
  const change = profile.directPrev ? changeText(profile.direct.value, profile.directPrev.value) : null
  const list: Fact[] = [
    {
      key: 'direct',
      value: profile.direct.value !== null && (profile.direct.count ?? 0) > 0 ? `${moneyFigure(profile.direct.value)} lei` : <QuietValue>{t`niciuna`}</QuietValue>,
      label: t`achiziții directe`,
      note: [profile.direct.count ? directPurchasesCount(profile.direct.count) : null, change ? t`${change} față de ${periodBeforeText(profile.period)}` : null].filter(Boolean).join(' · ') || undefined,
    },
    {
      key: 'awards',
      value: profile.awards.count === null ? <QuietValue>{t`nu pot fi citite`}</QuietValue> : countText(profile.awards.count),
      label: t`contracte atribuite`,
      note: profile.awards.count ? awardsNote(profile) : undefined,
    },
  ]
  if (profile.direct.suppliers) list.push({ key: 'firms', value: countText(profile.direct.suppliers), label: t`furnizori`, note: t`la achizițiile directe` })
  return list
}

function ProcurementCard({ withSuppliers }: { readonly withSuppliers: boolean }) {
  const { cui, year } = useChoice()
  const query = useProcurementBuyer(cui, year)
  if (query.isPending) return <p className="text-sm text-muted-foreground">Se citește…</p>
  if (query.isError || !query.data) return <p className="text-sm text-destructive">Nu s-a putut citi.</p>
  const profile = query.data
  if (!hasAnyRecord(profile)) return <p className="text-sm text-muted-foreground">Nicio achiziție: cardul nu apare.</p>
  const cutoff = profile.cutoff.direct ? monthText(profile.cutoff.direct) : null
  const ranking = profile.directSuppliers
  return (
    <TooltipProvider delayDuration={0}>
      <div className="mx-auto max-w-3xl">
        <ConnectedCard
          id="entity-card-procurement"
          title={t`Achiziții publice`}
          chip={String(year)}
          description={t`Ce a cumpărat instituția, după SEAP: achiziții directe și contracte atribuite.`}
          note={cutoff ? t`Datele SEAP până în ${cutoff}.` : null}
          action={t`Vezi achizițiile`}
          onAction={() => undefined}
        >
          <CardFigures facts={facts(profile)} />
          {withSuppliers && ranking && ranking.rows.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">{t`Primii furnizori la achizițiile directe`}</p>
              <SupplierRankRows profile={profile} ranking={ranking} grain="direct" limit={3} />
            </div>
          ) : null}
        </ConnectedCard>
      </div>
    </TooltipProvider>
  )
}

export function ProcurementCardFigures() {
  return <ProcurementCard withSuppliers={false} />
}

export function ProcurementCardSuppliers() {
  return <ProcurementCard withSuppliers />
}
