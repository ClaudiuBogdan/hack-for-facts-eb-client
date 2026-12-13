import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowLeft, FileQuestion } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { PARLIAMENT_ACTION_BLUE } from '../lib/hub-theme'
import { PARLIAMENT_EXACT_PATH_ACTIVE } from '../lib/parliament-bar'
import { parliamentSiteKeys, withParliamentSiteKeys } from '../lib/parliament-list-address'
import {
  voteDetailCardClassName,
  voteDetailPageContainerClassName,
  VOTE_DETAIL_BREADCRUMB_BG,
  VOTE_DETAIL_SURFACE,
} from '../lib/vote-detail-theme'
import type { ParliamentListPath, ParliamentListSectionId } from '../lib/parliament-sections'
import { ParliamentRecordWayBack } from './parliament-way-back-line'

type ActionLink = {
  readonly label: string
  readonly to: '/parlament' | ParliamentListPath
  readonly search?: Record<string, string | undefined>
  readonly variant?: 'primary' | 'secondary'
}

type Props = {
  readonly title: string
  readonly description: string
  readonly actions: ReadonlyArray<ActionLink>
  /** A record page's failure: the way back to its list, in place of the dark band (committee pages keep the band). */
  readonly wayBack?: ParliamentListSectionId
  readonly breadcrumbLabel?: string
  readonly className?: string
}

/** UK Parliament–style not found state for Parlament routes */
export function ParliamentNotFoundPage({
  title,
  description,
  actions,
  wayBack,
  breadcrumbLabel = t`Pagină negăsită`,
  className,
}: Props) {
  return (
    <div className={cn('min-h-screen', className)} style={{ backgroundColor: VOTE_DETAIL_SURFACE }}>
      {wayBack ? (
        <ParliamentRecordWayBack container={voteDetailPageContainerClassName} section={wayBack} record={breadcrumbLabel} />
      ) : (
        <nav
          className="py-3 text-sm text-white"
          style={{ backgroundColor: VOTE_DETAIL_BREADCRUMB_BG }}
          aria-label={t`Ești aici`}
        >
          <div className={voteDetailPageContainerClassName}>
            <ol className="flex flex-wrap items-center gap-1">
              <li>
                <Link to="/parlament" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="hover:underline">
                  {t`Parlament`}
                </Link>
              </li>
              <li aria-hidden className="opacity-70">
                ›
              </li>
              <li className="font-semibold" aria-current="page">
                {breadcrumbLabel}
              </li>
            </ol>
          </div>
        </nav>
      )}

      <div className={cn(voteDetailPageContainerClassName, 'py-10 sm:py-12')}>
        <section className={cn(voteDetailCardClassName, 'overflow-visible p-8 sm:p-10')}>
          <div className="flex max-w-2xl flex-col gap-6 sm:flex-row sm:items-start">
            <span
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-parliament-border/40 bg-parliament-link/5 text-parliament-resource"
              aria-hidden
            >
              <FileQuestion className="h-7 w-7" strokeWidth={2} />
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold uppercase tracking-wide text-parliament-resource">
                {t`Nu am găsit pagina`}
              </p>
              <h1 className="mt-2 text-2xl font-bold leading-tight text-parliament-fg sm:text-3xl">
                {title}
              </h1>
              <p className="mt-4 text-base leading-7 text-parliament-muted">
                {description}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                {actions.map((action) =>
                  action.variant === 'secondary' ? (
                    <Button
                      key={action.label}
                      asChild
                      variant="outline"
                      className="h-10 rounded-none border-parliament-border px-4 text-sm font-normal"
                    >
                      <Link to={action.to} search={withParliamentSiteKeys(action.search ?? {}) as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE}>
                        {action.label}
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      key={action.label}
                      asChild
                      className="h-10 rounded-none border-0 px-4 text-sm font-normal text-white hover:opacity-90"
                      style={{ backgroundColor: PARLIAMENT_ACTION_BLUE }}
                    >
                      <Link to={action.to} search={withParliamentSiteKeys(action.search ?? {}) as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE}>
                        {action.label}
                      </Link>
                    </Button>
                  ),
                )}
              </div>

              <Link
                to="/parlament"
                search={parliamentSiteKeys as never}
                activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE}
                className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-parliament-link hover:underline"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t`Înapoi la Parlament`}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

type VoteNotFoundProps = {
  readonly chamber: string
  readonly voteId: string
}

/** Vote division detail not found */
export function ParliamentVoteNotFoundPage({ chamber, voteId }: VoteNotFoundProps) {
  const chamberVotesLabel = chamber === 'camera' ? t`Voturi în Camera Deputaților` : chamber === 'senat' ? t`Voturi în Senat` : undefined
  // The chamber's own list leads when the address names a real chamber; „all votes" is always there.
  const actions: ActionLink[] = [
    ...(chamberVotesLabel ? [{ label: chamberVotesLabel, to: '/parlament/voturi', search: { chamber }, variant: 'primary' } as const] : []),
    { label: t`Toate voturile`, to: '/parlament/voturi', variant: chamberVotesLabel ? 'secondary' : 'primary' },
  ]

  return (
    <ParliamentNotFoundPage
      wayBack="voturi"
      breadcrumbLabel={t`Vot negăsit`}
      title={t`Votul nu a fost găsit`}
      description={t`Nu am găsit votul „${voteId}”. Verifică linkul sau revino la lista de voturi.`}
      actions={actions}
    />
  )
}
