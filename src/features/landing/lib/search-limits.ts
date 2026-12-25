/**
 * The site search's shortest query: below it the field asks for more and sends
 * nothing. In a module of its own so the plain field (`DeferredLandingSearch`)
 * can read it without the combobox's code.
 */
export const MIN_QUERY_CHARS = 3

/** The most words the server searches as typed: of a longer text it searches the first ten, and never the whole. */
export const MAX_QUERY_WORDS = 10
