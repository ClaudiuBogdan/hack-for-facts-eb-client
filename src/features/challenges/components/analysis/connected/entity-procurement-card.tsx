import { t } from '@lingui/core/macro'

import { TooltipProvider } from '@/components/ui/tooltip'
import { SupplierRankRows } from '@/features/procurement/components/buyer/buyer-rows'
import type { BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { awardsNote, changeText } from '@/features/procurement/lib/buyer-text'
import { countText, directPurchasesCount, moneyFigure, monthText } from '@/features/procurement/lib/home-format'
import { periodYear } from '@/features/procurement/lib/profile-period'
import { periodBeforeText } from '@/features/procurement/lib/profile-period-text'
import type { Fact } from './entity-connected-format'
import { CardFigures, ConnectedCard, QuietValue } from './entity-connected-parts'

const SUPPLIERS_ON_CARD = 3

/**
 * The main view's „Achiziții publice" card, first of the connected cards (owner, 6 Dec 2026, variant B): the page
 * year's direct purchases, contract awards and suppliers, the first three direct-purchase suppliers, and the way to the
 * procurement view. The year in the chip is the profile's own, so a figure is never shown under another year's label.
 */
export function ProcurementCard({ profile, onOpen }: { readonly profile: BuyerProfile; readonly onOpen: () => void }) {
  const year = periodYear(profile.period)
  const cutoff = profile.cutoff.direct ? monthText(profile.cutoff.direct) : null
  const ranking = profile.directSuppliers
  return (
    <ConnectedCard
      id="entity-card-procurement"
      title={t`Achiziții publice`}
      chip={year === null ? null : String(year)}
      description={t`Ce a cumpărat instituția, după SEAP: achiziții directe și contracte atribuite.`}
      note={cutoff ? t`Datele SEAP până în ${cutoff}.` : null}
      action={t`Vezi achizițiile`}
      onAction={onOpen}
    >
      <CardFigures facts={procurementFacts(profile)} />
      {ranking && ranking.rows.length > 0 ? (
        <TooltipProvider delayDuration={0} disableHoverableContent>
          <div className="space-y-2" data-testid="procurement-card-suppliers">
            <p className="text-sm font-medium text-foreground">{t`Primii furnizori la achizițiile directe`}</p>
            <SupplierRankRows profile={profile} ranking={ranking} grain="direct" limit={SUPPLIERS_ON_CARD} />
          </div>
        </TooltipProvider>
      ) : null}
    </ConnectedCard>
  )
}

/** As the procurement view's figures: direct purchases by value, contract awards counted (their value is provisional). */
function procurementFacts(profile: BuyerProfile): readonly Fact[] {
  const change = profile.directPrev ? changeText(profile.direct.value, profile.directPrev.value) : null
  const directNote = [
    profile.direct.count ? directPurchasesCount(profile.direct.count) : null,
    change ? t`${change} față de ${periodBeforeText(profile.period)}` : null,
  ].filter((part): part is string => part !== null)
  const facts: Fact[] = [
    {
      key: 'direct',
      value: profile.direct.value !== null && (profile.direct.count ?? 0) > 0 ? `${moneyFigure(profile.direct.value)} lei` : <QuietValue>{t`niciuna`}</QuietValue>,
      label: t`achiziții directe`,
      note: directNote.length > 0 ? directNote.join(' · ') : undefined,
    },
    {
      key: 'awards',
      value: profile.awards.count === null ? <QuietValue>{t`nu pot fi citite`}</QuietValue> : countText(profile.awards.count),
      label: t`contracte atribuite`,
      note: profile.awards.count ? awardsNote(profile) : undefined,
    },
  ]
  if (profile.direct.suppliers) facts.push({ key: 'firms', value: countText(profile.direct.suppliers), label: t`furnizori`, note: t`la achizițiile directe` })
  return facts
}
