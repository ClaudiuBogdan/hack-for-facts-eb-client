import { use } from 'react'
import { CarteFaceContext, type CarteFace } from './study-page.carte.theme'

/**
 * Direction E — „Sinteză". Class strings and the typeface switch, in one place
 * so the cover, the contents, the chapters and the figure cannot drift apart
 * (the `study-theme.ts` pattern). Every string is a literal: Tailwind reads
 * this file as text.
 */

/** Every anchor and id of this direction is prefixed: the harness can draw several directions on one page. */
export const SINTEZA_ID = 'sinteza'

export const SINTEZA_ARTICLE_ID = `${SINTEZA_ID}-articol`
export const SINTEZA_CONTENTS_ID = `${SINTEZA_ID}-cuprins`

export function chapterAnchor(anchor: string): string {
  return `${SINTEZA_ID}-${anchor}`
}

/**
 * The page: one wide container (the magazine's), with the prose held to the
 * reading measure and a margin beside it for pull-quotes and a figure's notes.
 * Every split is a container query on the article (`@…/sinteza:`), never a
 * viewport breakpoint: the app sidebar opens beside the page.
 */
export const SINTEZA_LAYOUT = {
  root: 'w-full @container/sinteza',
  page: 'mx-auto w-full max-w-[84rem] px-5 @2xl/sinteza:px-8 @5xl/sinteza:px-10',
  /** The prose column and its margin. */
  columns: 'grid grid-cols-1 @4xl/sinteza:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] @4xl/sinteza:gap-x-14',
  measure: 'max-w-[40rem]',
} as const

/** The study's own voice takes the face the page root sets in `--sinteza-voice` (the serif stand-in under `?font=serif`). */
const VOICE = 'font-[family-name:var(--sinteza-voice)]'

/**
 * The long-form scale in the two faces the owner compares in place.
 *
 * - `inter` (the default): Inter throughout. Headings pin the optical-size
 *   axis at its largest value (Inter Display: narrower letters, finer joins)
 *   and tighten the tracking to match.
 * - `serif` (`?font=serif`): the study's own words (title, standfirst, chapter
 *   titles, prose, pull-quotes) in the serif stand-in, at regular weight and
 *   with the tracking a text serif was drawn with. Everything around them
 *   (labels, navigation, the figure, numbers set large) stays in Inter.
 *
 * No multi-line display heading is set tighter than 1.1: under it the comma of
 * ș and ț touches the ascenders of the next line.
 */
const SINTEZA_TYPE = {
  inter: {
    title:
      "text-[2.75rem] leading-[1.1] font-bold tracking-[-0.045em] text-balance [font-variation-settings:'opsz'_32] @2xl/sinteza:text-7xl @6xl/sinteza:text-[5.5rem]",
    standfirst: 'text-xl leading-8 tracking-normal text-pretty @2xl/sinteza:text-2xl @2xl/sinteza:leading-9',
    chapterTitle:
      "text-4xl leading-[1.1] font-bold tracking-[-0.04em] text-balance [font-variation-settings:'opsz'_32] @2xl/sinteza:text-6xl @5xl/sinteza:text-7xl",
    dek: 'text-xl leading-8 tracking-normal text-pretty text-muted-foreground @4xl/sinteza:text-2xl @4xl/sinteza:leading-9',
    shellTitle: "text-xl leading-7 font-semibold tracking-[-0.015em] text-balance [font-variation-settings:'opsz'_32]",
    contentsTitle: 'text-lg leading-6 font-medium tracking-[-0.005em] text-pretty',
    prose: 'text-lg leading-8 tracking-normal text-pretty @4xl/sinteza:text-xl @4xl/sinteza:leading-9',
    pullQuote: "text-2xl leading-8 font-semibold tracking-[-0.025em] text-balance [font-variation-settings:'opsz'_32]",
  },
  serif: {
    title: `${VOICE} text-[2.75rem] leading-[1.1] font-normal tracking-[-0.02em] text-balance @2xl/sinteza:text-7xl @6xl/sinteza:text-[5.5rem]`,
    standfirst: `${VOICE} text-[1.3125rem] leading-8 tracking-normal text-pretty @2xl/sinteza:text-[1.625rem] @2xl/sinteza:leading-10`,
    chapterTitle: `${VOICE} text-4xl leading-[1.12] font-normal tracking-[-0.015em] text-balance @2xl/sinteza:text-6xl @5xl/sinteza:text-7xl`,
    dek: `${VOICE} text-xl leading-8 tracking-normal text-pretty text-muted-foreground italic @4xl/sinteza:text-2xl @4xl/sinteza:leading-9`,
    shellTitle: `${VOICE} text-[1.375rem] leading-7 font-normal tracking-normal text-balance`,
    contentsTitle: `${VOICE} text-lg leading-6 tracking-normal text-pretty`,
    prose: `${VOICE} text-[1.1875rem] leading-[1.875rem] tracking-normal text-pretty @4xl/sinteza:text-[1.3125rem] @4xl/sinteza:leading-9`,
    pullQuote: `${VOICE} text-[1.625rem] leading-9 font-normal tracking-normal text-balance`,
  },
} as const satisfies Record<CarteFace, Record<string, string>>

/** Inter Display for interface headings, which stay in Inter in both faces (the figure's title, the explorer's question). */
export const SINTEZA_DISPLAY = "[font-variation-settings:'opsz'_32]"

export const SINTEZA_FOCUS = 'rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden'

/** The label tier: „Capitolul 2", the contents numbers. */
export const SINTEZA_LABEL = 'text-sm leading-5 font-medium text-muted-foreground tabular-nums'

/**
 * The face is carried by Carte's context on purpose: its claim card, imported
 * unchanged, reads the same context to weigh a number in the prose.
 */
export function useSintezaType() {
  return SINTEZA_TYPE[use(CarteFaceContext)]
}
