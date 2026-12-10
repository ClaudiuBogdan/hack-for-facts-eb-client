/**
 * Class constants for the stenogram surfaces — the parliament GOV.UK-light skin
 * (warm grey surface, link blue, 2px borders, 0 radius), kept in
 * one place per the "theme constants per surface" convention so components
 * never hardcode their own.
 *
 * The reader also carries the app's only print stylesheet: a stenogram is a
 * document people cite, so `Ctrl+P` has to produce something a reader can file.
 * Print rules live here as `print:` utilities rather than in a CSS file, so a
 * component's printed form is visible in the same place as its screen form.
 */

export const stenogramSectionTitleClassName =
  'text-xl font-bold leading-tight text-parliament-fg sm:text-2xl'

export const stenogramSectionIntroClassName =
  'mt-3 max-w-3xl text-base leading-7 text-parliament-muted'

export const stenogramMutedTextClassName =
  'text-sm leading-6 text-parliament-muted'

export const stenogramCardClassName =
  'border-2 border-parliament-border bg-parliament-card p-5'

/**
 * WHICH ASSEMBLY, IN THE HOUSE PAIR. The same two colours the votes surfaces
 * and the parliament hub already spend on the two chambers — green for the
 * Chamber of Deputies (`PARLIAMENT_CAMERA_GREEN`), red for the Senate
 * (`PARLIAMENT_SENAT_RED`) — so a reader who learnt them on the vote pages
 * reads them here without being taught twice.
 *
 * Outlined, never filled: the filled badge beside it belongs to the
 * availability caveat, and a label must not dress like a warning. Lightened in
 * dark mode, where the print-weight hues go muddy on the card.
 *
 * A JOINT sitting takes neither colour — it is not one of the two, and tinting
 * it would invent a third assembly — and neither does an unknown chamber.
 */
export const stenogramChamberToneClassName: Readonly<Record<string, string>> = {
  camera_deputatilor:
    'border-parliament-commons text-parliament-commons',
  senat:
    'border-parliament-senate text-parliament-senate',
}

/**
 * The same pair as a LEFT RULE on the card — this surface's own notice
 * vocabulary (`stenogramNoticeClassName`, `stenogramFilterNoticeClassName`),
 * borrowed for a label rather than a warning.
 *
 * Only the leading edge is tinted. Colouring the whole box was tried and
 * rejected: a column of red and green outlines made the assembly the loudest
 * thing on the page, above the sitting it describes. A rule on one edge sorts
 * a scrolling column just as fast while the record still leads, and it lines
 * the cards up on the same vertical the rest of the page is built on.
 *
 * Never the only carrier: the badge on the card's first line names the assembly
 * in words, so the colour is a shortcut for readers who can use it and nothing
 * is lost for those who cannot.
 */
export const stenogramChamberLeftRuleClassName: Readonly<
  Record<string, string>
> = {
  camera_deputatilor: 'border-l-4 border-l-parliament-commons',
  senat: 'border-l-4 border-l-parliament-senate',
}

export const stenogramLinkClassName =
  'font-semibold text-parliament-link underline underline-offset-4 hover:text-parliament-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus'

/**
 * A secondary action sitting in a card's META LINE — the row that already
 * carries the counts.
 *
 * Deliberately NOT the link accent. On a list of sittings the accent is how a
 * reader finds the one thing that opens the record: the title. Painting the
 * actions under it in the same blue gave every card three equal blue claims and
 * made the title stop being the way in. These read as part of the meta line —
 * same size, same muted ink — and say they are clickable with an underline,
 * darkening rather than colouring on hover.
 */
export const stenogramMetaActionClassName =
  'inline-flex items-center gap-1.5 font-medium text-parliament-muted underline decoration-parliament-border underline-offset-4 hover:text-parliament-fg hover:decoration-parliament-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus'

export const stenogramControlClassName =
  'h-10 rounded-none border-2 border-parliament-border bg-parliament-card px-3 text-sm font-semibold text-parliament-fg hover:bg-parliament-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus'

