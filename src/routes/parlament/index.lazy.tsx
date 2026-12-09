import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentHubContent } from '@/features/parliament/components/parliament-hub-page'
import { ParliamentShell } from '@/features/parliament/components/parliament-shell'

export const Route = createLazyFileRoute('/parlament/')({
  component: ParliamentRoutePage,
})

function ParliamentRoutePage() {
  return (
    <ParliamentShell activeTab="hub">
      <ParliamentHubContent />
    </ParliamentShell>
  )
}
