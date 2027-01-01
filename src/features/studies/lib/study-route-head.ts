import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { localized } from '../registry/study-types'
import { STUDY_SEARCH_KEYS } from './studies-route-contract'
import { buildStudyHead, studyPath, type StudyPageKind } from './study-head'
import type { StudyPageData } from './study-page-loader'

/**
 * True when the address carries no view state (D1): none of this page's own keys with a value. `lang` is the language
 * twin, and a key the contract dropped is written back as `undefined`.
 */
export function isBareAddress(kind: StudyPageKind | 'catalogue', search: object): boolean {
  return (STUDY_SEARCH_KEYS[kind] ?? []).every((key) => (search as Readonly<Record<string, unknown>>)[key] === undefined)
}

/**
 * The `head` of the study pages. Read in the request's own language
 * (`translatorFor`): the shared Lingui instance may hold another request's.
 */
export function studyRouteHead({
  loaderData,
  siteUrl,
  locale: requestLocale,
  kind,
  search,
}: {
  readonly loaderData: StudyPageData | undefined
  readonly siteUrl: string | undefined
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
  const pages: Record<StudyPageKind, string | undefined> = {
    article: undefined,
    demography: translator._(msg`Analiză demografică`),
    methodology,
    explorer,
    editions,
    visuals: translator._(msg`Sinteză vizuală`),
    play: 'Play',
  }
  const page = pages[kind]

  const title = page ? `${page} — ${studyTitle} — Transparenta.eu` : `${studyTitle} — TRANSPARENTA.EU`
  const descriptions: Record<StudyPageKind, string> = {
    visuals: translator._(msg`Graficele studiului „${studyTitle}”, cu datele și sursele fiecărei comparații.`),
    play: translator._(msg`Cât de bine îți cunoști localitatea? Alege un loc și răspunde la întrebări pe baza datelor din studiu.`),
    article: localized(study.description, locale),
    demography: translator._(msg`Distribuția populației, vârstele, domiciliul și generațiile din România. Date și metode de calcul.`),
    methodology: translator._(msg`Sursele, definițiile și calculele din spatele fiecărei cifre din studiul „${studyTitle}”.`),
    explorer: translator._(
      msg`Cum arată situația în localitatea ta: populație, vârstă, locuințe, muncă și servicii, comparate cu județul și cu țara.`,
    ),
    editions: translator._(msg`Edițiile studiului „${studyTitle}” și fiecare corectură, cu data ei și cifrele pe care le-a schimbat.`),
  }
  const description = descriptions[kind]

  return buildStudyHead({
    siteUrl: siteUrl ?? getSiteUrl(),
    locale,
    study,
    kind,
    title,
    description,
    translated: loaderData.translated,
    bareAddress: isBareAddress(kind, search),
    search,
    crumbs: { catalogue, ...(page ? { page } : {}) },
  })
}
