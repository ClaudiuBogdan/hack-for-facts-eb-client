import { createLazyFileRoute } from '@tanstack/react-router'
import { ProposalPage } from '@/features/national-budget/proposal/proposal-page'

export const Route = createLazyFileRoute('/national-budget/2027/proiect')({
  component: ProposalPage,
})
