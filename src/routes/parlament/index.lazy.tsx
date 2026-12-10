import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentMainPage } from '@/features/parliament/components/parliament-main-page'

export const Route = createLazyFileRoute('/parlament/')({
  component: ParliamentMainPage,
})
