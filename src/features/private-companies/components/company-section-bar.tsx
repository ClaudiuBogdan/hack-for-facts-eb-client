import type { ReactNode } from 'react'
import { HomeSectionNav, HomeSectionNavPending } from '@/features/procurement/components/home/home-section-nav'
import type { HomeSection } from '@/features/procurement/lib/home-links'

/**
 * The companies pages' pinned bar is the hubs' shared one (`HomeSectionNav`, since 28 November 2026): each band
 * after its icon, the one being read underlined, the phone's list following it. These names stay so the hub and
 * the profile need no change.
 */
export type CompanyBarSection = HomeSection & { readonly icon: NonNullable<HomeSection['icon']> }

export function CompanySectionBar({ name, sections }: { readonly name: ReactNode; readonly sections: readonly CompanyBarSection[] }) {
  return <HomeSectionNav title={name} sections={sections} />
}

export function CompanySectionBarPending({ name, sections }: { readonly name: ReactNode; readonly sections: readonly CompanyBarSection[] }) {
  return <HomeSectionNavPending title={name} sections={sections} />
}
