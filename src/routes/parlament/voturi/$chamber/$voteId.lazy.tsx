import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import {
  getMemberJudetMap,
  getParliamentGroupColorMap,
} from '@/features/parliament/api/parliament-api-sync'
import {
  DEFAULT_VOTE_TAB,
  voteTabNavigation,
} from '@/features/parliament/lib/vote-detail-search'
import { VoteDetailContent } from '@/features/parliament/components/vote-detail-content'
import { VoteDetailSkeleton } from '@/features/parliament/components/vote-detail-skeleton'
import { ParliamentLoadErrorPage } from '@/features/parliament/components/parliament-load-error-page'
import { ParliamentVoteNotFoundPage } from '@/features/parliament/components/parliament-not-found-page'
import { useParliamentVoteDetail } from '@/features/parliament/hooks/use-parliament-data'

export const Route = createLazyFileRoute('/parlament/voturi/$chamber/$voteId')({
  component: ParliamentVoteDetailRoutePage,
  // The server's 404 for a division the API does not have: the page's own not-found view.
  notFoundComponent: ParliamentVoteRouteNotFound,
})

function ParliamentVoteRouteNotFound() {
  const { chamber, voteId } = Route.useParams()
  return <ParliamentVoteNotFoundPage chamber={chamber} voteId={voteId} />
}

// Group colours are a derive-on-access Proxy (safe to read at module scope).
const groupColors = getParliamentGroupColorMap()

function ParliamentVoteDetailRoutePage() {
  const { chamber, voteId } = Route.useParams()
  // The ROUTE owns the tab and hands it down; the section stays a reusable
  // component that works uncontrolled wherever it is embedded without a URL.
  const { alegere } = Route.useSearch()
  const navigate = useNavigate({ from: '/parlament/voturi/$chamber/$voteId' })
  const { data: detail, isLoading, isError, refetch } = useParliamentVoteDetail(
    chamber,
    voteId,
  )

  if (isLoading) {
    return <VoteDetailSkeleton chamber={chamber} />
  }

  // A read failure is not a missing division — the vote-detail page fans out to
  // several ballot pages, so a transient error here is entirely plausible.
  if (isError) {
    return (
      <ParliamentLoadErrorPage
        wayBack="voturi"
        breadcrumbLabel={t`Vot indisponibil`}
        title="Votul nu a putut fi încărcat"
        description="Serviciul de date nu a răspuns. Divizarea poate exista — reîncearcă în câteva momente."
        onRetry={() => void refetch()}
      />
    )
  }

  if (!detail) {
    return <ParliamentVoteNotFoundPage chamber={chamber} voteId={voteId} />
  }

  // Read AFTER the vote detail resolves — the member→județ map is primed from
  // this vote's ballots during the fetch, so a module-scope snapshot would be
  // empty. (Group colours are a Proxy and don't need this.)
  const memberJudete = getMemberJudetMap()

  return (
    <VoteDetailContent
      detail={detail}
      groupColors={groupColors}
      memberJudete={memberJudete}
      activeVoteTab={alegere ?? DEFAULT_VOTE_TAB}
      // The reader stays where they are, and the back button undoes the click.
      onVoteTabChange={(tab) => void navigate(voteTabNavigation(tab))}
    />
  )
}
