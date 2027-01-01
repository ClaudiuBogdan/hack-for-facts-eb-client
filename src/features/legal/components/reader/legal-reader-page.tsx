/**
 * The act READING LAYOUT — the body of `/legislation/acts/$actId`.
 *
 * One page, portal-legislativ-shaped (user decision 2026-08-10: the text is
 * not a separate route), with the TEXT as the main content (user decision
 * 2026-08-11): a left nav carrying only the served Cuprins, and a main column
 * that runs lead (the summary card, warnings folded in) → the full text
 * (headingless — the page header is its masthead, and the text's own leading
 * masthead lines hide exactly where the header provably repeats them, see
 * `lib/tldf/masthead.ts`) → the fișa (detail bands, passed in as the `fisa`
 * slot) at the bottom. Composes
 * the four committed layers: the render transport (classified failures,
 * mock/live), the mark-slicing engine, the fidelity-gated block renderer, and
 * the served outline (TOC + `?nod=` deep links). What the text section shows
 * IS the proven clean text; everything else on the page is chrome around that
 * claim.
 *
 * CHUNKED DOCUMENTS are never an infinite scroller hiding extent: the
 * manifest declares "partea N din M" up front, groups load progressively
 * (IntersectionObserver sentinel plus a scroll check, so a reader who jumps
 * past the loaded end still gets the rest, with an explicit button as the
 * universal fallback), and a failed group offers retry INLINE without discarding what
 * already renders. A `?nod=` deep link auto-chains groups IN ORDER up to the
 * one holding its target — never out of order, so content cannot land above
 * the viewport and shift the reading position.
 *
 * FAILURE STATES ARE CONTENT, not apologies: "no servable text",
 * "restricted", "inconsistent" and "transport" each render their own fact,
 * and only retryable ones offer a retry. The portal source link is the
 * escape hatch on every one of them. An outline failure degrades to a
 * nav-less text — it never blocks the text.
 *
 * `?doc=` reads a specific non-canonical expression — an opaque id: a Portal
 * page id on the legacy source, `f<form_id>` on legal_v2, where an old page id
 * from a shipped link still resolves (`resolveDocOverride`). A version
 * selector heads the text, and a Portal consolidation's text always carries
 * the consolidation banner (LEG-X3AV). `?nod=` (a
 * document_nodes PATH) resolves against the served outline; scroll-position
 * sync highlights the TOC entry only and never writes the URL back (the
 * copy/share mechanism is selecting a TOC entry, not scrolling).
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { flushSync } from 'react-dom'
import { useLingui } from '@lingui/react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ExternalLink, TriangleAlert } from 'lucide-react'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { createLogger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import type { LegalActDetail, LegalOutlineEntry } from '@/schemas/legal'
import { useQueryClient } from '@tanstack/react-query'
import { useLegalActAgentTools } from '../../agent/use-legal-act-agent-tools'
import { fetchLegalRender } from '../../api/legal-render-api'
import { useAwayFromHead } from '../../hooks/use-away-from-head'
import { useLeftAtStart } from '../../hooks/use-left-at-start'
import { useLegalOutline } from '../../hooks/use-legal-outline'
import { legalRenderQueryKey, useLegalRender, type LegalRenderRead } from '../../hooks/use-legal-render'
import { useLegalResolveDocument } from '../../hooks/use-legal-resolve-document'
import {
  isTextNotYetAvailable,
  LegalRenderFailureError,
} from '../../lib/legal-render-error'
import type { LegalRenderFailure } from '../../lib/legal-render-error'
import { headPublication, portalAddress } from '../../lib/act-facts'
import { CONTENTS_FOLD_FROM, isArticleEntry } from '../../lib/legal-outline'
import {
  defaultReadingOf,
  findVersion,
  isConsolidationVersion,
  resolveDocOverride,
  namedNewestUnavailable,
  shownVersionDate,
  versionName,
  withServedForm,
} from '../../lib/legal-versions'
import { ActDefaultNotices } from '../act-default-notices'
import { isWithheld } from '../../lib/act-withheld'
import { legalIssuerLabel } from '../../lib/legal-vocabulary'
import { splitMasthead } from '../../lib/tldf/masthead'
import type { MastheadFactsInHeader, MastheadSplit } from '../../lib/tldf/masthead'
import { FOLDED_NOTE_ATTR, revealFoldedNote } from '../../lib/tldf/folded-note'
import { domAnchorForPath, resolveNod } from '../../lib/tldf/nod-resolve'
import type { TldfChunkPayload, TldfManifestPayload } from '../../lib/tldf/types'
import { ACT_COLUMN, ACT_GRID, ACT_GRID_THREE, ACT_TITLE_ID } from './act-page-grid'
import { ActReadingBar, ActToStartButton } from './act-reading-bar'
import { ActTextAbout } from './act-text-about'
import { chunkedReaderKey } from './chunked-reader-key'
import { ContentsRecordLink, GoToArticle, LegalReaderToc } from './legal-reader-toc'
import { TldfBlocksView } from './tldf-blocks'
import { keepActView } from '../../lib/link-language'

/** The articles from which the contents' box carries the field that jumps to one. */
const JUMP_FROM = 8

type Props = {
  readonly act: LegalActDetail
  /**
   * The page lead — the plain-language summary, no heading. As a function it is
   * told whether the act's warnings are its to show: they are, only when the
   * box about the text shown (which wears them) is not on the page.
   */
  readonly lead: React.ReactNode | ((placement: { readonly withWarnings: boolean }) => React.ReactNode)
  /**
   * The act's warnings, as rows: worn by the box about the text shown whenever
   * it is on the page (the reading column below 88rem, the right column from
   * there), so they are said once at any width.
   */
  readonly warnings?: React.ReactNode
  /**
   * The fișa — the detail accordion, rendered under its own section H2. As a function it is told which of the act's
   * versions the address asks for, as the reader resolved it: `ownDocumentId` is the act's own document id (an old
   * page id on legal_v2 is looked up first), or null when the address asks for none or for one that was refused.
   */
  readonly fisa: React.ReactNode | ((text: { readonly ownDocumentId: string | null }) => React.ReactNode)
  /**
   * `?doc=` — read this expression instead of the canonical document. Honoured
   * only when it is one of `act.documents`; another act's document is refused.
   */
  readonly docOverride?: string
  /** `?nod=` — a document_nodes PATH deep link into this text. */
  readonly nod?: string
  /** The act is open (`legalActAccess`) or one of the main codes (`knownAs`): only then is its quoting tool offered. */
  readonly quotable?: boolean
  /** What stands between the act's head and the reading bar, after the way past it to the text. */
  readonly underHead?: React.ReactNode
  /**
   * Fires when the text's masthead is split off: the act's subject
   * ("privind achizițiile publice") completes the page header's den line —
   * the header is this text's masthead now (user decision 2026-08-11), and
   * the subject exists nowhere in the act's metadata — and `lifted` tells
   * the fișa's provenance notes to DISCLOSE the move (the body no longer
   * repeats the official opening lines, and that must be said somewhere).
   * Called with `null` when the expression changes.
   */
  readonly onMasthead?: (
    info: { readonly subject: string | null; readonly lifted: boolean } | null,
  ) => void
}

/**
 * The deep link's passing highlight, important: a note nested in a note would
 * otherwise lose it to the parent note's `[&_[data-kind=nota]]:bg-transparent`.
 * A light tint of the text's own colour: the theme's `accent` is black on the
 * light theme, and 60% of it hid the very passage it pointed at. The block's
 * own text takes the full text colour for as long: muted small print on the
 * tint would fall under 4.5:1.
 */
