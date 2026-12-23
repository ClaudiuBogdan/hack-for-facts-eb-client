import { useEffect, useRef } from 'react'
import { RevealStyles, useRevealOnView, type ArrivalPasses } from '@/components/landing-skin/reveal'
import { prepareCountUp, SmearFilters, stopCounting } from '@/features/landing/components/count-up'
import { SantaCases } from './santa-cases'
import { SantaContracts } from './santa-contracts'
import { SantaFinale } from './santa-finale'
import { SantaFigures, SantaHero } from './santa-hero'
import { SantaProfit } from './santa-profit'
import { SantaStaff } from './santa-staff'
import { SantaStyles } from './santa-styles'

const ARRIVAL: ArrivalPasses = { read: prepareCountUp }

/**
 * The Christmas campaign's page: the profile of a company that does not exist,
 * told as the promo film tells it, each band leading to where the platform has
 * the same about real ones.
 */
export function SantaPage() {
  const rootRef = useRef<HTMLDivElement>(null)
  useRevealOnView(rootRef, ARRIVAL)
  useEffect(() => stopCounting, [])
  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <RevealStyles />
      <SantaStyles />
      <SmearFilters />
      <SantaHero />
      <SantaFigures />
      <SantaStaff />
      <SantaProfit />
      <SantaContracts />
      <SantaCases />
      <SantaFinale />
    </div>
  )
}
