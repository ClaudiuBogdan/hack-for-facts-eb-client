import type { I18n } from '@lingui/core'
import { categoryLandingOf, landingName, landingTitle, pageTitle } from './analytics-head'
import { cpvKey, type AnalyticsSearch, type Query } from './analytics-model'
import { headline, type Namer } from './analytics-text'

/**
 * The browser tab's title for a question, as the route's head would give it
 * with every name read: a named landing by its category, the bare page by
 * the page, any other question by its headline; null while a landing's name
 * is not read yet (the head's title stands meanwhile).
 */
export function documentTitleOf(i18n: I18n, search: AnalyticsSearch, query: Query, namer: Namer): string | null {
  const landing = categoryLandingOf(search)
  if (landing) {
    const name = landingName(landing.code, i18n.locale, namer.names?.cpv.get(cpvKey(landing.code)))
    return name ? landingTitle(i18n, landing, name) : null
  }
  if (Object.keys(search).length === 0) return pageTitle(i18n)
  return `${headline(query, namer)} — Transparenta.eu`
}
