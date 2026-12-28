import { createLazyFileRoute } from '@tanstack/react-router'
import { AuditReportsPage } from '@/features/court-audits/components/audit-reports-page'

export const Route = createLazyFileRoute('/audit-reports')({
  component: AuditReportsRoute,
})

function AuditReportsRoute() {
  const navigate = Route.useNavigate()
  const { locale } = Route.useRouteContext()
  return (
    <AuditReportsPage
      search={Route.useSearch()}
      locale={locale}
      serverFailed={Route.useLoaderData().failed}
      onChange={patch => void navigate({
        search: previous => ({ ...previous, ...patch }),
        resetScroll: patch.page !== undefined,
      })}
    />
  )
}
