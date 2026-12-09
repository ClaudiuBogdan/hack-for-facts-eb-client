import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useLingui } from '@lingui/react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { History } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fetchHubCodesTexts } from '../../api/legal-hub-codes-api'
import { HUB_CODES, HUB_CODES_SHOWN_FIRST, codeTextState, datedCount, type CodeTextState, type HubCode, type NewerOnPortal } from '../../lib/legal-hub-codes'
import { formatLegalDate } from '../../lib/legal-format'
import { Band, BandNote, Figure, MORE_LINK_CLASS, PendingBar } from './legislation-hub-parts'

const LIST_ID = 'legal-hub-codes-list'

/**
 * The codes and basic laws, the hub's first band (spec docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md;
 * owner, 28–29 November 2026: layout A, all 16, the six most looked-for first and the rest behind „Arată toate", good
 * on a desktop and on a phone).
 *
 * A name links to its act page only when a dated text is served and no newer form is held without text (root,
 * 29 November 2026: no code may link to a wrong or empty act page); otherwise its row says the current text is not
 * here yet. A linked row gives its form's date, never „la zi": the Portal may list newer consolidations (legislation-prod;
 * owner, 29 November 2026: "Show the text's date"), and when the server's notice says it does, the row says so under
 * the date (owner, 9 December 2026, option B). The state is read live, in one
 * request, in the browser like the hub's other act-naming bands (the page goes out publicly cached), so the band
 * follows the server as texts land. Rows flow across the two columns, so opening the rest only adds rows under them.
 */
export function CodesBand() {
  const [open, setOpen] = useState(false)
  const texts = useQuery({
    queryKey: ['legal', 'landing', 'codes'] as const,
    queryFn: ({ signal }) => fetchHubCodesTexts(signal),
    staleTime: 10 * 60 * 1000,
  })
  // A failed read, even a later refetch over an earlier answer and while it waits to retry, links nothing and counts
  // nothing (Codex, rounds 1 and 2). An ordinary refetch keeps the rows, so they do not flicker.
  const served = texts.isError || texts.failureCount > 0 ? undefined : texts.data
  const stateOf = (code: HubCode): CodeTextState | null => (served ? codeTextState(served.get(code.actId)) : null)
  const shown = open ? HUB_CODES : HUB_CODES.slice(0, HUB_CODES_SHOWN_FIRST)
  const total = HUB_CODES.length
  const dated = served ? datedCount(HUB_CODES.map((code) => codeTextState(served.get(code.actId)))) : null

  // The count is of the links, the one thing the band asserts: a code with only an older readable form (the 2009
  // Criminal Code) is not counted, as it is not linked (Codex, round 2). One sentence for any count, so no agreement.
  let lede
  if (dated !== null) {
    lede = (
      <Trans>
        Legătura duce la text pentru <Figure>{dated}</Figure> din {total}, fiecare cu data formei lui.
      </Trans>
    )
  } else if (texts.isPending) {
    lede = <PendingBar className="w-3/5" />
  } else {
    lede = <Trans>Constituția, codurile și legile pe care le caută cei mai mulți.</Trans>
  }

  return (
    <Band
      id="coduri"
      title={<Trans>Codurile și legile de bază</Trans>}
      lede={lede}
      infoLabel={t`Despre coduri`}
      info={
        <p>
          {t`Data e a formei pe care o afișează pagina actului; Portalul Legislativ poate lista între timp consolidări mai noi. Un act fără text aici, sau doar cu o formă mai veche, nu are legătură: pagina lui ar arăta un text vechi sau niciunul.`}
        </p>
      }
    >
      {texts.isError ? <BandNote error={texts.error} onRetry={() => void texts.refetch()} /> : null}
      <ul id={LIST_ID} className="grid gap-x-10 border-t border-border/70 lg:grid-cols-2" data-testid="legal-hub-codes">
        {shown.map((code) => (
          <li key={code.actId} className="border-b border-border/70">
            <CodeRow code={code} state={stateOf(code)} pending={texts.isPending} />
          </li>
        ))}
      </ul>
      <button type="button" aria-expanded={open} aria-controls={LIST_ID} onClick={() => setOpen((value) => !value)} className={MORE_LINK_CLASS}>
        {open ? t`Arată mai puține` : t`Arată toate cele ${total}`}
      </button>
    </Band>
  )
}

