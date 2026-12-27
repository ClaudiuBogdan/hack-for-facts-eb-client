import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, NOINDEX_FOLLOW_HEAD, type SeoLocale } from '@/lib/page-head'

/**
 * The heads of the learning pages (GSC-001 A2). Every lesson, path and the hub had been served the same generic shell —
 * "Transparenta.eu", no canonical. Each now names itself under its own address, in its language's path (`/ro/…`,
 * `/en/…`); a lesson served under several paths names its home path's address. Eager: route files import it; the
 * paths are read by `learning-page-facts.ts`, loaded with the loaders.
 */
export type LearningPageFacts =
  | { readonly kind: 'hub'; readonly lang: string }
  | { readonly kind: 'personal'; readonly lang: string }
  | { readonly kind: 'path'; readonly lang: string; readonly pathId: string; readonly title: string; readonly description: string }
  | {
      readonly kind: 'lesson'
      readonly lang: string
      readonly title: string
      readonly moduleTitle: string
      readonly pathTitle: string
      readonly description: string
      readonly home: { readonly pathId: string; readonly moduleId: string; readonly lessonId: string }
      /** The title of the lesson's home path, the page above the address it names. */
      readonly homePathTitle: string
      /** The languages its text exists in: another language shows the fallback text. */
      readonly languages: readonly string[]
    }

type RouteHead = Partial<ReturnType<typeof buildRouteHead>>

const SITE_SUFFIX = ' — Transparenta.eu'

const both = (rest: string) => ({ ro: `/ro/learning${rest}`, en: `/en/learning${rest}` })

/**
 * A learning page's head. Without facts (a client navigation that read nothing) it adds nothing; an unknown path or
 * lesson, a personal page (onboarding, a certificate) and a language the pages do not have are `noindex,follow`.
 */
export function buildLearningHead(input: { readonly facts: LearningPageFacts | null | undefined; readonly siteUrl: string }): RouteHead {
  const { facts, siteUrl } = input
  if (facts === undefined) return {}
  if (facts === null || facts.kind === 'personal' || (facts.lang !== 'ro' && facts.lang !== 'en')) return NOINDEX_FOLLOW_HEAD
  const locale: SeoLocale = facts.lang
  const ids = facts.kind === 'hub' ? [] : facts.kind === 'path' ? [facts.pathId] : [facts.home.pathId, facts.home.moduleId, facts.home.lessonId]
  const languagePaths = both(ids.map((id) => `/${encodeURIComponent(id)}`).join(''))
  const translator = translatorFor(locale, languagePaths[locale])
  const learn = translator._(msg`Învață despre bugetele publice`)
  switch (facts.kind) {
    case 'hub': {
      // The reader's own dashboard (their progress), which sends a first visit — a crawler's too — to onboarding:
      // named, crawled, not indexed (review). The paths and lessons are the pages of the index.
      return buildRouteHead({
        siteUrl,
        path: languagePaths[locale],
        locale,
        title: `${learn}${SITE_SUFFIX}`,
        description: translator._(msg`Lecții scurte despre bugetele publice din România: de unde vin banii, pe ce se cheltuie și cum urmărești bugetul localității tale.`),
        indexable: false,
        languagePaths,
      })
    }
    case 'path': {
      return buildRouteHead({
        siteUrl,
        path: languagePaths[locale],
        locale,
        title: `${facts.title} — ${learn}${SITE_SUFFIX}`,
        description: facts.description,
        indexable: true,
        languagePaths,
      })
    }
    case 'lesson': {
      return buildRouteHead({
        siteUrl,
        path: languagePaths[locale],
        locale,
        title: `${facts.title} · ${facts.pathTitle}${SITE_SUFFIX}`,
        description: `${facts.moduleTitle}: ${facts.description}`,
        // A language the lesson has no text in shows the fallback text: not a page of that language (review).
        indexable: facts.languages.includes(locale),
        languageAlternates: facts.languages.includes('ro') && facts.languages.includes('en'),
        languagePaths,
        breadcrumb: { above: [{ name: facts.homePathTitle, path: `/${locale}/learning/${encodeURIComponent(facts.home.pathId)}` }], name: facts.title },
      })
    }
  }
}
