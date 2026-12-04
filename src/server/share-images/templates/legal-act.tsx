// Share image for /legislation/acts/$actId (design round, 4 Dec 2026): the act's identity (status, kind, citation),
// what it is about — in the act's own words (its subject, „privind …") or the AI summary the page shows, labelled as
// the page labels it — and its facts as the page's head states them. The layouts the owner compares are `LEGAL_ACT_LAYOUTS`.
import type { ReactElement } from 'react'
import type { ShareImageAssets, ShareImageLocale } from '../types'
import { Figures, Headline, ShareCanvas, Spacer, SQUARE_SAFE_WIDTH, Text, clip, clipToLines, contentWidth, extraBoldWidth, type Figure } from './parts'
import { SHARE_THEMES, type ShareTheme } from './theme'

/** The page's status marks (legal-status-badge.tsx): shape and tone, drawn small beside the plain word. */
export type LegalActStatusMark = { readonly word: string; readonly shape: 'full' | 'amended' | 'half' | 'ring'; readonly tone: 'live' | 'partial' | 'blocked' | 'quiet' }

export type LegalActShareModel = {
  readonly section: string
  /** The act's year, in the brand column's large slot. */
  readonly period: string
  readonly source: string
  /** „Lege · Parlamentul României": the page's Tip and Emitent facts. */
  readonly kind: string
  readonly status: LegalActStatusMark | null
  /** „Legea nr. 286/2009": the page's h1. */
  readonly citation: string
  /** The act's own subject from its masthead („privind Codul penal"), as the page shows it under the h1. */
  readonly subject: string | null
  /** The AI summary's description (the page's „Pe scurt"), with the label that says what it is. */
  readonly summary: { readonly text: string; readonly label: string } | null
  /** The citations the act receives (the page's „Cine îl citează"), when known and above zero. */
  readonly cited: Figure | null
  readonly facts: readonly Figure[]
}

export const LEGAL_ACT_LAYOUTS = ['subject', 'summary', 'both', 'figure'] as const
export type LegalActLayout = (typeof LEGAL_ACT_LAYOUTS)[number]

// DESIGN.md's status tones (index.css --status-*-fg, light theme), as the page's mark draws them.
const TONES: Readonly<Record<LegalActStatusMark['tone'], string>> = { live: '#136c34', partial: '#884307', blocked: '#a71b1b', quiet: '#737373' }

function StatusShape({ mark, size }: { readonly mark: LegalActStatusMark; readonly size: number }): ReactElement {
  const colour = TONES[mark.tone]
  const ring = { display: 'flex', boxSizing: 'border-box', width: size, height: size, borderRadius: size / 2, border: `${Math.round(size / 7)}px solid ${colour}`, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } as const
  if (mark.shape === 'full') return <div style={{ display: 'flex', width: size, height: size, borderRadius: size / 2, backgroundColor: colour }} />
  if (mark.shape === 'ring') return <div style={ring} />
  if (mark.shape === 'amended') return <div style={ring}><div style={{ display: 'flex', width: size * 0.4, height: size * 0.4, borderRadius: size, backgroundColor: colour }} /></div>
  return (
    <div style={{ ...ring, justifyContent: 'flex-start' }}>
      <div style={{ display: 'flex', width: size / 2, height: size, backgroundColor: colour }} />
    </div>
  )
}

/** Status (mark and word), then the kind: the first line of the page's head. */
function Eyebrow({ theme, model }: { readonly theme: ShareTheme; readonly model: LegalActShareModel }): ReactElement {
  const width = contentWidth()
  const statusWidth = model.status ? model.status.word.length * 14 + 60 : 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', height: 34 }}>
      {model.status ? (
        <div style={{ display: 'flex', alignItems: 'center', marginRight: 22 }}>
          <StatusShape mark={model.status} size={20} />
          <Text style={{ fontSize: 25, fontWeight: 700, color: TONES[model.status.tone], marginLeft: 10, whiteSpace: 'nowrap' }}>{model.status.word}</Text>
        </div>
      ) : null}
      <Text style={{ fontSize: 25, fontWeight: 500, color: theme.quiet, whiteSpace: 'nowrap' }}>{clip(model.kind, Math.floor((width - statusWidth) / (25 * 0.5)))}</Text>
    </div>
  )
}

