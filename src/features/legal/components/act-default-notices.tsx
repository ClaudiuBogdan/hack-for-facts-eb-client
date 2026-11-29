import { useLingui } from '@lingui/react'
import { plural } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import type { LegalActDetail } from '@/schemas/legal'
import { cn } from '@/lib/utils'
import { portalAddress } from '../lib/act-facts'
import { formatLegalDate } from '../lib/legal-format'
import {
  isSelectableVersion,
  namedNewestUnavailable,
  listedVersionDate,
  shownVersionDate,
  versionKindLabel,
  type ShownVersion,
} from '../lib/legal-versions'
import { ACT_LINK } from './reader/act-page-grid'

/** A notice about the text shown: a rule in the caution colour, the sentence in full weight, no box. */
const NOTICE = 'border-l-2 border-status-partial-fg py-0.5 pl-4'

type Props = {
  readonly act: LegalActDetail
  /** The version whose text is on screen. */
  readonly shown: ShownVersion | null
  /** True when the shown text is the act's default but NOT its current version. */
  readonly notCurrentDefault: boolean
  /**
   * True when the shown text is the default only because it is the readable
   * version the list holds — the server names no default (date unknown).
   */
  readonly onlyReadableDefault?: boolean
}

/**
 * What the reader must say about the DEFAULT text before showing it
 * (legal_v2, owner policy `latest_any_kind`):
 *
 *  - the latest form has no text yet, so the page shows the latest form that
 *    has one — which is NOT the current version, said in plain words, with
 *    the latest form's kind and date when the list names it, how many newer
 *    versions have no text here (`newerNotAvailable`), and the newest one's
 *    Portal page, else the shown one's (contract B, legislation-prod and root,
 *    29 November 2026; owner: public with warnings, each with the Portal);
 *  - same-day versions were ordered by the fixed tie rule rather than by a
 *    reviewer (`defaultOrderReviewed: false`) — a quiet note.
 */
export function ActDefaultNotices({
  act,
  shown,
  notCurrentDefault,
  onlyReadableDefault = false,
}: Props) {
  const { i18n } = useLingui()
  const date = (value: string | null) => (value === null ? null : formatLegalDate(value, i18n.locale))
  // The newest form without text, only when certain: on a same-day tie it is neither named nor linked.
  const latest = namedNewestUnavailable(act)
  const latestKind = latest !== null ? versionKindLabel(latest.versionKind) : null
  // A consolidation is dated by the Portal's own note's date, never by the
  // list's ordering date (LEG-X3AV); without one the sentence names no date.
  const latestDate = latest !== null ? date(listedVersionDate(latest)) : null
  const shownKind = shown !== null ? versionKindLabel(shown.versionKind) : null
  // The shown version's date by the page's one rule (the Portal's for a consolidation, else its own or its listed
  // version's): the date the box and the bar name it by, and the one it is ordered by.
  const shownDateValue = shown === null ? null : shownVersionDate(act, shown)
  const shownDate = date(shownDateValue)
  const readableCount = act.documents.filter(isSelectableVersion).length
  const newer = act.newerNotAvailable ?? 0
  // The place to read what we cannot show: the newest form's own Portal page when that form is certain, else the
  // shown form's; only ever the Portal (Codex, the warnings' rounds 1 and 2).
  const newest = portalAddress(latest?.sourceUrl ?? null)
  const portal = newest ?? portalAddress(shown?.sourceUrl ?? null)
  const portalIsNewest = newest !== null

  return (
    <>
      {notCurrentDefault && (
        <div className={NOTICE} role="note">
          <p className="text-sm font-medium leading-6 text-foreground">
            {latestKind !== null && latestDate !== null ? (
              <Trans>
                Cea mai recentă versiune a actului ({latestKind}, {latestDate}) nu are
                încă text disponibil.
              </Trans>
            ) : (
              <Trans>Cea mai recentă versiune a actului nu are încă text disponibil.</Trans>
            )}{' '}
            {shownKind !== null && shownDate !== null ? (
              <Trans>
                Afișăm versiunea din {shownDate} ({shownKind}), care nu este versiunea
                curentă.
              </Trans>
            ) : (
              <Trans>
                Afișăm cea mai recentă versiune cu text, care nu este versiunea curentă.
              </Trans>
            )}
            {newer > 0 ? (
              <>
                {' '}
                {/* „of the same date or newer", as the versions list counts them: the server counts same-day ties too. */}
                {plural(newer, {
                  one: 'O versiune de la aceeași dată sau mai nouă nu are încă text aici.',
                  few: '# versiuni de la aceeași dată sau mai noi nu au încă text aici.',
                  other: '# de versiuni de la aceeași dată sau mai noi nu au încă text aici.',
                })}
              </>
            ) : null}
          </p>
          {portal !== null && (
            <p className="mt-1 text-sm leading-6">
              {/* Inline, so the arrow stays with the last word when the link wraps. */}
              <a href={portal} target="_blank" rel="noopener noreferrer" className={cn(ACT_LINK, 'text-sm')}>
                {portalIsNewest ? <Trans>Versiunea cea mai nouă pe Portalul Legislativ</Trans> : <Trans>Pe Portalul Legislativ</Trans>}
                <ArrowUpRight className="ml-1 inline size-3.5 align-[-2px]" aria-hidden />
              </a>
            </p>
          )}
        </div>
      )}
      {onlyReadableDefault && (
        <div className={NOTICE} role="note">
          <p className="text-sm font-medium leading-6 text-foreground">
            {shownDateValue === null ? (
              readableCount > 1 ? (
                <Trans>
                  Data acestei versiuni nu este cunoscută, deci nu o putem ordona față de
                  celelalte versiuni. Afișăm una dintre versiunile cu text; celelalte se pot
                  alege din listă.
                </Trans>
              ) : (
                <Trans>
                  Data acestei versiuni nu este cunoscută, deci nu o putem ordona față de
                  celelalte versiuni. Afișăm singurul text disponibil.
                </Trans>
              )
            ) : (
              <Trans>
                Nu putem stabili versiunea curentă a actului. Afișăm un text disponibil,
                care poate să nu fie versiunea curentă.
              </Trans>
            )}
          </p>
        </div>
      )}
      {act.defaultOrderReviewed === false && (
        <p className="text-xs leading-5 text-muted-foreground">
          <Trans>
            Versiunile cu aceeași dată au fost ordonate după o regulă fixă, nu de un
            verificator.
          </Trans>
        </p>
      )}
    </>
  )
}