/** The text's article: a jump to it lands under the sticky reading bar and not behind it. */
const READER_CONTENT = 'scroll-mt-16'

/**
 * The height each text served in one piece last had on the page, by the document asked for: its place is held while the
 * text of a new opening is awaited, so that Back lands where the reader left. A long text comes in parts, the first one
 * alone at first, and holds no place. A number alone; nothing of the text is kept.
 */
const TEXT_HEIGHTS = new Map<string, number>()

/** Stands for the document while an old page id in the address of an act is looked up; no document has such an id. */
const lookupOf = (actId: string, pageId: string | null) => `looked-up:${actId}:${pageId ?? ''}`

const NOD_HIGHLIGHT = ['bg-foreground/10!', 'text-foreground!'] as const

/** A nod's block on the page, preferring the exact path over its outline anchor. */
const nodTargetOf = (nod: string, anchorPath: string): HTMLElement | null =>
  document.getElementById(domAnchorForPath(nod)) ?? document.getElementById(domAnchorForPath(anchorPath))

/** Scroll to a nod's block. */
function scrollToNodTarget(nod: string, anchorPath: string): boolean {
  const target = nodTargetOf(nod, anchorPath)
  if (target === null) return false
  // A folded note of the Portal that holds the target opens first: a target
  // near its start would be reached without the clipped box scrolling at all.
  // Its control commits the opening at once (`flushSync`), which React refuses
  // inside an effect — where a deep link lands — so the opening and the
  // scroll then wait for the effect to end.
  const reveal = () => {
    revealFoldedNote(target)
    target.scrollIntoView({ block: 'start' })
  }
  if (target.closest(`[${FOLDED_NOTE_ATTR}="closed"]`) !== null) queueMicrotask(reveal)
  else reveal()
  target.classList.add(...NOD_HIGHLIGHT)
  window.setTimeout(() => target.classList.remove(...NOD_HIGHLIGHT), 1600)
  return true
}

