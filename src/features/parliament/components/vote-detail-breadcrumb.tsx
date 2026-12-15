import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { Skeleton } from '@/components/ui/skeleton'
import { VOTE_DETAIL_BREADCRUMB_BG, voteDetailPageContainerClassName } from '../lib/vote-detail-theme'

type Props = {
  readonly chamber: 'camera' | 'senat' | 'comun'
  /**
   * Absent while the division is still loading — the trail then ends in a
   * placeholder. The three links above it are known from the URL alone, so the
   * loading page keeps a real way out instead of a blank slab.
   */
  readonly divisionLabel?: string
}

/** UK Parliament breadcrumb band */
export function VoteDetailBreadcrumb({ chamber, divisionLabel }: Props) {
  // One whole phrase per assembly, so each language can word it its own way.
  const chamberVotesLabel =
    chamber === 'camera' ? t`Voturi în Camera Deputaților` : chamber === 'senat' ? t`Voturi în Senat` : t`Voturi în Camerele reunite`

  return (
    <nav
      className="py-3 text-sm text-white"
      style={{ backgroundColor: VOTE_DETAIL_BREADCRUMB_BG }}
      aria-label={t`Ești aici`}
    >
      <div className={voteDetailPageContainerClassName}>
        <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link to="/parlament" className="hover:underline">
            {t`Parlament`}
          </Link>
        </li>
        <li aria-hidden className="opacity-70">
          ›
        </li>
        <li>
          <Link to="/parlament/voturi" className="hover:underline">
            {t`Voturi`}
          </Link>
        </li>
        <li aria-hidden className="opacity-70">
          ›
        </li>
        <li>
          <Link
            to="/parlament/voturi"
            search={{ chamber }}
            className="hover:underline"
          >
            {chamberVotesLabel}
          </Link>
        </li>
        <li aria-hidden className="opacity-70">
          ›
        </li>
        <li className="font-semibold" aria-current="page">
          {divisionLabel ?? (
            <>
              <span className="sr-only">{t`Se încarcă`}</span>
              <Skeleton
                className="inline-block h-4 w-24 rounded-none bg-white/30 align-middle"
                aria-hidden
              />
            </>
          )}
        </li>
      </ol>
      </div>
    </nav>
  )
}
