import { t } from '@lingui/core/macro'

import { TooltipProvider } from '@/components/ui/tooltip'
import { SupplierRankRows } from '@/features/procurement/components/buyer/buyer-rows'
import { OldPortalNote } from '@/features/procurement/components/profile/old-portal-note'
import type { BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { awardsNote, changeText, directFromText, frameworksCount } from '@/features/procurement/lib/buyer-text'
import { countText, directPurchasesCount, moneyFigure, monthText } from '@/features/procurement/lib/home-format'
import { periodYear } from '@/features/procurement/lib/profile-period'
import { periodBeforeText, periodText } from '@/features/procurement/lib/profile-period-text'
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
      {profile.direct.count ? <OldPortalNote from={profile.period.from} to={profile.period.through ?? String(profile.period.year)} /> : null}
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

/**
 * As the procurement view's figures (`FiguresCard`): direct purchases by value; for a year before 2018 a dash and when
 * they are published from; a confirmed zero as „0"; purchases with no value served left out, never „none". Contract
 * awards counted (their value is provisional), framework agreements named apart.
 */
function procurementFacts(profile: BuyerProfile): readonly Fact[] {
  const { direct, period } = profile
  const facts: Fact[] = []
  if (direct.value !== null && (direct.count ?? 0) > 0) {
    const change = profile.directPrev ? changeText(direct.value, profile.directPrev.value) : null
    const note = [direct.count ? directPurchasesCount(direct.count) : null, change ? t`${change} față de ${periodBeforeText(period)}` : null].filter((part): part is string => part !== null)
    facts.push({ key: 'direct', value: `${moneyFigure(direct.value)} lei`, label: t`achiziții directe`, note: note.join(' · ') || undefined })
  } else if (!profile.directPublished) {
    facts.push({ key: 'direct', value: '—', label: t`achiziții directe`, note: directFromText() })
  } else if (direct.count === 0) {
    facts.push({ key: 'direct', value: '0', label: t`achiziții directe`, note: t`niciuna în ${periodText(period)}` })
  }
  const frameworks = profile.frameworks ?? 0
  const awards = profile.awards.count
  facts.push({
    key: 'awards',
    value: awards === null ? <QuietValue>{t`nu pot fi citite`}</QuietValue> : countText(awards),
    label: t`contracte atribuite`,
    note: awards ? [awardsNote(profile), frameworks > 0 ? t`plus ${frameworksCount(frameworks)}` : null].filter(Boolean).join(' · ') : frameworks > 0 ? frameworksCount(frameworks) : undefined,
  })
  if (direct.suppliers) facts.push({ key: 'firms', value: countText(direct.suppliers), label: t`furnizori`, note: t`la achizițiile directe` })
  return facts
}