export function ActReadingLayout({
  act,
  lead,
  warnings,
  fisa,
  docOverride,
  nod,
  quotable = false,
  underHead,
  onMasthead,
}: Props) {
  // `?doc=` must name an expression OF THIS ACT. Any other document id is
  // refused, never rendered under this act's header, summary and official
  // link (I-17: `?doc=54260` put the 1886 Berne Convention under CNSU 2022).
  // On legal_v2 an old numeric page id from a shipped link is resolved by the
  // server's act-scoped lookup (`LegalAct.resolveDocument`), and its answer
  // is kept only when it names one of this act's versions — otherwise the
  // default text is read, with the notice. Nothing renders while it resolves:
  // the default text must not flash in and then be replaced.
  // The default text: the canonical (current) form, or — when the latest
  // form has no text (legal_v2 `latest_not_available`) — the latest form
  // that has one, shown as NOT the current version.
  const defaultReading = defaultReadingOf(act)
  const canonicalId = defaultReading.documentId
  const resolution = docOverride === undefined ? null : resolveDocOverride(act, docOverride)
  const probeId = resolution?.kind === 'probe' ? resolution.documentId : null
  const resolved = useLegalResolveDocument(act.actId, probeId)
  const resolvedId = probeId !== null ? (resolved.data ?? null) : null
  const probeOwn =
    resolvedId !== null && act.documents.some((d) => d.documentId === resolvedId)
  const probePending = probeId !== null && resolved.isPending
  const probeRefused = probeId !== null && !probePending && !probeOwn
  const ownId = resolution?.kind === 'own' ? resolution.documentId : probeOwn ? resolvedId : null
  const documentId = probePending ? null : (ownId ?? canonicalId)
  // legal_v2 renders revalidate on every mount (no-store; content can be
  // withdrawn) — legacy generations stay fresh for 30 minutes.
  const answer = useLegalRender(documentId, { legalV2: act.dataSource === 'legal_v2' })
  // A later part refused: the text was closed while it was read. The parts on the page go too, as when the first answer
  // is a refusal, until the document is opened again; the contents are an answer of their own, and stay. A part that
  // only failed leaves the others in place.
  const [refused, setRefused] = useState<RefusedText | null>(null)
  if (refused !== null && refused.documentId !== documentId) setRefused(null)
  // Drawn at once: nothing of the text is on the page when the next question of an agent comes.
  const refuse = useCallback((text: RefusedText) => flushSync(() => setRefused(text)), [])
  const render: LegalRenderRead =
    refused !== null && refused.documentId === documentId
      ? { isSuccess: false, isError: true, isLoading: false, data: undefined, error: refused.error, refetch: answer.refetch }
      : answer
  const override = ownId ?? undefined
  const foreignDoc = resolution?.kind === 'foreign' || probeRefused
  // A `?nod=` belongs to the `?doc=` it came with: when that document is refused, the default text is another
  // version, where the same path may name another provision. It is then neither resolved, scrolled to, marked
  // nor said to be missing (review astra-client-11).
  const targetNod = foreignDoc ? undefined : nod
  // The version on screen. The render's `servedForm` (legal_v2 REST meta) is
  // the authoritative account of the text actually served; the version list
  // fills in what it lacks.
  const shownId = render.data?.servedForm?.documentId ?? render.data?.documentId ?? documentId
  const shownVersion = withServedForm(findVersion(act, shownId), render.data?.servedForm ?? null)
  const sourceUrl = shownVersion?.sourceUrl ?? act.officialTextUrl
  const showConsolidationBanner =
    render.isSuccess && shownVersion !== null && isConsolidationVersion(shownVersion)
  const showsDefault = documentId !== null && documentId === canonicalId
  const notCurrentDefault = showsDefault && defaultReading.basis === 'latest_available'
  const onlyReadableDefault = showsDefault && defaultReading.basis === 'only_readable'
  const outlineQuery = useLegalOutline(documentId)
  const outline = useMemo(() => outlineQuery.data ?? [], [outlineQuery.data])
  const navigate = useNavigate()

  /** Bumped whenever text blocks land in the DOM (envelope render, chunk load). */
  const [domVersion, setDomVersion] = useState(0)
  const [activePath, setActivePath] = useState<string | null>(null)
  // The folded contents keep the last place open while the reader is in no place of the outline (between two
  // blocks, in the record): the branch they were in does not shut behind them.
  const [openPath, setOpenPath] = useState<string | null>(null)
  if (activePath !== null && activePath !== openPath) setOpenPath(activePath)
  const [nodMissed, setNodMissed] = useState(false)
  const scrolledForRef = useRef<string | null>(null)
  /** Holds the text, or what stands in its place. */
  const placeRef = useRef<HTMLDivElement>(null)
  // Another text: its places are its own. Declared before the effect that lands a `?nod=`, which then sets the place.
  // The landing done there is forgotten too: back to a text at the place it was left (A at x, B, then A at x again
  // through history) is a landing of its own (Codex review, round 2).
  useEffect(() => {
    setActivePath(null)
    setOpenPath(null)
    scrolledForRef.current = null
  }, [documentId])

  const manifest =
    render.data !== undefined && render.data.kind === 'manifest' ? render.data.tldf : null

  // `?nod=` resolution over the served outline (null until both arrive).
  const nodResolution = useMemo(() => {
    if (targetNod === undefined || outline.length === 0) return null
    return resolveNod(targetNod, outline, manifest?.chunks)
  }, [targetNod, outline, manifest])

  // Deep-link scroll: retried on every DOM growth until the anchor exists
  // (on chunked documents the target group may still be loading). When the
  // outline gives no resolution — 46.694 paragraph_stream documents serve an
  // EMPTY outline yet render real block ids — the nod itself is tried as a
  // direct DOM anchor, so a shared link still lands. The intent is keyed by
  // DOCUMENT and nod: the same nod on a different `?doc=` is a new scroll,
  // and there is no separate reset effect to erase a fresh landing.
  const scrollIntentKey = `${documentId ?? ''}::${targetNod ?? ''}`
  // Back to a text whose place is held (`TEXT_HEIGHTS`): the router puts the reader where they left, and the provision
  // this opening's address names does not pull them away when the text comes. A link to it opens at the top, and lands.
  // A reader who left at the very start (`useLeftAtStart`) needs no place held, of any text.
  // The page stays mounted from one act or version to the next, so each document opened is asked about, before its own
  // height is kept. While an old page id is looked up no place is held: only a return to the start is then known. (A text
  // drawn at once from the cache, legacy only, comes before the router's move, which then has the last word.)
  const anchorPath = nodResolution?.entry.path ?? targetNod
  const leftAtStart = useLeftAtStart(
    scrollIntentKey,
    () => render.isSuccess && targetNod !== undefined && anchorPath !== undefined && nodTargetOf(targetNod, anchorPath) !== null,
  )
  const reopenedRef = useRef<{ readonly intent: string; readonly atStart: boolean } | null>(null)
  const openedRef = useRef<string | null | undefined>(undefined)
  useLayoutEffect(() => {
    const before = openedRef.current
    const lookup = lookupOf(act.actId, probeId)
    openedRef.current = probePending ? lookup : documentId
    if (before === openedRef.current) return
    const held = documentId !== null && before !== lookup && TEXT_HEIGHTS.has(documentId)
    reopenedRef.current = leftAtStart || held ? { intent: scrollIntentKey, atStart: leftAtStart } : null
  }, [act.actId, documentId, leftAtStart, probeId, probePending, scrollIntentKey])
  useEffect(() => {
    const reopened = reopenedRef.current
    const returned = render.isSuccess && reopened?.intent === scrollIntentKey && (reopened.atStart || window.scrollY > 0)
    const found = targetNod !== undefined && anchorPath !== undefined && nodTargetOf(targetNod, anchorPath) !== null
    // A provision that only the contents can place is found when they come: a return stands until then.
    if (render.isSuccess && (found || !returned)) reopenedRef.current = null
    if (targetNod === undefined || anchorPath === undefined) return
    if (scrolledForRef.current === scrollIntentKey) return
    if (returned) {
      if (found) scrolledForRef.current = scrollIntentKey
      return
    }
    if (scrollToNodTarget(targetNod, anchorPath)) {
      scrolledForRef.current = scrollIntentKey
      setActivePath(anchorPath)
      setNodMissed(false)
    }
  }, [anchorPath, scrollIntentKey, targetNod, nodResolution, domVersion, render.isSuccess])

  // An unresolvable nod is an honest notice, never a guessed scroll — but
  // only once the page can actually judge: outline answered, text actually
  // ON SCREEN (a manifest with all slots pending has rendered nothing —
  // domVersion counts real block commits), no anchor landed. (Chunked
  // no-outline docs cannot chain to an unloaded group without an outline;
  // the notice is the honest answer for a target beyond the loaded extent.)
  const renderSettled =
    render.isSuccess && (render.data.kind !== 'manifest' || domVersion > 0)
  const outlineSettled = outlineQuery.isSuccess || outlineQuery.isError
  useEffect(() => {
    setNodMissed(
      targetNod !== undefined &&
        renderSettled &&
        outlineSettled &&
        nodResolution === null &&
        scrolledForRef.current !== scrollIntentKey &&
        document.getElementById(domAnchorForPath(targetNod)) === null,
    )
  }, [targetNod, scrollIntentKey, renderSettled, outlineSettled, nodResolution, domVersion])

  // Scroll-position sync: highlight the TOC entry of the heading nearest the
  // top of the viewport. Highlight only — never a URL writeback.
  useEffect(() => {
    if (outline.length === 0 || typeof IntersectionObserver === 'undefined') return
    // The observer reports changes only, so the blocks under the band are kept: the place is the last of them in
    // the outline's order (an article inside its chapter), and none when the band holds no block of the outline
    // (the reader is past the text, in the record): the bar then stops naming the last article read.
    const order = new Map(outline.map((entry, index) => [domAnchorForPath(entry.path), index]))
    const inBand = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inBand.add(entry.target.id)
          else inBand.delete(entry.target.id)
        }
        let last = -1
        for (const id of inBand) last = Math.max(last, order.get(id) ?? -1)
        setActivePath(last >= 0 ? (outline[last]?.path ?? null) : null)
      },
      { rootMargin: '0% 0% -75% 0%' },
    )
    for (const id of order.keys()) {
      const el = document.getElementById(id)
      if (el !== null) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [outline, domVersion])

  const onTocSelect = useCallback(
    (entry: LegalOutlineEntry, options?: { readonly deferScroll?: boolean }) => {
      void navigate({
        to: '.',
        // After a refused `?doc=`, the provision is chosen in the text on show: that text's id goes with it, so the
        // choice survives a reload and is resolved (and its chunk loaded) like any link (review astra-client-12).
        search: (prev: Record<string, unknown>) => ({ ...prev, ...(foreignDoc && documentId !== null ? { doc: documentId } : {}), nod: entry.path }),
        replace: true,
        resetScroll: false,
      })
      // Same-nod reselection still deserves a scroll, also while the text of a return is awaited.
      scrolledForRef.current = null
      reopenedRef.current = null
      // The branch chosen opens at once; the place is lit only once the reader is there. A provision whose part of
      // the text has not loaded is reached (and lit) by the landing above when it arrives, and one that never
      // arrives is never named as the place (Codex review, round 2).
      setOpenPath(entry.path)
      const land = () => {
        if (scrollToNodTarget(entry.path, entry.path)) setActivePath(entry.path)
      }
      // From the phone's sheet the scroll waits a frame, until the closing sheet has let go of the page's scroll.
      if (options?.deferScroll === true) requestAnimationFrame(land)
      else land()
    },
    [navigate, foreignDoc, documentId],
  )

  // An entry's own address, for a new tab or a copied link: the same `?doc=`
  // and `?nod=` a choice in the contents writes, over whatever else the
  // address holds, and written by the router's own serializer. A path such
  // as `0.1` or `1` reads back as a number unless it is quoted, and the
  // route refuses a `nod` that is not text (Codex review, 26 November 2026).
  // Each entry's address is written once for an address: moving the lit place re-renders a long contents, and
  // must not serialize every entry's search again (Codex review, round 2).
  const addressSearch = useRouterState({ select: (state) => state.location.search as Record<string, unknown> })
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const linkSearch = useMemo(
    () => ({ ...addressSearch, doc: (foreignDoc ? documentId : docOverride) ?? undefined }),
    [addressSearch, foreignDoc, documentId, docOverride],
  )
  const tocHref = useMemo(() => {
    const written = new Map<string, string>()
    return (entry: LegalOutlineEntry) => {
      let href = written.get(entry.path)
      if (href === undefined) {
        href = stringifyAppSearch({ ...linkSearch, nod: entry.path })
        written.set(entry.path, href)
      }
      return href
    }
  }, [linkSearch])
  // The record's address for a new tab: the text on show, without the place, so the new tab stays at the record
  // instead of being taken back to the provision when its part of the text arrives (Codex review, round 2).
  const recordHref = `${pathname}${stringifyAppSearch({ ...linkSearch, nod: undefined })}#act-fisa`

  // The contents: folded or whole (a long outline starts folded until the
  // reader chooses), and the phone's sheet that carries them.
  const [folded, setFolded] = useState<boolean | null>(null)
  const collapsed = folded ?? outline.length > CONTENTS_FOLD_FROM
  const [sheetOpen, setSheetOpen] = useState(false)
  const onSheetSelect = useCallback(
    (entry: LegalOutlineEntry) => {
      setSheetOpen(false)
      onTocSelect(entry, { deferScroll: true })
    },
    [onTocSelect],
  )
  const toRecord = useCallback((fromSheet: boolean) => {
    setSheetOpen(false)
    const go = () => document.getElementById('act-fisa')?.scrollIntoView({ block: 'start' })
    if (fromSheet) requestAnimationFrame(go)
    else go()
  }, [])

  // In a long contents the lit place is kept in sight, inside the box only:
  // the box's own scroll is moved, never the window's (`scrollIntoView` would
  // move both).
  useEffect(() => {
    if (activePath === null) return
    const box = document.querySelector('[data-act-contents]')
    const lit = box?.querySelector('[aria-current=location]')
    if (box == null || lit == null) return
    const frame = box.getBoundingClientRect()
    const mark = lit.getBoundingClientRect()
    if (mark.top < frame.top + 8 || mark.bottom > frame.bottom - 48) box.scrollTop += mark.top - frame.top - frame.height / 2
  }, [activePath, collapsed, outline])

  // The ways back to the act's start show once its head has left the screen.
  // At once, not as a glide (a code is a hundred screens long), and the focus
  // goes to the act's title.
  const { markerRef, away } = useAwayFromHead()
  const toStart = useCallback(() => {
    window.scrollTo({ top: 0 })
    document.getElementById(ACT_TITLE_ID)?.focus({ preventScroll: true })
  }, [])

  const onDomGrowth = useCallback(() => setDomVersion((v) => v + 1), [])

  // The VALUES the page header above actually displays — the text's leading
  // masthead lines hide only behind an exact-fact match against these (user
  // decision 2026-08-11: the header owns the act's identity). On a `?doc=`
  // override nothing hides: the header describes the canonical act, and an
  // alternate expression's masthead (a republicare's, say) may legitimately
  // differ. Must assemble EXACTLY what ActDetailHeader renders — a value the
  // header does not show must arrive here as null.
  const mastheadFacts = useMemo<MastheadFactsInHeader>(() => {
    if (override !== undefined) {
      return { den: null, issuerLabel: null, issueNumber: null, issueDate: null }
    }
    const publication = headPublication(act)
    return {
      den: act.canonical?.den ?? null,
      issuerLabel: act.issuerSlug !== null ? legalIssuerLabel(act.issuerSlug) : null,
      issueNumber: publication?.issueNumber ?? null,
      // The day the header's "din <date>" fragment displays: a bare issue
      // number identifies nothing (MO numbering restarts every year).
      issueDate: publication?.issueDate ?? null,
    }
  }, [act, override])

  // The masthead split of whatever text is actually on screen goes up to
  // the page (header subject + provenance disclosure). Reset when the
  // expression changes — one text's lift must not describe another.
  useEffect(() => {
    onMasthead?.(null)
  }, [documentId, onMasthead])
  const handleMasthead = useCallback(
    (split: MastheadSplit) => {
      onMasthead?.({ subject: split.subject, lifted: split.lifted })
    },
    [onMasthead],
  )

  // Envelope documents split synchronously from the payload; chunked ones
  // report from group 0 inside ChunkedReader.
  const envelopeSplit = useMemo(
    () =>
      render.data !== undefined && render.data.kind === 'envelope'
        ? splitMasthead(render.data.tldf.blocks, mastheadFacts)
        : null,
    [render.data, mastheadFacts],
  )
  useEffect(() => {
    if (envelopeSplit !== null) handleMasthead(envelopeSplit)
  }, [envelopeSplit, handleMasthead])
  // No text, no lift: what an earlier answer gave the header goes with it, before the failure is drawn. The landing on a
  // `?nod=` is forgotten too: the text a retry brings is landed on again.
  useLayoutEffect(() => {
    if (!render.isError) return
    onMasthead?.(null)
    scrolledForRef.current = null
    reopenedRef.current = null
  }, [render.isError, onMasthead])
  // The height follows the text when a note opens or a phone is turned. Before the paint, so that the place of the next
  // document asked for is never measured as this one's.
  const inOnePiece = render.data?.kind === 'envelope'
  useLayoutEffect(() => {
    const place = placeRef.current
    if (!inOnePiece || documentId === null || place === null) return
    const keep = () => void TEXT_HEIGHTS.set(documentId, place.offsetHeight)
    keep()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(keep)
    observer.observe(place)
    return () => observer.disconnect()
  }, [inOnePiece, documentId])

  const { i18n } = useLingui()
  // The box about the text shown is on the page whenever a version is shown;
  // it then wears the warnings, and the lead does not.
  const about = shownVersion !== null
  const leadNode = typeof lead === 'function' ? lead({ withWarnings: !about }) : lead
  const outlinePending = probePending || (documentId !== null && outlineQuery.isPending)
  const jump = outline.filter(isArticleEntry).length >= JUMP_FROM

  // The act page's WebMCP tools (browser only, where `document.modelContext` exists): what this layout shows, each
  // state as it stands — a `?doc=` still resolving, refused or taken, the text and the contents loading, failed or
  // ready. A provision's words are read from the text rendered here; nothing is fetched for them.
  const langParam = addressSearch['lang']
  const queryClient = useQueryClient()
  useLegalActAgentTools({
    addressLang: langParam === 'en' || langParam === 'ro' ? langParam : null,
    act,
    requestedDoc: docOverride ?? null,
    requestedNod: nod ?? null,
    docRequest: docOverride === undefined ? 'none' : probePending ? 'resolving' : foreignDoc ? 'refused' : 'own',
    documentId,
    defaultReading,
    shown: shownVersion,
    // The edition the render served, as its meta names it: what a quote is cited from (never the version list's
    // metadata for an edition still loading).
    renderedDocumentId: render.isSuccess ? (render.data.servedForm?.documentId ?? render.data.documentId ?? null) : null,
    text: probePending
      ? { status: 'resolving' }
      : documentId === null
        ? { status: 'none' }
        : render.isError
          ? { status: 'failed', failure: render.error instanceof LegalRenderFailureError ? render.error.failure : { kind: 'transport', retryable: true } }
          : // Nothing is quoted from a text while it is asked for again: the answer may be that it is closed.
            render.isSuccess && !render.askedAgain
            ? { status: 'ready', parts: render.data.kind === 'manifest' ? render.data.tldf.chunks.length : null }
            : { status: 'loading' },
    textSettled: () => {
      const now = queryClient.getQueryState(legalRenderQueryKey(documentId ?? ''))
      return now?.status === 'success' && now.fetchStatus === 'idle' && now.data === render.data
    },
    outline: { status: outlineQuery.isError ? 'failed' : outlineQuery.isSuccess ? 'ready' : 'loading', entries: outline },
    nodMissed,
    quotable,
  })

  return (
    <div className="pb-24 print:pb-0">
      {/* Right under the act's head: the ways back to the start show once it has left the screen. */}
      <div ref={markerRef} aria-hidden />
      <a
        href="#act-text"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-background focus:px-3 focus:py-2"
      >
        <Trans>Sari la textul actului</Trans>
      </a>
      {underHead}

      <ActReadingBar
        citation={act.displayCitation}
        outline={outline}
        activePath={activePath}
        // A text that failed to load is not on the page: the bar names no version as shown.
        shownName={shownVersion === null || render.isError ? null : versionName(shownVersion.versionKind, shownVersionDate(act, shownVersion), i18n.locale)}
        shownDated={shownVersion !== null && shownVersionDate(act, shownVersion) !== null}
        about={about}
        away={away}
        onToStart={toStart}
        collapsed={collapsed}
        onToggleFold={() => setFolded(!collapsed)}
        sheetOpen={sheetOpen}
        onSheetOpenChange={setSheetOpen}
        sheetContents={
          <>
            <div className="p-4">
              {/* Keyed by the text: what was typed in the jump field, and its answer, belong to one version. */}
              <LegalReaderToc key={documentId ?? ''} entries={outline} activePath={activePath} onSelect={onSheetSelect} hrefFor={tocHref} touch collapsed={collapsed} openPath={openPath} />
            </div>
            <ContentsRecordLink touch href={recordHref} onGo={() => toRecord(true)} />
          </>
        }
      />

      {/* One grid for the contents, the reading column and, from 88rem, the
          box about the text shown. Its children keep ONE tree position each
          whether or not an outline exists or a version is shown — flipping
          between layouts would remount the reader and wipe already-loaded
          chunk state (measured: the TOC arriving mid-read reset a chunked
          document to part 1). Keys pin the reconciliation, and the cells are
          moved by grid placement, never by remounting. */}
      {/* No `items-start`: the side cells span every row, so their sticky
          boxes have room to travel alongside the whole read. The contents'
          column is UNCONDITIONAL even when the outline settles empty: the
          page header above sits on this same grid, so releasing the column
          would tear the header's left edge away from the text's. */}
      <div className={cn(ACT_GRID, ACT_GRID_THREE, 'pt-6 print:block print:max-w-none')}>
        {/* A plain cell: the contents inside are a named `nav`, and the page's one `aside` is the box about the text. */}
        <div key="nav" className={cn('hidden lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:block print:hidden', outline.length > 0 && '-mt-6')}>
          {outline.length > 0 ? (
            // A box hung from the reading bar, which is its head: the jump
            // field and the way to the record stay, the list scrolls between.
            <div className="sticky top-[3.125rem] flex max-h-[calc(100dvh-4rem)] flex-col overflow-hidden rounded-md rounded-t-none border border-t-0">
              {jump ? <GoToArticle key={documentId ?? ''} entries={outline} onSelect={onTocSelect} ruled /> : null}
              <div data-act-contents className="overflow-y-auto overscroll-contain px-3 py-3 [scrollbar-width:thin]">
                <LegalReaderToc entries={outline} activePath={activePath} onSelect={onTocSelect} hrefFor={tocHref} bare collapsed={collapsed} openPath={openPath} />
              </div>
              <ContentsRecordLink href={recordHref} onGo={() => toRecord(false)} />
            </div>
          ) : outlinePending ? (
            <div aria-hidden className="sticky top-16 space-y-3 pt-1">
              {['w-2/3', 'w-full', 'w-5/6', 'w-1/2'].map((width) => (
                <div key={width} className={cn('h-3.5 animate-pulse rounded bg-muted motion-reduce:animate-none', width)} />
              ))}
            </div>
          ) : outlineQuery.isError || !render.isSuccess ? null : (
            // Said of a text on the page only: an act with no text to show, or a text that failed to load, has its
            // own card in the reading column (Codex review, round 2).
            <p className="sticky top-16 text-sm leading-6 text-muted-foreground">
              <Trans>Acest text nu are un cuprins.</Trans>
            </p>
          )}
        </div>

        <div key="lead" className={cn(ACT_COLUMN, 'border-b pb-6 empty:hidden lg:col-start-2 lg:row-start-1')}>
          {leadNode}
        </div>

        {shownVersion !== null ? (
          <ActTextAbout
            key="about"
            act={act}
            shown={shownVersion}
            shownDocumentId={shownId}
            consolidation={showConsolidationBanner}
            // Another version than the page's default reading, by the edition actually shown (the render's served form
            // wins), not the one asked for (Codex, 9 December 2026): a `?doc=` naming the default, or one refused, shows
            // the default.
            chosenVersion={shownId !== canonicalId}
            textFailed={render.isError}
            {...(warnings !== undefined && { warnings })}
            className="lg:col-start-2 lg:row-start-2 min-[88rem]:col-start-3 min-[88rem]:row-span-3 min-[88rem]:row-start-1 min-[88rem]:-mt-6"
          />
        ) : null}

        {/* The page's one main landmark is the app's. */}
        <div key="content" className={cn(ACT_COLUMN, 'lg:col-start-2 lg:row-start-3 print:max-w-none')}>
          {/* No "Textul actului" heading (user decision 2026-08-11): the page
              header IS the text's masthead now, and the chrome between them
              only restated it. The section keeps its id — external links,
              the versions band and the skip link target #act-text, which is
              there also while there is no text. */}
          <section id="act-text" tabIndex={-1} aria-label={t`Textul actului`} className="scroll-mt-24 pt-5">
            {/* No standing fidelity caption (user decision 2026-08-12): the
                provenance story lives in the summary footer and the fișa.
                Only CONTEXTUAL notices render here; the version itself is
                named in the box about the text shown. */}
            <div className="space-y-4 pb-5 empty:hidden">
              {(outlineQuery.isError || docOverride !== undefined) && (
                <div className="space-y-1">
                  {outlineQuery.isError && (
                    <p className="text-xs leading-5 text-muted-foreground">
                      <Trans>
                        Cuprinsul nu s-a putut încărca — textul rămâne integral mai jos.
                      </Trans>
                    </p>
                  )}
                  {foreignDoc && (
                    <p role="status" className="text-xs leading-5 text-muted-foreground">
                      <Trans>
                        Documentul cerut nu aparține acestui act, așa că afișăm forma
                        textului afișată în mod normal.
                      </Trans>{' '}
                      <Link to="." search={keepActView as never} className="underline underline-offset-2 hover:text-foreground">
                        <Trans>Elimină parametrul din adresă</Trans>
                      </Link>
                    </p>
                  )}
                  {override !== undefined && (
                    <p className="text-xs leading-5 text-muted-foreground">
                      <Trans>Afișezi o versiune anume a textului.</Trans>{' '}
                      <Link to="." search={keepActView as never} className="underline underline-offset-2 hover:text-foreground">
                        <Trans>Revino la forma afișată în mod normal</Trans>
                      </Link>
                    </p>
                  )}
                </div>
              )}

              <ActDefaultNotices
                act={act}
                shown={shownVersion}
                notCurrentDefault={notCurrentDefault}
                onlyReadableDefault={onlyReadableDefault}
              />
            </div>

            <div ref={placeRef} style={{ minHeight: render.isLoading && documentId !== null ? TEXT_HEIGHTS.get(documentId) : undefined }}>
              {documentId === null && !probePending && <NoTextState act={act} sourceUrl={sourceUrl} />}
              {nodMissed && (
                <p role="note" className="mb-4 border-l-2 border-status-blocked-fg py-0.5 pl-4 text-sm font-medium leading-6 text-foreground">
                  <Trans>Nu am găsit fragmentul cerut în acest text.</Trans>
                </p>
              )}
              {((documentId !== null && render.isLoading) || probePending) && (
                // A skeleton at the serif's rhythm, not a bare grey line: it
                // reserves real height, so the fișa below doesn't leap
                // thousands of pixels when the text lands.
                <div role="status" aria-label={t`Se încarcă textul…`} className="space-y-4 pt-1">
                  {Array.from({ length: 14 }, (_, i) => (
                    <div
                      key={i}
                      className={cn(
                        'h-4 animate-pulse rounded-sm bg-muted',
                        i % 5 === 4 ? 'w-2/3' : i % 3 === 0 ? 'w-11/12' : 'w-full',
                      )}
                    />
                  ))}
                </div>
              )}
              {render.isError && (
                <RenderFailureCard
                  error={render.error}
                  sourceUrl={sourceUrl}
                  onRetry={() => void render.refetch()}
                />
              )}
              {render.data !== undefined &&
                render.data.kind === 'envelope' &&
                envelopeSplit !== null && (
                  // Keyed by document: what a reader opened in one version's
                  // text (a folded note) must not stay open in another cached
                  // version whose block has the same path. Not by generation:
                  // a revalidation that brings a new generation of the SAME
                  // document must not remount the text under the reader, shut
                  // the note a jump has just opened and leave the jump counted
                  // as done (the chunked reader differs: its chunk slots
                  // belong to one generation).
                  <EnvelopeReader
                    key={documentId ?? ''}
                    blocks={envelopeSplit.blocks}
                    marks={render.data.tldf.marks}
                    containsNonBmp={render.data.tldf.contains_non_bmp}
                    onRendered={onDomGrowth}
                  />
                )}
              {render.data !== undefined && render.data.kind === 'manifest' && (
                // Keyed by document, generation AND text token: chunk slots
                // are per-expression state, a `?doc=` switch over a cached
                // manifest must NEVER carry another document's loaded
                // groups into this one, and a refetched manifest from a
                // NEWER generation, or the same run with a new
                // `text_sha256`, must remount with fresh slots rather
                // than mix its marks over already-loaded older blocks.
                <ChunkedReader
                  key={chunkedReaderKey({ documentId, tldf: render.data.tldf })}
                  documentId={documentId ?? ''}
                  manifest={render.data.tldf}
                  sourceUrl={sourceUrl}
                  mastheadFacts={mastheadFacts}
                  onMasthead={handleMasthead}
                  chainThroughGroup={nodResolution?.chunkGroupIndex ?? null}
                  onGroupLoaded={onDomGrowth}
                  onRefused={refuse}
                />
              )}
              {/* The base route never answers `kind: 'chunk'`; the schema union simply carries it. */}
            </div>
          </section>

          {/* The fișa closes the page (user decision 2026-08-11): the reader
              who wants the record — publication, versions, references — has
              already decided the text isn't what they came for, and the
              header carries the identity facts a first glance needs. */}
          {/* The record closes the page under a strong rule; its rows open
              with hairlines of their own (owner, 26 November 2026). */}
          <section id="act-fisa" aria-labelledby="act-fisa-heading" className="mt-20 scroll-mt-24 border-t-2 border-foreground pt-6">
            <h2 id="act-fisa-heading" className="pb-5 text-xl font-semibold tracking-tight">
              <Trans>Fișa actului</Trans>
            </h2>
            {typeof fisa === 'function' ? fisa({ ownDocumentId: ownId }) : fisa}
          </section>

          {/* The floating way back, beside the text from 72rem. */}
          {away ? <ActToStartButton placement="column" onToStart={toStart} /> : null}
        </div>
      </div>

      {/* The same way back below 72rem, in the window's corner. */}
      {away ? <ActToStartButton placement="corner" onToStart={toStart} /> : null}
    </div>
  )
}

