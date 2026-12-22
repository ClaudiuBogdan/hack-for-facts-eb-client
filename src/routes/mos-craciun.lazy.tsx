import { createLazyFileRoute } from '@tanstack/react-router'
import { SantaPage } from '@/features/campaigns/mos-craciun/components/santa-page'

export const Route = createLazyFileRoute('/mos-craciun')({ component: SantaPage })
