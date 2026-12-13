import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { localized } from '../registry/study-types'
import { buildStudyHead, studyPath, type StudyPageKind } from './study-head'
import type { StudyPageData } from './study-page-loader'

/**
 * True when the address carries no view state: `lang` is the language twin, not a
 * variant (D1), and a key the contract dropped is written back as `undefined`.
 */
export function isBareAddress(search: object): boolean {
  return Object.entries(search).every(([key, value]) => key === 'lang' || value === undefined)
}

/**
 * The `head` of the three study pages. Read in the request's own language
 * (`translatorFor`): the shared Lingui instance may hold another request's.
 */
export function studyRouteHead({
  loaderData,
  locale: requestLocale,
  kind,
  search,
}: {
  readonly loaderData: (StudyPageData & { readonly requestSiteUrl?: string }) | undefined
  readonly locale: string
  readonly kind: StudyPageKind
  readonly search: object
}) {
  // A not-found match has no loader data: the root's head stands.
  if (!loaderData) return {}
  const locale = requestLocale === 'en' ? 'en' : 'ro'
  const translator = translatorFor(locale, studyPath(loaderData.study.slug, kind))
  const { study } = loaderData
  const studyTitle = localized(study.title, locale)
  const catalogue = translator._(msg`Studii`)
  const methodology = translator._(msg`Metodologie și surse`)
  const explorer = translator._(msg`Explorează localitățile`)
  const editions = translator._(msg`Ediții și corecturi`)
  const pages: Record<StudyPageKind, string | undefined> = { article: undefined, methodology, explorer, editions }
  const page = pages[kind]

  const title = page ? `${page} — ${studyTitle} — Transparenta.eu` : `${studyTitle} — ${catalogue} — Transparenta.eu`
  const descriptions: Record<StudyPageKind, string> = {
    article: localized(study.description, locale),
    methodology: translator._(msg`Sursele, definițiile și calculele din spatele fiecărei cifre din studiul „${studyTitle}”.`),
    explorer: translator._(msg`Cum arată situația în localitatea ta: populație, vârstă, locuințe, muncă și servicii, comparate cu județul și cu țara.`),
    editions: translator._(msg`Edițiile studiului „${studyTitle}” și fiecare corectură, cu data ei și cifrele pe care le-a schimbat.`),
  }
  const description = descriptions[kind]

  return buildStudyHead({
    siteUrl: loaderData.requestSiteUrl ?? getSiteUrl(),
    locale,
    study,
    kind,
    title,
    description,
    translated: loaderData.translated,
    bareAddress: isBareAddress(search),
    crumbs: { catalogue, ...(page ? { page } : {}) },
  })
}
