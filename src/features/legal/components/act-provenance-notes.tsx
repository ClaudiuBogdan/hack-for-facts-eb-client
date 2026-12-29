import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Plural, Trans } from '@lingui/react/macro'
import { AlertTriangle, Info } from 'lucide-react'
import type { LegalActDetail } from '@/schemas/legal'
import { hasSummaryContent, headPublication } from '../lib/act-facts'
import { repealSaid } from '../lib/act-repeal'
import { reviewedRepealOf } from '../lib/act-reviewed-repeals'
import { isWithheld } from '../lib/act-withheld'
import { isUnknownStatus } from '../lib/legal-vocabulary'
import { isLegalMockEnabled } from '../lib/mock-mode'
import { ActAccordionItem } from './act-accordion'

type Props = {
  readonly act: LegalActDetail
  /**
   * Whether the text on screen had its masthead lifted into the page header
   * (titlu/emitent/publicare hidden from the body under the equality rule).
   * An ACTIVE content transformation must be disclosed somewhere — the user
   * removed the inline note above the text (2026-08-12), so this catalogue
   * of limits is its home.
   */
  readonly mastheadInHeader?: boolean
}

/**
 * The last accordion row — what this page cannot tell you about *this* act.
 *
 * The Constitutional Court note leads and is unconditional: it is the only
 * over-claim the page can make on its own. Everything else is conditional on
 * the act's own record, so an act with a clean record gets three notes rather
 * than a wall of boilerplate.
 *
 * Closed by default, and that is not a demotion of the caveats. Every claim
 * these notes qualify is already stated where it is made — the mock badge sits
 * beside the status badge in the header, the AI notice runs along the bottom of
 * the summary it applies to, and unresolved citations say "potrivire posibilă"
 * on the row itself. What is left here is the *catalogue* of limits, which is
 * reference material: as a permanently open wall at the end of the page it was
 * read by nobody and cost more screen than the publication proof.
 */