function EnvelopeReader({
  blocks,
  marks,
  containsNonBmp,
  onRendered,
}: {
  readonly blocks: React.ComponentProps<typeof TldfBlocksView>['blocks']
  readonly marks: React.ComponentProps<typeof TldfBlocksView>['marks']
  readonly containsNonBmp: boolean
  readonly onRendered: () => void
}) {
  // Signal DOM growth once after mount so deep links and scroll sync attach.
  useEffect(() => {
    onRendered()
  }, [onRendered])
  return (
    <article id="reader-content" lang="ro" className={READER_CONTENT}>
      {/* The act page folds the Portal's long notes to their first lines. */}
      <TldfBlocksView blocks={blocks} marks={marks} containsNonBmp={containsNonBmp} foldNotes />
    </article>
  )
}

/**
 * The act has no text to show, said in the warning contract's words (legislation-prod and root, 29 November 2026;
 * owner: public with warnings, each with the Portal):
 *  - D, `no_known_form`: no form at all, so no page to link;
 *  - `latest_not_available` with no form that has text: no version has text here, with the newest form's Portal page;
 *  - otherwise (the legacy source): no expression served, with the Portal page if one is known.
 */
function NoTextState({ act, sourceUrl }: { readonly act: LegalActDetail; readonly sourceUrl: string | null }) {
  if (act.defaultBasis === 'no_known_form') {
    return (
      <StateCard title={t`Textul nu este disponibil aici`}>
        <Trans>Nu avem nicio formă a textului acestui act.</Trans>
      </StateCard>
    )
  }
  if (act.defaultBasis === 'latest_not_available') {
    // The newest form's Portal page only when that form is certain (B and D share the rule; Codex, warnings round 2).
    // With several acts under the number there is no newest form of „the" act.
    const newest = isWithheld(act) ? null : portalAddress(namedNewestUnavailable(act)?.sourceUrl ?? null)
    return (
      <StateCard title={t`Fără text încă`}>
        <Trans>Nicio versiune a acestui act nu are încă text aici.</Trans>
        {newest !== null && (
          <p className="mt-3">
            <a href={newest} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
              <Trans>Versiunea cea mai nouă pe Portalul Legislativ</Trans>
              <ExternalLink className="size-3" aria-hidden />
            </a>
          </p>
        )}
      </StateCard>
    )
  }
  return (
    <StateCard title={t`Fără expresie canonică`}>
      <Trans>
        Ținem metadatele acestui act, dar nu o expresie de text
        căreia să îi servim conținutul.
      </Trans>
      <SourceLink url={sourceUrl} />
    </StateCard>
  )
}

