import { Outlet, useLocation } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useParliamentMember } from '../hooks/use-parliament-data'
import { resolveMemberDetailActiveTab } from '../lib/member-detail-nav'
import { MemberProfileLayout } from './member-profile-layout'
import { MemberProfileSkeleton } from './member-profile-skeleton'
import { ParliamentLoadErrorPage } from './parliament-load-error-page'
import { ParliamentNotFoundPage } from './parliament-not-found-page'

type Props = {
  readonly memberId: string
}

/** Shared shell for member profile nested routes — renders child tab content via Outlet. */
export function MemberProfileRouteLayout({ memberId }: Props) {
  const { pathname } = useLocation()
  const activeTab = resolveMemberDetailActiveTab(pathname)
  const { data: member, isPending, isError, refetch } = useParliamentMember(memberId)

  if (isPending) {
    return <MemberProfileSkeleton memberId={memberId} activeTab={activeTab} />
  }

  // The live blocker this sweep started from: an ancillary DB failure nulled the
  // member and this layout rendered "parlamentarul nu a fost găsit" for a sitting
  // senator. The server root no longer fans out, and a transport failure now
  // reads as what it is.
  if (isError) {
    return (
      <ParliamentLoadErrorPage
        wayBack="grupuri"
        breadcrumbLabel={t`Profil indisponibil`}
        title={t`Profilul parlamentarului nu a putut fi încărcat`}
        description={t`Serviciul de date nu a răspuns. Parlamentarul poate exista — reîncearcă în câteva momente.`}
        onRetry={() => void refetch()}
      />
    )
  }

  if (!member) {
    return <MemberNotFoundPage />
  }

  return (
    <MemberProfileLayout member={member} activeTab={activeTab}>
      <Outlet />
    </MemberProfileLayout>
  )
}

/** A member the API does not have: the page's own view, and the route's not-found view (a real 404 on the server). */
export function MemberNotFoundPage() {
  return (
    <ParliamentNotFoundPage
      wayBack="grupuri"
      breadcrumbLabel={t`Parlamentar negăsit`}
      title={t`Parlamentarul nu a fost găsit`}
      description={t`Nu am găsit profilul parlamentarului cerut. Verifică linkul sau revino la lista de membri.`}
      actions={[
        {
          label: t`Lista membrilor`,
          to: '/parlament/grupuri',
          variant: 'primary',
        },
        {
          label: t`Prezentare Parlament`,
          to: '/parlament',
          variant: 'secondary',
        },
      ]}
    />
  )
}
