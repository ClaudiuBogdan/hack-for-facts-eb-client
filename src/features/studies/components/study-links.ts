/**
 * A studies link keeps the reader's language and nothing else: `?lang=en`
 * stays (the address alone decides the language, `src/routes/__root.tsx`),
 * any view state of the page being left is dropped. Pass it as a `<Link>`'s
 * `search`, as other sections do (`keepLanguage` in public-institutions).
 */
export const keepStudyLanguage = (previous: Record<string, unknown>): Record<string, unknown> =>
  previous.lang === 'en' || previous.lang === 'ro' ? { lang: previous.lang } : {}