/** The shown text's Portal page — the escape hatch on every failure state. */
function SourceLink({ url }: { readonly url: string | null }) {
  const portal = portalAddress(url)
  if (portal === null) return null
  return (
    <p className="mt-3">
      <a
        href={portal}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 underline"
      >
        <Trans>Vezi textul pe legislatie.just.ro</Trans>
        <ExternalLink className="size-3" aria-hidden />
      </a>
    </p>
  )
}

function StateCard({
  title,
  children,
}: {
  readonly title: string
  readonly children: React.ReactNode
}) {
  return (
    <div className="rounded-md border bg-muted/30 p-6">
      <p className="flex items-center gap-2 font-medium">
        <TriangleAlert className="size-4 text-muted-foreground" aria-hidden />
        {title}
      </p>
      <div className="mt-2 text-sm text-muted-foreground">{children}</div>
    </div>
  )
}

function RenderFailureCard({
  error,
  sourceUrl,
  onRetry,
}: {
  readonly error: unknown
  readonly sourceUrl: string | null
  readonly onRetry: () => void
}) {
  const failure: LegalRenderFailure =
    error instanceof LegalRenderFailureError
      ? error.failure
      : { kind: 'transport', message: String(error), retryable: true }

  // legal_v2: a form whose text is not loaded yet, or whose text is a
  // composition this version does not serve (a header plus a body), is "not
  // yet available" — a fact about the corpus today, not about the act.
  const notYet = isTextNotYetAvailable(failure)

  const title = notYet
    ? t`Textul nu este încă disponibil`
    : {
        not_found: t`Nu există un text servit pentru acest document`,
        restricted: t`Textul acestui document este restricționat`,
        unavailable: t`Nu avem un text servibil pentru acest act`,
        inconsistent: t`Textul stocat este momentan inconsistent`,
        transport: t`Nu am putut încărca textul`,
      }[failure.kind]

  const body =
    failure.renderStatus === 'composition_not_served'
      ? t`Textul acestei versiuni are mai multe părți (antet și corp), pe care nu le afișăm încă împreună.`
      : failure.renderStatus === 'label_missing'
        ? t`Nu afișăm o formă consolidată fără mențiunea Portalului Legislativ și data ei, care lipsesc încă pentru această versiune.`
        : notYet
        ? t`Versiunea există pe Portalul Legislativ, dar textul ei nu este încă încărcat aici.`
        : {
            not_found: t`Ținem actul, dar nicio generare de text pentru această expresie.`,
            restricted: t`Metadatele rămân publice; textul se consultă la sursa oficială.`,
            unavailable: t`Extracția nu a produs un text servibil pentru această expresie.`,
            inconsistent: t`Am refuzat să afișăm o citire parțială. O regenerare este de regulă pe drum.`,
            transport: t`Eroare de rețea sau de server — existența textului rămâne o întrebare deschisă.`,
          }[failure.kind]

  return (
    <StateCard title={title}>
      <p>{body}</p>
      <SourceLink url={sourceUrl} />
      {failure.retryable && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          <Trans>Încearcă din nou</Trans>
        </Button>
      )}
    </StateCard>
  )
}

