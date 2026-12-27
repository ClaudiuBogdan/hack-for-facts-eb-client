import csv from '@/assets/data/uat-cui-map.csv?raw'
import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'

const CITY_HALLS: ReadonlySet<string> = new Set(csv.split('\n').slice(1).map((line) => line.split(',')[0]!.trim()).filter(Boolean))

/** Whether the campaign has pages for this CUI, in any spelling the site reads: the table its city halls' list is made from. */
export function isCampaignCityHall(cui: string): boolean {
  const canonical = canonicalEntityCui(cui)
  return canonical !== null && CITY_HALLS.has(canonical)
}
