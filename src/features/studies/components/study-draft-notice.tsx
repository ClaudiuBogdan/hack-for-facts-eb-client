import { Trans } from '@lingui/react/macro'
import type { StudyStatus } from '../registry/study-index'
import { STUDY_LAYOUT } from './study-theme'

/**
 * Shown on every page of a draft study. A draft renders only under `yarn dev`,
 * so a reader never sees this; it reminds a reviewer that nothing here is
 * published. One band in the „partial" status pair, on the page's own grid:
 * the word „Ciornă" in the rail, the sentence where the text starts.
 */
export function StudyDraftNotice({ status }: { readonly status: StudyStatus }) {
  if (status !== 'draft') return null
  return (
    <div role="note" className={`${STUDY_LAYOUT.root} bg-status-partial-bg text-status-partial-fg print:hidden`}>
      <div className={`${STUDY_LAYOUT.page} ${STUDY_LAYOUT.columns} flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm`}>
        <p className="font-semibold">
          <Trans>Ciornă</Trans>
        </p>
        <p className="text-pretty">
          <Trans>Nepublicată, vizibilă doar local. Textul și cifrele pot încă să se schimbe.</Trans>
        </p>
      </div>
    </div>
  )
}
