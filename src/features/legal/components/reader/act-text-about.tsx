import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import type { LegalActDetail } from '@/schemas/legal'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '../../lib/act-data-limit'
import { noticeSentence, splitNotices } from '../../lib/act-notices'
import { formatLegalDate } from '../../lib/legal-format'
import type { ShownVersion } from '../../lib/legal-versions'
import { ActConsolidationBanner } from '../act-consolidation-banner'
import { ActServedNotices } from '../act-served-notices'
import { ActVersionSelector } from '../act-version-selector'
import { ACT_ABOUT_WARNINGS } from './act-page-grid'

type Props = {
  readonly act: LegalActDetail
  /** The version on screen. */
  readonly shown: ShownVersion
  /** Its document id, as the selector matches it against its options. */
  readonly shownDocumentId: string | null
  /** The shown text is a Portal consolidation that rendered: its LEG-X3AV notice is said. */
  readonly consolidation: boolean
  /** The text shown is a version the reader chose, not the page's default reading: the act's notices say so. */
  readonly chosenVersion: boolean
  /** The text failed to load: the box names the version asked for, never as one „shown". */
  readonly textFailed?: boolean
  /** The act's warnings (rows), worn by the box. */
  readonly warnings?: ReactNode
  /** Where the page's grid places the box. */
  readonly className?: string
}

/**
 * What is to know about the text shown (owner, 26 November 2026, the act page's redesign): the version, the notice
 * of an unofficial consolidation, the act's warnings. From 88rem a box at the text's right, hung from the reading bar
 * like the contents' box and staying in view; narrower, the same three things in the reading column above the text.
 *
 * One element in both places, moved by the grid: what it says is in the page once at any width.
 *
 * The server's notices about the act's text (spec 2026-12-08, the owner's form B): the first newer-version notice is
 * one sentence inside the consolidation box when that box is shown; every other notice is a warning under the
 * version selector, before the act's warnings. Both from the act during render, so the server's HTML carries them.
 *
 * Under the version, the date after which the text may miss changes (owner, 22 December 2026): from 88rem it stays in
 * view beside the text, for a reader who arrives in the middle of it and never sees the head. Worded to claim nothing
 * about the changes before that date: the version shown can be much older, or its last read can have failed.
 */
export function ActTextAbout({ act, shown, shownDocumentId, consolidation, chosenVersion, textFailed = false, warnings, className }: Props) {
  const { i18n } = useLingui()
  // The same boolean that shows the box decides what goes in it: a notice is never dropped nor said twice.
  const notices = splitNotices({ notices: act.notices, consolidationBoxShown: consolidation })
  const newer =
    notices.inBox === null ? null : noticeSentence({ notice: notices.inBox, chosenVersion, formatDate: (value) => formatLegalDate(value, i18n.locale) })

  const changesLimit = LEGAL_CHANGES_KNOWN_UNTIL === null ? null : formatLegalDate(LEGAL_CHANGES_KNOWN_UNTIL, i18n.locale)

  return (
    <aside aria-label={t`Despre textul afișat`} className={cn('min-w-0 max-w-[42rem] min-[88rem]:max-w-none', className)}>
      <div
        className={cn(
          'space-y-3 pt-5',
          // The box ends above the app's floating feedback button (bottom right), and scrolls inside itself on a short screen.
          'min-[88rem]:sticky min-[88rem]:top-[3.125rem] min-[88rem]:max-h-[calc(100dvh-11.5rem)] min-[88rem]:overflow-y-auto min-[88rem]:overscroll-contain',
          'min-[88rem]:rounded-b-md min-[88rem]:border min-[88rem]:border-t-0 min-[88rem]:px-3 min-[88rem]:pb-2 min-[88rem]:pt-3 [scrollbar-width:thin]',
        )}
      >
        <ActVersionSelector act={act} shownDocumentId={shownDocumentId} shown={shown} textFailed={textFailed} />
        {changesLimit !== null ? (
          <p className="text-sm leading-6 text-foreground min-[88rem]:leading-5">
            <Trans>Pot exista modificări sau abrogări publicate după {changesLimit} care nu apar aici.</Trans>
          </p>
        ) : null}
        {consolidation ? <ActConsolidationBanner version={shown} newer={newer} /> : null}
        <ActServedNotices notices={notices.warnings} chosenVersion={chosenVersion} />
        {warnings !== undefined ? <div className={cn(ACT_ABOUT_WARNINGS, 'empty:hidden')}>{warnings}</div> : null}
      </div>
    </aside>
  )
}