/** Left-rule notice band, matching the member-detail notice rhythm. */
export const stenogramNoticeClassName =
  'border-l-[5px] border-l-parliament-link bg-parliament-link/5 p-5 text-sm leading-6 text-parliament-fg sm:p-6'

/**
 * The FILTERED-READING notice — the one band on this surface that is printed.
 *
 * Amber rather than blue, and never `print:hidden`: it is the statement that
 * what follows is an excerpt of a sitting rather than the sitting, so it has to
 * survive onto paper with the excerpt it qualifies. On paper it drops to a
 * plain ruled box, because a tint that reads as a highlight on screen prints as
 * a grey smear.
 */
export const stenogramFilterNoticeClassName =
  'border-l-[5px] border-l-parliament-notice-edge bg-parliament-notice p-5 text-sm leading-6 text-parliament-fg sm:p-6 print:border-2 print:border-black print:border-l-2 print:bg-transparent print:p-3 print:text-black'

/**
 * The scroll-to-top button — an IN-FLOW action in the left lane, never a FAB.
 *
 * It used to be `position: fixed` in the bottom-right corner, and that corner is
 * the busiest part of this app: the mobile dock owns the full width below `md`,
 * the chat and feedback FABs stack above it, and on a wide screen the reader's
 * own intervention rail sits there too. The button landed on top of all three
 * and on the prose besides. A floating control that covers the document it
 * belongs to is worse than one that is occasionally out of view, so it now sits
 * in the left rail's sticky stack (desktop) and at the end of the reading
 * (narrow), where it can overlap nothing.
 */
export const stenogramScrollTopClassName =
  'h-11 w-full justify-start rounded-none border-2 border-parliament-fg bg-parliament-card px-3 text-sm font-bold text-parliament-fg hover:bg-parliament-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus print:hidden'

/**
 * The same control at the FOOT OF THE RAIL — a bare arrow, no words and no box.
 *
 * The rail is the reader's navigation column, so "back to the top of the
 * sitting" belongs at the end of it rather than under the agenda box, where it
 * sat at the top of the screen offering to undo a scroll the reader had just
 * made. A label there would be wider than the rail it hangs off, and a bordered
 * box would put back exactly the chrome the rail dropped: the column is marks
 * on the page's own background, so its last mark is one too — a heavier stroke
 * standing in for the weight the border used to carry. The name survives in
 * full on `aria-label`, which is what a screen reader announces either way.
 *
 * `justify-start` with no padding is what keeps the arrow on the same left edge
 * as the bars; the box around it stays 32px so the target is still a target.
 */
export const stenogramScrollTopCompactClassName =
  'size-8 shrink-0 justify-start rounded-none border-0 bg-transparent p-0 text-parliament-fg hover:bg-transparent hover:text-parliament-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus print:hidden'

/**
 * Placeholder height for a block the browser has not laid out yet.
 *
 * The reader keeps every block in the DOM (anchors, `scrollIntoView`, Ctrl+F and
 * print keep working) and lets the browser skip the ones off screen with
 * `content-visibility:auto`; this is their `contain-intrinsic-size`. It only needs to be the right
 * ORDER of magnitude, enough to keep the scrollbar from jumping as off-screen
 * blocks are realised. Derived from the block's own `textChars` at roughly 70
 * characters per rendered line, plus the speaker line and vertical padding.
 */
const CHARS_PER_LINE = 70
const LINE_HEIGHT_PX = 32
const BLOCK_CHROME_PX = 56

function estimateBlockHeightPx(segment: {
  readonly textChars: number
}): number {
  const lines = Math.max(1, Math.ceil(segment.textChars / CHARS_PER_LINE))
  return lines * LINE_HEIGHT_PX + BLOCK_CHROME_PX
}

export function estimateBlockSize(segment: {
  readonly textChars: number
}): string {
  return `auto ${String(estimateBlockHeightPx(segment))}px`
}

/** The speech activity panel's previous/next range buttons. */
export const speechActivityStepButtonClassName =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-none border-2 border-parliament-border bg-parliament-card text-parliament-fg transition-colors hover:bg-parliament-surface disabled:opacity-40 disabled:hover:bg-parliament-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus'
