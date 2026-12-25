import { useState } from 'react'
import { Link, useHydrated } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLingui } from '@lingui/react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { History } from 'lucide-react'
import { keepLanguage } from '@/lib/keep-language'
import { cn } from '@/lib/utils'
import { fetchHubCodesFormDates, fetchHubCodesTexts } from '../../api/legal-hub-codes-api'
import {
  HUB_CODES,
  HUB_CODES_SHOWN_FIRST,
  codeTextState,
  linkedCount,
  linksToActPage,
  olderForms,
  type CodeTextState,
  type HubCode,
  type NewerOnPortal,
} from '../../lib/legal-hub-codes'
import { hubCodesDatesKey, hubCodesHeldKey, hubCodesKey } from '../../lib/legal-hub-lists'
import { formatLegalDate } from '../../lib/legal-format'
import { Band, BandNote, Figure, MORE_LINK_CLASS, PendingBar } from './legislation-hub-parts'

const LIST_ID = 'legal-hub-codes-list'

/** A state's small mark; its colour or ring says which. */
const MARK = 'size-2 shrink-0 rounded-full'
/** A state's line: the mark and its words. */
const STATE_LINE = 'inline-flex items-center gap-1.5 text-xs text-muted-foreground sm:justify-end'
/**
 * A state's line and a second one: beside it on a phone, so the row does not grow a line when the read answers; under
 * it from `sm`, where the second line fits beside the name's two (review, 9 December 2026).
 */
const STATE_STACK = 'flex flex-row flex-wrap items-center gap-x-2 gap-y-0.5 sm:flex-col sm:items-end sm:gap-x-0'

/**
 * The codes and basic laws, the hub's first band (spec docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md;
 * owner, 28–29 November 2026: layout A, all 16, the six most looked-for first and the rest behind „Arată toate", good
 * on a desktop and on a phone).
 *
 * A name links to its act page whenever that page shows a text (owner, 13 December 2026: "Link all 16"): the canonical
 * one, or, when the latest form has no text yet, the newest form that has one, which the row, like the page, says is
 * not the current version. Only a name whose act has no text here stays plain. A linked row gives its form's date,
 * never „la zi": the Portal may list newer consolidations (legislation-prod; owner, 29 November 2026: "Show the text's
 * date"), and when the server's notice says it does, the row says so under the date (owner, 9 December 2026, option
 * B). The state is read live, so the band follows the server as texts land: one request for the rows, and a second,
 * small one for the older forms' dates, only when some act page shows one. The server's render fills both when it can
 * (`legal-hub-lists-ssr.ts`), so the rows are links in the HTML; an answer older than ten minutes is read again in the
 * browser. Rows flow across the two columns, so opening the rest only adds rows under them.
 */
export function CodesBand() {
  const [open, setOpen] = useState(false)
  const texts = useQuery({
    queryKey: hubCodesKey,
    queryFn: ({ signal }) => fetchHubCodesTexts(signal),
    staleTime: 10 * 60 * 1000,
  })
  // A failed read, even a later refetch over an earlier answer and while it waits to retry, links nothing and counts
  // nothing (Codex, rounds 1 and 2). An ordinary refetch keeps the rows, so they do not flicker.
  const served = texts.isError || texts.failureCount > 0 ? undefined : texts.data
  // The older forms' dates, read apart: the rows and their links do not wait on them, and a failed read only leaves
  // those rows without a date, never counting as the texts read failing.
  const forms = served ? olderForms(served) : []
  const dates = useQuery({
    queryKey: hubCodesDatesKey(forms),
    queryFn: ({ signal }) => fetchHubCodesFormDates(forms, signal),
    enabled: forms.length > 0,
    staleTime: 10 * 60 * 1000,
  })
  const states = served ? new Map(HUB_CODES.map((code) => [code.actId, codeTextState(served.get(code.actId), dates.data?.get(code.actId) ?? null)])) : null
  const shown = open ? HUB_CODES : HUB_CODES.slice(0, HUB_CODES_SHOWN_FIRST)
  const total = HUB_CODES.length
  const linked = states ? linkedCount([...states.values()]) : null
  const undated = states ? [...states.values()].some((state) => state.kind === 'older' && state.date === null) : false

  // The count is of the links, the one thing the band asserts, the older forms' among them (owner, 13 December 2026:
  // "Link all 16"); a code with no text here is not counted, as it is not linked. „each with its form's date" only
  // while every linked row has one: the count waits while an older form's date is read, and is said without that
  // clause when the read fails. One sentence for any count, so no agreement.
  let lede
  if (linked !== null && undated && dates.isLoading) {
    lede = <PendingBar className="w-3/5" />
  } else if (linked !== null && undated) {
    lede = (
      <Trans>
        Legătura duce la text pentru <Figure>{linked}</Figure> din {total}.
      </Trans>
    )
  } else if (linked !== null) {
    lede = (
      <Trans>
        Legătura duce la text pentru <Figure>{linked}</Figure> din {total}, fiecare cu data formei lui.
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
          {t`Data e a formei pe care o afișează pagina actului; Portalul Legislativ poate lista între timp consolidări mai noi. Când cea mai nouă formă a unui act nu are încă text aici, pagina lui arată cea mai recentă formă cu text și spune că nu este versiunea curentă. Un act fără niciun text aici nu are legătură.`}
        </p>
      }
    >
      {texts.isError ? <BandNote error={texts.error} onRetry={() => void texts.refetch()} /> : null}
      <ul id={LIST_ID} className="grid gap-x-10 border-t border-border/70 lg:grid-cols-2" data-testid="legal-hub-codes">
        {shown.map((code) => (
          <li key={code.actId} className="border-b border-border/70">
            <CodeRow code={code} state={states?.get(code.actId) ?? null} pending={texts.isPending} datePending={dates.isLoading} />
          </li>
        ))}
      </ul>
      <button type="button" aria-expanded={open} aria-controls={LIST_ID} onClick={() => setOpen((value) => !value)} className={MORE_LINK_CLASS}>
        {open ? t`Arată mai puține` : t`Arată toate cele ${total}`}
      </button>
    </Band>
  )
}