// ── chunked documents ─────────────────────────────────────────────────────────

/**
 * How long one part of a chunked text may take before the reader gives up on
 * it. A request that never settles would otherwise keep its slot loading for
 * good — and the reader with it, since parts load one at a time. A part that
 * gives up fails like any other, so the retry card takes over, and a retry
 * gets a fresh limit. The timeout message below says "30 de secunde".
 */
const LEGAL_CHUNK_FETCH_TIMEOUT_MS = 30_000

const logger = createLogger('legal-reader')

/** A document whose later part the server refused to give, and its refusal. */
type RefusedText = { readonly documentId: string; readonly error: LegalRenderFailureError }

type ChunkSlot =
  | { readonly state: 'pending' }
  | { readonly state: 'loading' }
  | { readonly state: 'loaded'; readonly payload: TldfChunkPayload }
  | { readonly state: 'failed'; readonly message: string }

/**
 * Progressive reader for a chunked document. Groups load in order as the
 * sentinel becomes visible; the manifest's declared extent is always on
 * screen, so the reader is never inside an unbounded scroller.
 *
 * `chainThroughGroup` (a `?nod=` deep link's target) auto-loads groups
 * SEQUENTIALLY up to that index — in order, reusing the same slots machinery,
 * so the "partea N din M" progress line narrates the chain too.
 */