/** A row: the name (a link only when a dated text is here), the act under it, the text's state beside it (under it on a phone). */
function CodeRow({ code, state, pending }: { readonly code: HubCode; readonly state: CodeTextState | null; readonly pending: boolean }) {
  const { i18n } = useLingui()
  const linked = state?.kind === 'dated'
  const body = (
    <>
      <span className="min-w-0">
        <span className={cn('block text-sm font-medium text-foreground', linked && 'underline-offset-4 group-hover:underline')}>{i18n._(code.name)}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{i18n._(code.citation)}</span>
      </span>
      <CodeState state={state} pending={pending} />
    </>
  )
  const rowClass = 'grid grid-cols-1 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-4'
  return linked ? (
    <Link to="/legislation/acts/$actId" params={{ actId: code.actId }} className={cn(rowClass, 'group -mx-2 px-2 transition-colors hover:bg-muted/40')}>
      {body}
    </Link>
  ) : (
    <div className={rowClass}>{body}</div>
  )
}

/**
 * The text's state as a small mark and its words (a filled dot: a dated text here; a ring: not yet), and under a dated
 * one, when the Portal lists newer versions, a word saying so. Nothing when unknown.
 */
function CodeState({ state, pending }: { readonly state: CodeTextState | null; readonly pending: boolean }) {
  const { i18n } = useLingui()
  if (state === null) return pending ? <PendingBar className="w-24 text-xs" /> : <span />
  if (state.kind === 'unknown') return <span />
  const dated = state.kind === 'dated'
  const date = dated ? formatLegalDate(state.date, i18n.locale) : ''
  const line = (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground sm:justify-end">
      <span className={cn('size-2 shrink-0 rounded-full', dated ? 'bg-emerald-600' : 'border border-muted-foreground/70')} aria-hidden="true" />
      {dated ? t`Text din ${date}` : t`Textul la zi nu e încă aici`}
    </span>
  )
  if (!dated || !state.newerOnPortal) return line
  // Beside the date on a phone, so a marked row does not grow a line when the read answers; under it from `sm`, where
  // the second line fits beside the name's two (review, 9 December 2026).
  return (
    <span className="flex flex-row flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-col sm:items-end sm:gap-x-0">
      {line}
      <NewerOnPortalMark newerOnPortal={state.newerOnPortal} />
    </span>
  )
}

/**
 * „mai nou pe Portal" under a dated text (owner, 9 December 2026, option B): a neutral icon and words, never a
 * coloured shape, as the status marks are coloured shapes. The newest listed version's date shows on hover and is in
 * the words read out, so a phone and a screen reader have it too.
 */
function NewerOnPortalMark({ newerOnPortal }: { readonly newerOnPortal: NewerOnPortal }) {
  const { i18n } = useLingui()
  const date = newerOnPortal.date !== null ? formatLegalDate(newerOnPortal.date, i18n.locale) : null
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={date !== null ? t`Ultima versiune listată pe Portal: ${date}` : undefined}>
      <History className="size-3.5 shrink-0" aria-hidden="true" />
      {date !== null ? (
        // One phrase read out, the visible words hidden from it: a hidden span beside them is out of the inline run,
        // so Chrome read a space before its comma (client-seo-ssr, 9 December 2026).
        <>
          <span aria-hidden="true">{t`mai nou pe Portal`}</span>
          <span className="sr-only">{t`mai nou pe Portal, ultima versiune listată pe Portal: ${date}`}</span>
        </>
      ) : (
        t`mai nou pe Portal`
      )}
    </span>
  )
}
