import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { VOTE_DETAIL_SURFACE, voteDetailPageContainerClassName } from '../lib/vote-detail-theme'
import { ParliamentRecordWayBack } from './parliament-way-back-line'
import { ParliamentToTopButton } from './parliament-to-top-button'

/**
 * The frame of a stenogram record page (a sitting, a shared contribution) in every state: the way back „Acasă /
 * Parlament / Stenograme / <record>" in place of the old Parliament head and tabs (owner, 10 Dec 2026), then the page's
 * own body on the vote, bill and member pages' surface, container and gutters. No `<main>`: the app shell holds the
 * page's one main landmark.
 */
export function StenogramRecordFrame({
  record,
  recordLoading = false,
  children,
}: {
  readonly record?: ReactNode
  readonly recordLoading?: boolean
  readonly children: ReactNode
}) {
  return (
    <div className="min-h-screen min-w-0" style={{ backgroundColor: VOTE_DETAIL_SURFACE }}>
      {/* Off paper: a printed sitting is the document, and the line is the site's way around it. */}
      <div className="print:hidden">
        <ParliamentRecordWayBack container={voteDetailPageContainerClassName} section="stenograme" record={record} recordLoading={recordLoading} />
      </div>
      <div className={cn(voteDetailPageContainerClassName, 'pb-8 pt-6')}>{children}</div>
      <ParliamentToTopButton />
    </div>
  )
}
