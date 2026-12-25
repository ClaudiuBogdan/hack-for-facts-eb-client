import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'
import { translatorFor } from '@/lib/i18n'
import type { ClassificationPageFacts } from './classification-page-facts'
import { NO_CODE, type ClassificationKind } from './classification-tree-types'
import { buildRouteHead, type SeoLocale } from './page-head'

/**
 * The heads of `/classifications/{functional,economic}` and their codes (GSC-001 A1). Every code had been served the
 * same generic shell — "Transparenta.eu", no canonical — the failure that folded distinct Parliament bills into one.
 * Each code now names itself (code, name, chapter) under its own address. Eager: route files import it; the lists are
 * read by `classification-page-facts.ts`, loaded with the loaders on the server.
 */

type RouteHead = Partial<ReturnType<typeof buildRouteHead>>

const SITE_SUFFIX = ' — Transparenta.eu'

const KIND: Readonly<Record<ClassificationKind, { readonly label: MessageDescriptor; readonly list: MessageDescriptor; readonly about: MessageDescriptor }>> = {
  functional: {
    label: msg`Clasificația funcțională`,
    list: msg`Clasificația funcțională a bugetelor publice`,
    about: msg`Veniturile și cheltuielile bugetelor publice din România, pe capitole și subcapitole: clasificația funcțională, cu codurile și denumirile lor.`,
  },
  economic: {
    label: msg`Clasificația economică`,
    list: msg`Clasificația economică a bugetelor publice`,
    about: msg`Pe ce cheltuie statul: titlurile, articolele și alineatele clasificației economice a bugetelor publice din România, cu codurile și denumirile lor.`,
  },
}

/** A code the site's own list does not hold and the page shows: the API's, or a level above one of its codes. */
export type UnlistedClassificationCode = {
  readonly kind: ClassificationKind
  readonly code: string
  /** Empty where no list names the code: its number stands alone. */
  readonly name: string
}

/**
 * A code's head: its own title and canonical (`70.00` names `70`). Without facts from the server (a client navigation)
 * it adds nothing; a code the static lists do not hold is `noindex,follow`, under its number and the name it has.
 */
export function buildClassificationCodeHead(input: {
  readonly facts: ClassificationPageFacts | null | undefined
  readonly unlisted?: UnlistedClassificationCode
  readonly siteUrl: string
  readonly locale: SeoLocale
}): RouteHead {
  const { facts, unlisted, siteUrl, locale } = input
  if (facts === undefined) return {}
  if (facts === null) {
    if (!unlisted) return { meta: [{ name: 'robots', content: 'noindex,follow' }] }
    const address = `/classifications/${unlisted.kind}/${encodeURIComponent(unlisted.code)}`
    const words = translatorFor(locale, address)
    const { label, about } = KIND[unlisted.kind]
    return buildRouteHead({
      siteUrl,
      path: address,
      locale,
      title: `${[unlisted.code, unlisted.name].filter(Boolean).join(' ')} — ${words._(label)}${SITE_SUFFIX}`,
      description: words._(about),
      indexable: false,
    })
  }
  const path = `/classifications/${facts.kind}/${encodeURIComponent(facts.code)}`
  const translator = translatorFor(locale, path)
  const kind = translator._(KIND[facts.kind].label)
  const chapterCode = facts.code.split('.')[0]
  const named = facts.chapter ? `${facts.chapter}: ${facts.name}` : facts.name
  return buildRouteHead({
    siteUrl,
    path,
    locale,
    title: `${facts.code} ${named} — ${kind}${SITE_SUFFIX}`,
    // A functional code may be a receipt as well as a spending: the wording claims neither (review).
    description: translator._(msg`Codul ${facts.code} din ${kind}: ${named}. Denumirea oficială și locul lui în clasificație: din ce face parte și ce cuprinde.`),
    indexable: facts.code !== NO_CODE,
    languageAlternates: facts.inBothLanguages,
    breadcrumb: {
      above: [
        { name: translator._(msg`All Classifications`), path: `/classifications/${facts.kind}` },
        // The lists have two levels: a chapter and its codes.
        ...(facts.chapter ? [{ name: `${chapterCode} - ${facts.chapter}`, path: `/classifications/${facts.kind}/${chapterCode}` }] : []),
      ],
      name: `${facts.code} - ${facts.name}`,
    },
  })
}

/** A list's head: indexed under its own address; a search of it (`?q=`) or the tree view is crawled, not indexed. */
export function buildClassificationIndexHead(input: {
  readonly kind: ClassificationKind
  readonly siteUrl: string
  readonly locale: SeoLocale
  readonly search: { readonly q?: unknown; readonly view?: unknown }
}): RouteHead {
  const path = `/classifications/${input.kind}`
  const translator = translatorFor(input.locale, path)
  const kind = KIND[input.kind]
  const filtered = (typeof input.search.q === 'string' && input.search.q.trim() !== '') || input.search.view === 'tree'
  return buildRouteHead({
    siteUrl: input.siteUrl,
    path,
    locale: input.locale,
    title: `${translator._(kind.list)}${SITE_SUFFIX}`,
    description: translator._(kind.about),
    indexable: !filtered,
  })
}