export function ActProvenanceNotes({ act, mastheadInHeader = false }: Props) {
  const isSuspicious = act.canonical?.extractionStatus === 'suspicious'
  // The SAME predicate the page uses to render the summary card — this note
  // must claim "no summary" exactly when no card is on screen, including
  // blank-string summaries and description-only ones.
  // Facts left out on purpose are said where the summary stood (`act-withheld-note.tsx`): not a gap, nor a derived status.
  const withheld = isWithheld(act)
  const hasNoSummary = !withheld && (!act.summary || !hasSummaryContent(act.summary))
  const hasNoPublication = act.gazetteLink === null && act.gazettePublications.length === 0
  // The head may still state an issue then: the one the Portal's own line names.
  const statesPortalIssue = hasNoPublication && headPublication(act) !== null
  const repealed = repealSaid(act.repeal, act.status) === 'happened'
  const repealingLaw = act.repeal?.by?.name
  const rejectingLaw = act.rejectedBy?.name
  const clause = reviewedRepealOf(act.actId)?.clause
  // Where the status comes from (owner, 24 December 2026): read in the texts, the Portal's own mark for any other repealed
  // act (the server keeps no repeal that only a link states), or derived. An act with no known status shows none to explain.
  const signal = act.statusEvidence?.signal
  const readInTexts = signal === 'held_text' || signal === 'reviewed_text'
  const hasNoStatus = act.status === null || isUnknownStatus(act.status)

  const notes: ReadonlyArray<{
    key: string
    tone: 'warning' | 'info'
    body: ReactNode
  }> = [
    // Leads when it applies: whatever else the page says, the reader needs to
    // know first that the act on screen is a snapshot, not a live lookup.
    ...(isLegalMockEnabled()
      ? [
          {
            key: 'mock',
            tone: 'warning' as const,
            body: (
              <Trans>
                Această pagină rulează pe date demonstrative: două acte reale,
                copiate din producție la 1 august 2026. Cifrele și statutul erau
                corecte atunci, nu neapărat astăzi.
              </Trans>
            ),
          },
        ]
      : []),
    ...(withheld
      ? []
      : [
          {
            key: 'ccr',
            tone: 'warning' as const,
            body: rejectingLaw !== undefined ? (
              <Trans>
                Respingerea este citită direct în {rejectingLaw}, nu dedusă din legăturile
                dintre acte.
              </Trans>
            ) : repealed && repealingLaw !== undefined && clause !== undefined ? (
              <Trans>
                Abrogarea este citită direct în {repealingLaw}, {clause}, nu dedusă din
                legăturile dintre acte.
              </Trans>
            ) : repealed ? (
              <Trans>
                Abrogarea este citită direct în textul care o dispune, nu dedusă din
                legăturile dintre acte.
              </Trans>
            ) : hasNoStatus ? (
              <Trans>
                Pagina nu ține cont de deciziile Curții Constituționale. Un articol declarat
                neconstituțional poate apărea în continuare ca fiind în vigoare. Verifică
                separat deciziile Curții.
              </Trans>
            ) : readInTexts ? (
              <Trans>
                Statutul afișat este citit în textele actelor care privesc acest act, nu dedus
                din legăturile dintre acte. Poate lipsi totuși o abrogare pe care nu o
                cunoaștem. Statutul nu ține cont de deciziile Curții Constituționale. Un articol
                declarat neconstituțional poate apărea în continuare ca fiind în vigoare.
                Verifică separat deciziile Curții.
              </Trans>
            ) : act.status === 'abrogat' ? (
              <Trans>
                Abrogarea este preluată din mențiunea Portalului Legislativ pentru acest act, nu
                citită în textul care o dispune.
              </Trans>
            ) : (
              <Trans>
                Statutul afișat este dedus din legăturile dintre acte și din mențiunile
                Portalului Legislativ: „În vigoare” înseamnă doar că nu cunoaștem o
                abrogare, nu că am verificat acest lucru. Statutul nu ține cont de
                deciziile Curții Constituționale. Un articol declarat neconstituțional poate apărea în
                continuare ca fiind în vigoare. Verifică separat deciziile Curții.
              </Trans>
            ),
          },
        ]),
    ...(hasNoPublication
      ? [
          {
            key: 'no-publication',
            tone: 'info' as const,
            body: (
              // No corpus-wide match rate here: no query serves it, and a
              // dated measurement would outlive the corpus it measured.
              statesPortalIssue ? (
                <Trans>
                  Numărul din Monitorul Oficial de mai sus este cel indicat de Portalul Legislativ; arhiva noastră nu îl confirmă.
                </Trans>
              ) : (
                <Trans>
                  Nu am putut confirma în ce număr din Monitorul Oficial a apărut acest act.
                </Trans>
              )
            ),
          },
        ]
      : []),
    ...(isSuspicious
      ? [
          {
            key: 'extraction',
            tone: 'warning' as const,
            body: (
              <Trans>
                Extragerea acestui document a fost marcată ca suspectă, deci
                titlul, datele sau structura pot fi incomplete.
              </Trans>
            ),
          },
        ]
      : []),
    ...(mastheadInHeader
      ? [
          {
            key: 'masthead',
            tone: 'info' as const,
            body: (
              // Non-enumerating on purpose: `lifted` means at least one
              // masthead line moved, not all of them — naming all three
              // would overstate a partial lift.
              <Trans>
                Liniile de antet ale actului nu sunt repetate în corpul
                textului de mai sus acolo unde capul paginii afișează deja
                aceleași informații. Restul textului este reprodus întocmai
                din Portalul Legislativ.
              </Trans>
            ),
          },
        ]
      : []),
    // The old "no article structure" note is gone with the `structure`
    // field: the Cuprins in the left nav IS the served outline, and its
    // absence is visible on the page itself rather than asserted here.
    ...(hasNoSummary
      ? [
          {
            key: 'summary',
            tone: 'info' as const,
            body: (
              <Trans>
                Nu avem un rezumat generat pentru acest act — stratul
                explicativ lipsește; textul și fișa rămân complete.
              </Trans>
            ),
          },
        ]
      : []),
  ]

  if (notes.length === 0) return null

  return (
    <ActAccordionItem
      id="act-provenance-heading"
      title={t`Ce nu vă putem spune despre acest act`}
      meta={
        <Plural
          value={notes.length}
          one="# limită"
          few="# limite"
          other="# de limite"
        />
      }
      description={t`Limitele acestor date, spuse pe față.`}
    >
      <ul className="divide-y">
        {notes.map((note) => (
          <li key={note.key} className="flex gap-3 py-2">
            {note.tone === 'warning' ? (
              <AlertTriangle
                className="mt-1 size-4 shrink-0 text-status-partial-fg"
                aria-hidden
              />
            ) : (
              <Info
                className="mt-1 size-4 shrink-0 text-muted-foreground"
                aria-hidden
              />
            )}
            <p
              className={
                note.tone === 'warning'
                  ? 'max-w-prose font-medium'
                  : 'max-w-prose'
              }
            >
              {note.body}
            </p>
          </li>
        ))}
      </ul>
    </ActAccordionItem>
  )
}
