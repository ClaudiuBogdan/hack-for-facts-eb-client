import { createLazyFileRoute, useRouter } from '@tanstack/react-router'
import { AuditReportsPage } from '@/features/court-audits/components/audit-reports-page'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The entry was made by typing in the audit reports' search. */
    auditSearchTyped?: boolean
  }
}

export const Route = createLazyFileRoute('/audit-reports')({
  component: AuditReportsRoute,
})

function AuditReportsRoute() {
  const navigate = Route.useNavigate()
  const router = useRouter()
  const { locale } = Route.useRouteContext()
  return (
    <AuditReportsPage
      search={Route.useSearch()}
      locale={locale}
      serverFailed={Route.useLoaderData().failed}
      onChange={patch => {
        const typed = patch.q !== undefined
        void navigate({
          search: previous => ({ ...previous, ...patch }),
          resetScroll: patch.page !== undefined,
          // Typing is one step back, not one for every pause in it: it replaces only an entry that typing made.
          replace: typed && router.state.location.state.auditSearchTyped === true,
          state: previous => ({ ...previous, auditSearchTyped: typed }),
        })
      }}
    />
  )
}