const CITATION_TRACKING = -1.4
/** The smallest a citation is set: a third of it is what a phone shows. */
const CITATION_MIN = 44

/**
 * The citation's size and lines: whole on one line at `max` when it fits („Legea nr. 286/2009"), else as large as one
 * line allows down to 56px, else on two lines no smaller than 44px, cut at a word („REGULAMENT privind …", an act
 * with no number, carries its subject in its citation).
 */
export function citationFit(text: string, max: number): { readonly text: string; readonly size: number; readonly lines: 1 | 2 } {
  const width = contentWidth()
  const oneLine = Math.floor((max * width) / Math.max(extraBoldWidth(text, max, CITATION_TRACKING), 1))
  if (oneLine >= max) return { text, size: max, lines: 1 }
  if (oneLine >= 56 && extraBoldWidth(text, oneLine, CITATION_TRACKING) <= width) return { text, size: oneLine, lines: 1 }
  const size = Math.max(CITATION_MIN, Math.min(max, 56))
  return { text: clipToLines(text, width * 0.97, 2, size), size, lines: 2 }
}

function Citation({ theme, text, size: max }: { readonly theme: ShareTheme; readonly text: string; readonly size: number }): ReactElement {
  const fit = citationFit(text, max)
  return (
    <Text
      style={{
        fontSize: fit.size,
        fontFamily: theme.type.display,
        fontWeight: theme.type.displayWeight,
        lineHeight: 1.06,
        letterSpacing: CITATION_TRACKING,
        color: theme.ink,
        marginTop: 14,
        ...(fit.lines === 1 ? { whiteSpace: 'nowrap' } : { maxHeight: Math.ceil(fit.size * 1.06 * 2) + 2, overflow: 'hidden' }),
      }}
    >
      {fit.text}
    </Text>
  )
}

/** A text of the act at `size`, cut at a word with an ellipsis so it never runs past `lines` lines. */
function Prose({ text, size, lines, weight, colour, marginTop }: { readonly text: string; readonly size: number; readonly lines: number; readonly weight: number; readonly colour: string; readonly marginTop: number }): ReactElement {
  const lineHeight = 1.28
  return (
    <Text style={{ fontSize: size, fontWeight: weight, lineHeight, color: colour, marginTop, maxHeight: Math.ceil(size * lineHeight * lines) + 2, overflow: 'hidden' }}>
      {clipToLines(text, contentWidth() * 0.97, lines, size)}
    </Text>
  )
}

/** The AI summary as the page shows it: the text, then the line that says it is not the law. */
function Summary({ theme, summary, size, lines, marginTop }: { readonly theme: ShareTheme; readonly summary: NonNullable<LegalActShareModel['summary']>; readonly size: number; readonly lines: number; readonly marginTop: number }): ReactElement {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', marginTop, borderLeft: `4px solid ${theme.rule}`, paddingLeft: 18 }}>
      <Prose text={summary.text} size={size} lines={lines} weight={400} colour={theme.ink} marginTop={0} />
      <Text style={{ fontSize: 21, fontWeight: 500, color: theme.quiet, marginTop: 8 }}>{summary.label}</Text>
    </div>
  )
}

/**
 * One body per layout, each falling back when its text is missing: the subject first or the summary first; both; or
 * the subject over the citations figure. With neither text, the facts carry the card.
 */