function ChunkedReader({
  documentId,
  manifest,
  sourceUrl,
  mastheadFacts,
  onMasthead,
  chainThroughGroup = null,
  onGroupLoaded,
  onRefused,
}: {
  readonly documentId: string
  readonly manifest: TldfManifestPayload
  /** For the partial-failure card's official-source escape hatch. */
  readonly sourceUrl: string | null
  readonly mastheadFacts: MastheadFactsInHeader
  readonly onMasthead?: (split: MastheadSplit) => void
  readonly chainThroughGroup?: number | null
  readonly onGroupLoaded?: () => void
  readonly onRefused: (refused: RefusedText) => void
}) {
  const queryClient = useQueryClient()
  const groupCount = manifest.chunks.length
  const [slots, setSlots] = useState<readonly ChunkSlot[]>(() =>
    Array.from({ length: groupCount }, () => ({ state: 'pending' as const })),
  )

  // The masthead lives in group 0 — split once per loaded payload and hand
  // the subject up for the header's den line.
  const firstSlot = slots[0]
  const firstBlocks = firstSlot?.state === 'loaded' ? firstSlot.payload.blocks : null
  const firstSplit = useMemo(
    () => (firstBlocks === null ? null : splitMasthead(firstBlocks, mastheadFacts)),
    [firstBlocks, mastheadFacts],
  )
  useEffect(() => {
    if (firstSplit !== null) onMasthead?.(firstSplit)
  }, [firstSplit, onMasthead])

  // The slots as of the last write, read synchronously: two triggers before
  // React commits (two scroll events, a scroll and the observer) must not
  // fetch the same part twice, and a part already on screen is never fetched
  // again (a manifest that changes identity under the same key re-runs the
  // group-0 effect — a refetch could only replace text with a failure card).
  const slotsRef = useRef(slots)
  const setSlot = useCallback((groupIndex: number, slot: ChunkSlot) => {
    const next = [...slotsRef.current]
    next[groupIndex] = slot
    slotsRef.current = next
    setSlots(next)
  }, [])

  // A request outlives the text that made it: its refusal is then no word on the text open now, or on this one opened
  // again, which asks for its own parts.
  const openRef = useRef(false)
  useEffect(() => {
    openRef.current = true
    return () => {
      openRef.current = false
    }
  }, [])

  const loadChunk = useCallback(
    (groupIndex: number) => {
      // Only a part still waiting, or one that failed (the retry), is fetched.
      const current = slotsRef.current[groupIndex]
      if (current === undefined || (current.state !== 'pending' && current.state !== 'failed')) return
      setSlot(groupIndex, { state: 'loading' })
      // The time limit aborts the request; the abort's rejection is what fails
      // the slot, so a retry's slot is never written by an older attempt.
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), LEGAL_CHUNK_FETCH_TIMEOUT_MS)
      // Physical chunk rows are 1-based; group i is chunk_index i+1.
      fetchLegalRender(documentId, { chunkIndex: groupIndex + 1, signal: controller.signal })
        .then((data) => {
          // Generation pin (mirrors the server's reassembleTldf head
          // comparison, which the progressive path bypasses): a chunk
          // fetched across a recompile carries another generation's
          // blocks, and the manifest's document-level marks would land
          // on the wrong text. Refuse the slot honestly instead. The
          // comparison and the invalidation live OUTSIDE the state
          // updater — updaters must stay pure (StrictMode double-invokes
          // them).
          const mismatch =
            data.kind === 'chunk' &&
            (data.tldf.generation.run_id !== manifest.generation.run_id ||
              data.tldf.text_sha256 !== manifest.text_sha256 ||
              data.tldf.format_version !== manifest.format_version ||
              data.tldf.document_id !== manifest.document_id)
          if (mismatch) {
            // The cached manifest is stale (30-minute staleTime): a slot
            // retry against it can never succeed, so invalidate the
            // manifest query — the refetched generation remounts the
            // reader (generation-carrying key above) with fresh slots.
            void queryClient.invalidateQueries({
              queryKey: legalRenderQueryKey(documentId),
            })
          }
          if (data.kind !== 'chunk') {
            // The detail goes to the log; the card's title and retry say the rest.
            logger.error('Render part answered with the wrong payload kind', {
              documentId,
              chunkIndex: groupIndex + 1,
              kind: data.kind,
            })
            setSlot(groupIndex, { state: 'failed', message: '' })
          } else if (mismatch) {
            setSlot(groupIndex, {
              state: 'failed',
              message: t`Documentul a fost recompilat între încărcări — se reîncarcă varianta curentă.`,
            })
          } else {
            setSlot(groupIndex, { state: 'loaded', payload: data.tldf })
          }
        })
        .catch((error: unknown) => {
          if (error instanceof LegalRenderFailureError && error.failure.kind === 'restricted') {
            if (openRef.current) onRefused({ documentId, error })
            return
          }
          // No such part, or no text to serve: the act or the version was closed as a whole (the server then does not say
          // that it exists), or the text was replaced by one of fewer parts. The first answer, asked for again, tells: a
          // refusal takes the text away, another generation starts the reader anew, the same one leaves this part failed.
          // If it cannot be read, the page says that in place of the text, with a retry.
          if (openRef.current && error instanceof LegalRenderFailureError && (error.failure.kind === 'not_found' || error.failure.kind === 'unavailable')) {
            void queryClient.invalidateQueries({ queryKey: legalRenderQueryKey(documentId) })
          }
          // Only the time limit aborts this request. Read the timeout from the
          // signal, not the error: an abort before the response is wrapped by
          // the render lane, one while the body streams arrives raw. Any other
          // failure adds no line to the card (its title and retry say it all);
          // its technical detail is logged — by the render lane for its own
          // classified errors, here otherwise.
          if (!controller.signal.aborted && !(error instanceof LegalRenderFailureError)) {
            logger.error(
              'Render part failed',
              { documentId, chunkIndex: groupIndex + 1, message: String(error) },
              error instanceof Error ? error : undefined,
            )
          }
          const message = controller.signal.aborted
            ? t`Partea nu a sosit în 30 de secunde, așa că am oprit cererea.`
            : ''
          setSlot(groupIndex, { state: 'failed', message })
        })
        .finally(() => clearTimeout(timer))
    },
    [documentId, manifest, onRefused, queryClient, setSlot],
  )

  // First group loads immediately; the rest wait for the sentinel.
  useEffect(() => {
    loadChunk(0)
  }, [loadChunk])

  const loadedCount = slots.filter((slot) => slot.state === 'loaded').length
  const nextIndex = slots.findIndex((slot) => slot.state === 'pending')
  const failedIndex = slots.findIndex((slot) => slot.state === 'failed')
  // "Se încarcă" is only true while a fetch is actually in flight — while the
  // reader merely WAITS (for the scroll sentinel, or for a click where
  // IntersectionObserver is unavailable) the line states progress instead.
  const fetching = slots.some((slot) => slot.state === 'loading')

  // Deep-link chaining: keep loading the NEXT pending group (strictly in
  // order, one at a time: it waits while a part is loading) while the target
  // group is not yet loaded. Failures stop the chain — the inline retry card
  // takes over.
  useEffect(() => {
    if (chainThroughGroup === null || failedIndex !== -1 || fetching) return
    const target = slots[chainThroughGroup]
    if (target === undefined || target.state === 'loaded') return
    if (nextIndex !== -1 && nextIndex <= chainThroughGroup) loadChunk(nextIndex)
  }, [chainThroughGroup, slots, nextIndex, failedIndex, fetching, loadChunk])

  // Parent hook for deep-link scroll + TOC sync re-attachment.
  useEffect(() => {
    if (loadedCount > 0) onGroupLoaded?.()
  }, [loadedCount, onGroupLoaded])

  // The next part loads whenever the reader is AT OR PAST the loaded end —
  // the sentinel's top above the viewport's bottom, not only crossing it. A
  // jump (End, a dragged scrollbar, a fragment far down) carries the sentinel
  // from below the viewport to above it without an intersection, and the
  // observer reports nothing for that: the scroll/resize check catches it,
  // and the observer's initial entry catches a reader already past the end
  // when a part lands. One part at a time: nothing is armed while a fetch is
  // in flight, so a reader parked at the end chains the parts in order.
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (nextIndex === -1 || fetching || typeof IntersectionObserver === 'undefined') return
    const sentinel = sentinelRef.current
    if (sentinel === null) return
    const observer = new IntersectionObserver((entries) => {
      const reached = entries.some(
        (entry) =>
          entry.isIntersecting ||
          entry.boundingClientRect.top < (entry.rootBounds?.bottom ?? window.innerHeight),
      )
      if (reached) loadChunk(nextIndex)
    })
    observer.observe(sentinel)
    const onScrollOrResize = () => {
      if (sentinel.getBoundingClientRect().top < window.innerHeight) loadChunk(nextIndex)
    }
    window.addEventListener('scroll', onScrollOrResize, { passive: true })
    window.addEventListener('resize', onScrollOrResize, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScrollOrResize)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [nextIndex, fetching, loadChunk])

  return (
    <>
      {/* The article holds ONLY the law's text — find-in-page, copy and
          citation never pick up loading chrome. */}
      <article id="reader-content" lang="ro" className={READER_CONTENT}>
        {slots.map((slot, i) =>
          slot.state === 'loaded' ? (
            <TldfBlocksView
              key={manifest.chunks[i]?.block_id ?? i}
              // The masthead is a leading-prefix concern, so only group 0 is
              // ever split. Safe under absolute spans: every block and run
              // carries document offsets, so marks on the remaining blocks
              // still land exactly where they did.
              blocks={
                i === 0 && firstSplit !== null ? firstSplit.blocks : slot.payload.blocks
              }
              marks={manifest.marks}
              containsNonBmp={manifest.contains_non_bmp}
              foldNotes
            />
          ) : null,
        )}
      </article>

      {failedIndex !== -1 && (
        <div className="mt-6">
          <StateCard title={t`O parte a textului nu s-a încărcat`}>
            {(() => {
              const failedSlot = slots[failedIndex]
              return failedSlot?.state === 'failed' && failedSlot.message !== '' ? (
                <p className="text-sm text-muted-foreground">{failedSlot.message}</p>
              ) : null
            })()}
            <Button variant="outline" size="sm" onClick={() => loadChunk(failedIndex)}>
              <Trans>Reîncearcă partea {failedIndex + 1}</Trans>
            </Button>
            {/* Every failure state keeps the official-source escape hatch —
                on a summaryless act this card may be the page's only route
                to the law. */}
            <SourceLink url={sourceUrl} />
          </StateCard>
        </div>
      )}

      {loadedCount < groupCount && failedIndex === -1 && (
        <div ref={sentinelRef} className="mt-8 text-center text-sm text-muted-foreground">
          <p aria-live="polite">
            {fetching ? (
              <Trans>
                Se încarcă partea {Math.min(loadedCount + 1, groupCount)} din {groupCount}…
              </Trans>
            ) : (
              <Trans>
                Afișate {loadedCount} din {groupCount} părți — derulează sau
                apasă pentru restul.
              </Trans>
            )}
          </p>
          {/* While a part loads the button waits — one part at a time, so a
              later part can never land first. It stays in place (no layout
              jump) and stays focusable: `aria-disabled`, not `disabled`; the
              live line above says what is loading. */}
          {nextIndex !== -1 && (
            <Button
              variant="outline"
              size="sm"
              className="mt-2 aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-background aria-disabled:hover:text-inherit"
              aria-disabled={fetching || undefined}
              onClick={() => {
                if (!fetching) loadChunk(nextIndex)
              }}
            >
              <Trans>Încarcă partea următoare</Trans>
            </Button>
          )}
        </div>
      )}

      {loadedCount === groupCount && (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          <Trans>Sfârșitul textului — {groupCount} părți afișate integral.</Trans>
        </p>
      )}
    </>
  )
}
