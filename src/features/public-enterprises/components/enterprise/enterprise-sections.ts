import { t } from '@lingui/core/macro'
import { ChartColumn, Landmark, ListChecks, Network, ShoppingCart, UsersRound, type LucideIcon } from 'lucide-react'

export type EnterpriseSectionId = 'afacerea' | 'bani-publici' | 'achizitii' | 'conducere' | 'control' | 'surse'

export type EnterpriseSection = { readonly id: EnterpriseSectionId; readonly label: () => string; readonly icon: LucideIcon }

/** The enterprise page's bands, from the big picture down to the detail (owner, 3 December 2026). */
export const ENTERPRISE_SECTIONS: readonly EnterpriseSection[] = [
  { id: 'afacerea', label: () => t`Afacerea`, icon: ChartColumn },
  { id: 'bani-publici', label: () => t`Bani publici`, icon: Landmark },
  { id: 'achizitii', label: () => t`Achiziții`, icon: ShoppingCart },
  { id: 'conducere', label: () => t`Conducere`, icon: UsersRound },
  { id: 'control', label: () => t`Control`, icon: Network },
  { id: 'surse', label: () => t`Surse`, icon: ListChecks },
]

/** The bands this enterprise shows: no business or received-money band without a company record, no control band without an authority. */
export function enterpriseSections({ hasCompany, hasControl }: { readonly hasCompany: boolean; readonly hasControl: boolean }): readonly EnterpriseSectionId[] {
  return ENTERPRISE_SECTIONS.map((section) => section.id).filter((id) => ((id !== 'afacerea' && id !== 'bani-publici') || hasCompany) && (id !== 'control' || hasControl))
}
