import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LegalActNotice } from '@/schemas/legal'
import { noticePortal, noticeSentence } from '../lib/act-notices'
import { formatLegalDate } from '../lib/legal-format'
import { ACT_LINK } from './reader/act-page-grid'

type Props = {
  /** The notices said as warnings, in the order served (`splitNotices`). */
  readonly notices: readonly LegalActNotice[]
  /** The text shown is a version the reader chose, not the page's default reading. */
  readonly chosenVersion: boolean
}

/**
 * The server's notices about the act's text that are not said inside the consolidation box (spec
 * `2026-12-08-legislation-act-notices-design.md`, form A as B's fallback): each a warning under the version selector,
 * with the consolidation box's rule and type, the sentence in full weight, then the act's Portal page to check there,
 * only when it is the official Portal's public page. Rendered from the act during render, so the server's HTML
 * carries it; nothing when there is none.
 */
export function ActServedNotices({ notices, chosenVersion }: Props) {
  const { i18n } = useLingui()
  if (notices.length === 0) return null
  const formatDate = (value: string) => formatLegalDate(value, i18n.locale)

  return (
    <>
      {notices.map((notice, index) => {
        const portal = noticePortal(notice)
        return (
          // Two notices of one kind are two warnings: keyed by their place in the list served.
          <div key={index} role="note" className="border-l-2 border-status-partial-fg pl-4 text-sm leading-6 min-[88rem]:pl-3 min-[88rem]:leading-5">
            <p className="font-medium text-foreground">{noticeSentence({ notice, chosenVersion, formatDate })}</p>
            {portal !== null && (
              <p className="mt-1 text-xs leading-5">
                {/* Inline, so the arrow stays with the last word when the link wraps in a narrow column. */}
                <a href={portal} target="_blank" rel="noopener noreferrer" className={cn(ACT_LINK, 'text-xs')}>
                  <Trans>Verifică pe Portalul Legislativ (legislatie.just.ro)</Trans>
                  <ArrowUpRight className="ml-1 inline size-3.5 align-[-2px]" aria-hidden />
                </a>
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}
