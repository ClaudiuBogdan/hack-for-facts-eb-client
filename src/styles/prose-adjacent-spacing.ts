/**
 * The typography plugin's "no top margin after a rule or a heading" (`hr + *`, `h2 + *`, `h3 + *`, `h4 + *`), spelt
 * per tag.
 *
 * A rule whose subject is `*` after a sibling is tried against every element in the document, <body>'s children
 * included. Then inserting an element at <body>'s start (Radix's focus guard, on every menu, select, popover and dialog)
 * restyles the whole document: 75–90 ms at 4x CPU on the landing. Spelt per tag, the rule only reaches elements that
 * can carry a prose top margin, and none of <body>'s children is one (never `div`: the app's root is a `div`).
 *
 * The list is every element the typography theme gives a top margin, so the rule zeroes exactly the margins it did:
 * Preflight resets every other element's margin, and a utility class beats the plugin's component layer anyway.
 * The theme's `[class~="lead"]` is spelt `.lead`, which matches the same elements: an attribute selector on `class`
 * would match nearly every element after the insertion and keep most of the cost (30 ms instead of 9 at 4x).
 */
export const PROSE_SPACED_SELECTORS = [
  'p',
  '.lead',
  'blockquote',
  'h1',
  'h2',
  'h3',
  'h4',
  'hr',
  'img',
  'picture',
  'video',
  'figure',
  'figcaption',
  'pre',
  'ol',
  'ul',
  'li',
  'dl',
  'dt',
  'dd',
  'table',
] as const

const UNIVERSAL_AFTER = /^\s*(hr|h2|h3|h4)\s*\+\s*\*\s*$/

type CssObject = Readonly<Record<string, unknown>>
type Modifier = Readonly<{ css?: CssObject | readonly CssObject[] }> & Readonly<Record<string, unknown>>
type Typography = Readonly<Record<string, Modifier>>

const isCssObject = (value: unknown): value is CssObject => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Each `X + *` key becomes `X + p, X + ul, …` in the same place, so the cascade order is kept. */
function spellObject(css: CssObject): CssObject {
  return Object.fromEntries(
    Object.entries(css).map(([selector, value]) => {
      const lead = UNIVERSAL_AFTER.exec(selector)?.[1]
      return lead ? [PROSE_SPACED_SELECTORS.map((tag) => `${lead} + ${tag}`).join(', '), value] : [selector, value]
    }),
  )
}

/** The resolved `typography` theme with its universal sibling rules spelt per tag; everything else as it was. */
export function spellProseSiblingsPerTag({ typography }: { readonly typography: Typography }): { readonly typography: Typography } {
  return {
    typography: Object.fromEntries(
      Object.entries(typography).map(([name, modifier]) => {
        const css = modifier.css
        if (css === undefined) return [name, modifier]
        const spelt = Array.isArray(css) ? css.map((part: unknown) => (isCssObject(part) ? spellObject(part) : part)) : isCssObject(css) ? spellObject(css) : css
        return [name, { ...modifier, css: spelt }]
      }),
    ),
  }
}
