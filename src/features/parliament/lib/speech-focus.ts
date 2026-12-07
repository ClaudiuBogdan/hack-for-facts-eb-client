/**
 * The contribution a shared speech link may highlight in its sitting: only one the server returned as a public
 * segment. A context with no segment (a withheld contribution, a key placed in the sitting only) highlights nothing,
 * and its canonical key is never written into an address (gsc-duplicates-20261207, Codex review).
 */
export function speechFocusKey(context: {
  readonly segment?: { readonly speechKey?: string } | null
  readonly redirect?: { readonly canonicalSpeechKey?: string } | null
}): string | undefined {
  if (!context.segment) return undefined
  return context.redirect?.canonicalSpeechKey ?? context.segment.speechKey
}
