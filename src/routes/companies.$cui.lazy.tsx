import { createLazyFileRoute } from '@tanstack/react-router'
import { isAnafSecondaryLinksEnabled } from '@/config/env'
import { AnafEvidencePage } from '@/features/private-companies/components/profile/anaf-secondary'
import { isSeedCurrent } from '@/features/procurement/lib/disclosure-seed'
import { CompanyProfilePage } from '@/features/private-companies/components/profile/company-profile-page'
import {
  CompanyProfileError,
  CompanyProfileNotFound,
  CompanyProfileSkeleton,
} from '@/features/private-companies/components/profile/company-profile-states'
import { useCompanyPageProfile } from '@/features/private-companies/hooks/use-private-company-profile'
import { buildPrivateCompanyNeutralTitle } from '@/features/private-companies/seo/private-company-seo'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import type { PrivateCompanyRouteLoaderData } from './companies.$cui'

export const Route = createLazyFileRoute('/companies/$cui')({
  component: PrivateCompanyRoutePage,
})

function PrivateCompanyRoutePage() {
  const { cui } = Route.useParams()
  const search = Route.useSearch()
  const loaderData = Route.useLoaderData() as
    | PrivateCompanyRouteLoaderData
    | undefined
  const companyCui = loaderData?.cui ?? cui

  // The profile without its public money: the page reads that on its own and shows it when it comes.
  const { data, isSuccess, isError, isFetching, refetch } =
    useCompanyPageProfile(companyCui)

  // The server's answer for this document stands in only until the browser's
  // own read settles; a failed read leaves nothing to show. Whether either may
  // be shown at all is the page's decision, under its registry pin — and so is
  // the tab's title, which names the company only once it is shown.
  // D6: the server's answer stands in only while the open tab accepts its publication and age (`isSeedCurrent`).
  const seed = loaderData && isSeedCurrent(loaderData) ? loaderData.profile : undefined
  const profile = isSuccess ? data : isError ? undefined : seed
  // While the page is mounted it names the tab; in the route's own states — loading, failed, not found, including
  // after the page unmounts — the tab says the CUI alone, never a company no longer shown.
  // The server's evidence already says there is no profile, so a failed read here does not take it away.
  const anaf = isAnafSecondaryLinksEnabled() && !profile && (isSuccess || loaderData?.anaf !== undefined)
  useClientDocumentTitle(profile || anaf ? null : buildPrivateCompanyNeutralTitle(companyCui))

  if (anaf) {
    return <AnafEvidencePage key={companyCui} cui={companyCui} seed={loaderData?.anaf?.evidence} date={search.listaAnaf} />
  }

  // Only an answer says a company is missing: a read still under way, or waiting for the connection, does not.
  if (!isSuccess && !isError && !profile) {
    return <CompanyProfileSkeleton />
  }

  // A failed request is not evidence that the company is absent. The loader
  // used to reject and hand this to the route error boundary; on the client it
  // now settles here, so the two cases must be told apart explicitly.
  if (isError && !profile) {
    return (
      <CompanyProfileError
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    )
  }

  if (!profile) {
    return <CompanyProfileNotFound cui={companyCui} />
  }

  // Keyed by company: moving from one profile to another starts the page
  // over — the count-ups, the chart being read, every list opened.
  return (
    <CompanyProfilePage
      key={companyCui}
      profile={profile}
      cui={companyCui}
      search={search}
    />
  )
}