/**
 * Whether the HTML may link the code: the server holds back the link of an act whose page is not in search. A reader has
 * every link, from the moment the page is the browser's.
 */
function useLinkedInHtml(actId: string): boolean {
  const queryClient = useQueryClient()
  return useHydrated() || !queryClient.getQueryData<readonly string[]>(hubCodesHeldKey)?.includes(actId)
}

/** A row: the name (a link when its act page shows a text), the act under it, the text's state beside it (under it on a phone). */
function CodeRow({
  code,
  state,
  pending,
  datePending,
}: {
  readonly code: HubCode
  readonly state: CodeTextState | null
  readonly pending: boolean
  readonly datePending: boolean
}) {
  const { i18n } = useLingui()
  const linked = useLinkedInHtml(code.actId) && linksToActPage(state)
  const body = (
    <>
      <span className="min-w-0">
        <span className={cn('block text-sm font-medium text-foreground', linked && 'underline-offset-4 group-hover:underline')}>{i18n._(code.name)}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{i18n._(code.citation)}</span>
      </span>
      <CodeState state={state} pending={pending} datePending={datePending} />
    </>
  )
  const rowClass = 'grid grid-cols-1 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-4'
  return linked ? (
    <Link to="/legislation/acts/$actId" params={{ actId: code.actId }} search={keepLanguage as never} className={cn(rowClass, 'group -mx-2 px-2 transition-colors hover:bg-muted/40')}>
      {body}
    </Link>
  ) : (
    <div className={rowClass}>{body}</div>
  )
}

/**
 * The text's state as a small mark and its words (a filled dot: the canonical text here, dated; an amber dot: an
 * older form, not the current version; a ring: no text here), and under a dated one, when the Portal lists newer
 * versions, a word saying so. Nothing when unknown.
 */
function CodeState({ state, pending, datePending }: { readonly state: CodeTextState | null; readonly pending: boolean; readonly datePending: boolean }) {
  const { i18n } = useLingui()
  if (state === null) return pending ? <PendingBar className="w-24 text-xs" /> : <span />
  if (state.kind === 'unknown') return <span />
  if (state.kind === 'older') return <OlderFormState state={state} pending={datePending} />
  const dated = state.kind === 'dated'
  const date = dated ? formatLegalDate(state.date, i18n.locale) : ''
  const line = (
    <span className={STATE_LINE}>
      <span className={cn(MARK, dated ? 'bg-emerald-600' : 'border border-muted-foreground/70')} aria-hidden="true" />
      {dated ? t`Text din ${date}` : t`Textul la zi nu e încă aici`}
    </span>
  )
  if (!dated || !state.newerOnPortal) return line
  return (
    <span className={STATE_STACK}>
      {line}
      <NewerOnPortalMark newerOnPortal={state.newerOnPortal} />
    </span>
  )
}

/**
 * An older form, which its act page shows as the latest has no text yet (owner, 13 December 2026: "Link all 16"): an
 * amber dot, the caution colour of the page's own notice, the form's date, and the page's words, „nu este versiunea
 * curentă", so the band and the page say the same. The date's place is held while it is read; when the read fails, the
 * words alone.
 */
function OlderFormState({ state, pending }: { readonly state: Extract<CodeTextState, { kind: 'older' }>; readonly pending: boolean }) {
  const { i18n } = useLingui()
  const mark = <span className={cn(MARK, 'bg-status-partial-fg')} aria-hidden="true" />
  if (state.date === null && !pending) {
    return (
      <span className={STATE_LINE}>
        {mark}
        {t`Nu este versiunea curentă`}
      </span>
    )
  }
  const date = state.date === null ? null : formatLegalDate(state.date, i18n.locale)
  return (
    <span className={STATE_STACK}>
      <span className={STATE_LINE}>
        {mark}
        {date !== null ? t`Text din ${date}` : <PendingBar className="w-24" />}
      </span>
      <span className="text-xs text-muted-foreground">{t`nu este versiunea curentă`}</span>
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
