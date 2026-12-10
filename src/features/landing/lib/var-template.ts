/**
 * A CSS value with `var()` in it, filled in by script instead of by the engine.
 *
 * The landing's two lights used to write their per-frame numbers as custom
 * properties on their host, and let each part's stylesheet rule read them
 * through `var()`. That is a style recalculation of the host and every part
 * on every frame, and it is not cheap: changing an inherited custom property
 * re-matches every element below it, and an element whose own declarations
 * read a changed `var()` gets no fast path. Measured on the landing at a 4x
 * CPU, a scroll light frame cost 1.2–2.1 ms of style recalculation; writing
 * the same parts' `transform` and `opacity` as literal values, with no `var()`
 * left in them, cost 0.2–0.3 ms, because the engine can apply an inline
 * change to those properties without matching the element's rules again.
 *
 * So the rule's text stays the single source of each value: the stylesheet
 * still declares it with `var()` (the state before script runs, and under
 * reduced motion), and script fills the same text with the same values and
 * writes the result inline. `var()` substitution is textual — the engine puts
 * the custom property's tokens where the `var()` was and parses the result —
 * so the filled text parses to exactly what the rule computed from the
 * variables, `calc()` and all.
 */

/** Matches `var(--name)` and `var(--name, fallback)`, where the fallback has no parentheses of its own. */
const VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*?)\s*)?\)/g

/** A value's text split around its `var()`s, so filling it on every frame is a join, not a regex. */
export type VarTemplate = (lookup: (name: string) => string | undefined) => string

/**
 * Compiles `text`. The returned function fills each `var()` with the lookup's
 * value for its name, or its fallback when the lookup has none, as an unset
 * custom property falls back.
 */
export function varTemplate(text: string): VarTemplate {
  const pieces: (string | { readonly name: string; readonly fallback: string })[] = []
  let last = 0
  for (const match of text.matchAll(VAR)) {
    pieces.push(text.slice(last, match.index))
    pieces.push({ name: match[1], fallback: match[2] ?? '' })
    last = match.index + match[0].length
  }
  pieces.push(text.slice(last))
  return (lookup) => {
    let out = ''
    for (const piece of pieces) out += typeof piece === 'string' ? piece : (lookup(piece.name) ?? piece.fallback)
    return out
  }
}

/**
 * Writes `value` to `property` on `element` unless that is what was written
 * last. A frame that moves nothing writes nothing.
 */
export function writeIfChanged(element: HTMLElement, written: Map<string, string>, property: string, value: string) {
  if (written.get(property) === value) return
  written.set(property, value)
  element.style.setProperty(property, value)
}
