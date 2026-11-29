import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useLingui } from '@lingui/react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { ChangesBand } from '@/features/legal/components/hub/legislation-hub-bands'
import { HubFiguresBand } from '@/features/legal/components/hub/legislation-hub-head'
import { Band, BandNote, Figure, PendingBar } from '@/features/legal/components/hub/legislation-hub-parts'
import { formatLegalDate } from '@/features/legal/lib/legal-format'
import { cn } from '@/lib/utils'
import { fetchCodesTexts } from './codes.api'
import { CODES, CODES_SHOWN_FIRST, codeTextState, currentCount, type CodeEntry, type CodeTextState } from './codes.model'

/**
 * The codes band in its place on the hub: under the key figures, over the latest changes (owner, 29 November 2026:
 * layout A, all 16 with „Arată toate", the most relevant first, good on a desktop and on a phone). Live reads.
 */
export function CodesPrototype() {
  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <section className="border-b bg-muted/20" aria-label="Cifre-cheie">
        <RuledFrame>
          <HubFiguresBand />
        </RuledFrame>
      </section>
      <CodesBand />
      <ChangesBand />
    </div>
  )
}

export function CodesBand() {
  const [open, setOpen] = useState(false)
  const texts = useQuery({
    // Its own key: the hub's band reads the same acts through the mock/live dispatcher (Codex, round 1).
    queryKey: ['legal', 'prototype', 'codes'] as const,
    queryFn: ({ signal }) => fetchCodesTexts(signal),
    staleTime: 10 * 60 * 1000,
  })
  const stateOf = (code: CodeEntry): CodeTextState | null => (texts.data ? codeTextState(texts.data.get(code.actId) ?? null) : null)
  const shown = open ? CODES : CODES.slice(0, CODES_SHOWN_FIRST)
  const current = texts.data ? currentCount(CODES.map((code) => codeTextState(texts.data.get(code.actId) ?? null))) : null

  return (
    <Band
      id="coduri"
      title="Codurile și legile de bază"
      lede={
        current !== null ? (
          <>
            <Figure>{current}</Figure> din {CODES.length} au aici textul la zi; celelalte îl vor avea când ajunge în corpus.
          </>
        ) : texts.error ? (
          'Constituția, codurile și legile pe care le caută cei mai mulți.'
        ) : (
          <PendingBar className="w-3/5" />
        )
      }
      infoLabel="Despre coduri"
      info={
        <p>
          Textul la zi e cea mai nouă formă a actului, cu toate modificările. Un act al cărui text la zi nu e încă în corpus nu are legătură: pagina lui ar
          arăta un text vechi sau niciunul. Starea se citește din corpus la fiecare vizită.
        </p>
      }
    >
      {texts.error ? <BandNote error={texts.error} onRetry={() => void texts.refetch()} /> : null}
      <ul id="legal-hub-codes-list" className="grid gap-x-10 border-t border-border/70 lg:grid-cols-2" data-testid="legal-hub-codes">
        {shown.map((code) => (
          <li key={code.actId} className="border-b border-border/70">
            <CodeRow code={code} state={stateOf(code)} />
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="legal-hub-codes-list"
        onClick={() => setOpen((value) => !value)}
        className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-9"
      >
        {open ? 'Arată mai puține' : `Arată toate cele ${CODES.length}`}
      </button>
    </Band>
  )
}

/** A row: the name (a link only when the current text is here), the act under it, the text's state beside it (under it on a phone). */
function CodeRow({ code, state }: { readonly code: CodeEntry; readonly state: CodeTextState | null }) {
  const { i18n } = useLingui()
  const linked = state?.kind === 'current'
  const body = (
    <>
      <span className="min-w-0">
        <span className={cn('block text-sm font-medium text-foreground', linked && 'underline-offset-4 group-hover:underline')}>{code.name}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{code.citation}</span>
      </span>
      <span className="text-xs text-muted-foreground sm:text-right">
        {state === null ? (
          <PendingBar className="w-24" />
        ) : state.kind === 'current' ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
            Text din {formatLegalDate(state.date, i18n.locale)}
          </span>
        ) : state.kind === 'missing' ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full border border-muted-foreground/70" aria-hidden="true" />
            Textul la zi nu e încă aici
          </span>
        ) : null}
      </span>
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