function Body({ theme, model, layout }: { readonly theme: ShareTheme; readonly model: LegalActShareModel; readonly layout: LegalActLayout }): ReactElement {
  const { subject, summary } = model
  if (layout === 'summary' && summary) {
    return (
      <>
        <Citation theme={theme} text={model.citation} size={60} />
        <Summary theme={theme} summary={summary} size={29} lines={4} marginTop={20} />
      </>
    )
  }
  if (layout === 'both' && subject && summary) {
    return (
      <>
        <Citation theme={theme} text={model.citation} size={58} />
        <Prose text={subject} size={31} lines={2} weight={600} colour={theme.ink} marginTop={10} />
        <Summary theme={theme} summary={summary} size={25} lines={3} marginTop={18} />
      </>
    )
  }
  if (layout === 'figure' && model.cited) {
    return (
      <>
        <Citation theme={theme} text={model.citation} size={58} />
        {subject ? <Prose text={subject} size={31} lines={2} weight={500} colour={theme.soft} marginTop={10} /> : null}
        <Spacer />
        <Headline theme={theme} size={110} width={SQUARE_SAFE_WIDTH} figure={model.cited} />
      </>
    )
  }
  // The subject layout, and every fallback: the act's own words, else the AI summary, else the citation alone.
  return (
    <>
      <Citation theme={theme} text={model.citation} size={68} />
      {subject ? <Subject theme={theme} text={subject} /> : summary ? <Summary theme={theme} summary={summary} size={29} lines={4} marginTop={18} /> : null}
    </>
  )
}

/** The subject as the card's second title: a short one large („privind Codul penal"), a long one smaller on more lines. */
function Subject({ theme, text }: { readonly theme: ShareTheme; readonly text: string }): ReactElement {
  const [size, lines] = text.length <= 48 ? [46, 2] : text.length <= 110 ? [38, 3] : [33, 4]
  return <Prose text={text} size={size} lines={lines} weight={600} colour={theme.ink} marginTop={14} />
}

export function renderLegalActLayout({ model, theme, logo, layout: chosen }: { readonly model: LegalActShareModel; readonly theme: ShareTheme; readonly logo: string; readonly layout: LegalActLayout }): ReactElement {
  // With neither of the act's texts (an act not known to be open, or one that has none), every layout draws the same
  // card: the citations as its figure when the act has some, else the citation large over its facts.
  const textless = model.subject === null && model.summary === null
  const layout = textless && model.cited ? 'figure' : chosen
  // The figure layout states the citations as its headline: the facts row then leaves them out.
  const figureShown = layout === 'figure' && model.cited !== null
  const facts = figureShown ? model.facts.slice(0, 2) : [...model.facts, ...(model.cited ? [model.cited] : [])].slice(0, 3)
  if (textless && !figureShown) {
    return (
      <ShareCanvas chrome={{ theme, logo, section: model.section, period: model.period, source: model.source }}>
        <Eyebrow theme={theme} model={model} />
        <Spacer />
        <Citation theme={theme} text={model.citation} size={96} />
        <Spacer size={34} />
        {facts.length > 0 ? <Figures theme={theme} figures={facts} /> : null}
        <Spacer />
      </ShareCanvas>
    )
  }
  return (
    <ShareCanvas chrome={{ theme, logo, section: model.section, period: model.period, source: model.source }}>
      <Eyebrow theme={theme} model={model} />
      <Body theme={theme} model={model} layout={layout} />
      <Spacer />
      {facts.length > 0 ? <Figures theme={theme} figures={facts} /> : null}
    </ShareCanvas>
  )
}

/** The layout the image draws: A, the act's own subject, else the AI summary (owner, 4 Dec 2026; legislation-plan.md §10). */
export const LEGAL_ACT_DEFAULT_LAYOUT: LegalActLayout = 'subject'

export function renderLegalActShare({ data, assets }: { readonly data: LegalActShareModel; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }): ReactElement {
  return renderLegalActLayout({ model: data, theme: SHARE_THEMES.split, logo: assets.logo, layout: LEGAL_ACT_DEFAULT_LAYOUT })
}
