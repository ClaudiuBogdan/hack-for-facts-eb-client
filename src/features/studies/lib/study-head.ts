import { buildRouteHead, localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import type { StudyMeta } from '../registry/study-types'
import { localized } from '../registry/study-types'

export type StudyPageKind = 'article' | 'demography' | 'methodology' | 'explorer' | 'editions' | 'visuals' | 'play'

export interface StudyHeadInput {
  readonly siteUrl: string
  readonly locale: SeoLocale
  readonly study: StudyMeta
  readonly kind: StudyPageKind
  readonly title: string
  readonly description: string
  /**
   * Whether the study has a complete English edition (`StudyPageData.translated`), on either
   * language's page. Without one the English twin shows Romanian prose and is not indexed, and
   * neither page names hreflang alternates.
   */
  readonly translated: boolean
  /** False for a view-state variant (D1, `docs/seo-agent-readiness.md`). */
  readonly bareAddress: boolean
  readonly search?: { readonly capitol?: unknown; readonly tema?: unknown }
  /** The localized names of the catalogue and the sub-page, for the breadcrumb. */
  readonly crumbs: { readonly catalogue: string; readonly page?: string }
}

export const STUDY_ROUTES = {
  article: '/studii/$slug',
  demography: '/studii/$slug/demografie',
  methodology: '/studii/$slug/metodologie',
  explorer: '/studii/$slug/exploreaza',
  editions: '/studii/$slug/editii',
  visuals: '/studii/$slug/sinteza',
  play: '/studii/$slug/play',
} as const satisfies Record<StudyPageKind, string>

export function studyPath(slug: string, kind: StudyPageKind): string {
  return STUDY_ROUTES[kind].replace('$slug', () => slug)
}

export function studyImage(study: StudyMeta | undefined, site: string, key: string) {
  const card = study?.shareCards?.[key]
  return card?.src
    ? { url: new URL(card.src, site).href, alt: card.label + ' · ' + card.title, width: 1200, height: 630 }
    : undefined
}

/** URL fragments never reach the crawler. Use only a registered chapter or theme from this page. */
function shareSelection({ kind, study, search }: StudyHeadInput) {
  if (kind === 'article') {
    const chapter = study.chapters.find(c => c.number === search?.capitol)
    if (chapter) return { key: chapter.id, param: 'capitol', value: String(chapter.number) }
  }
  if (kind === 'visuals' && typeof search?.tema === 'string') {
    const key = 'theme-' + search.tema
    if (study.shareCards?.[key]) return { key, param: 'tema', value: search.tema }
  }
}

/**
 * A study page's head: `buildRouteHead` with the study's indexing rules.
 *
 * - A draft is never indexed, whatever the address (it renders only under `yarn dev`).
 * - The English twin of an untranslated study is `noindex,follow` and names no alternates:
 *   its prose is the Romanian page's.
 * - Only a published, bare address carries JSON-LD: `Article` (or `WebPage`) and `BreadcrumbList`.
 */
export function buildStudyHead(input: StudyHeadInput) {
  const { siteUrl, locale, study, kind } = input
  const path = studyPath(study.slug, kind)
  const published = study.status === 'published'
  const indexable = published && input.bareAddress && (locale === 'ro' || input.translated)
  const url = localizedPageUrl({ siteUrl, path, locale })
  const catalogueUrl = localizedPageUrl({ siteUrl, path: '/studii', locale })
  const articleUrl = localizedPageUrl({ siteUrl, path: studyPath(study.slug, 'article'), locale })
  const studyTitle = localized(study.title, locale)

  const selection = shareSelection(input)
  const card = selection && study.shareCards?.[selection.key]
  const image = studyImage(study, siteUrl, selection?.key ?? kind) ?? (study.cover && {
    url: new URL(study.cover.src, siteUrl).href,
    alt: localized(study.cover.alt, locale),
    width: study.cover.width,
    height: study.cover.height,
  })
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: input.crumbs.catalogue, item: catalogueUrl },
      { '@type': 'ListItem', position: 2, name: studyTitle, item: articleUrl },
      ...(kind === 'article' || !input.crumbs.page ? [] : [{ '@type': 'ListItem', position: 3, name: input.crumbs.page, item: url }]),
    ],
  }
  const page =
    kind === 'article'
      ? {
          '@context': 'https://schema.org',
          '@type': 'Article',
          '@id': articleUrl + '#article',
          mainEntityOfPage: articleUrl,
          headline: studyTitle,
          ...(image ? { image: image.url } : {}),
          isAccessibleForFree: true,
          timeRequired: `PT${study.readingMinutes}M`,
          hasPart: study.chapters.map(({ anchor, title }) => ({
            '@type': 'WebPageElement',
            name: localized(title, locale),
            url: articleUrl + '#' + encodeURIComponent(anchor),
          })),
          description: input.description,
          inLanguage: input.translated ? locale : 'ro',
          url,
          ...(study.publishedAt ? { datePublished: study.publishedAt } : {}),
          dateModified: study.revisedAt,
          // People only: an AI co-author is named in the byline, but schema.org has no author type for it.
          author: study.authors
            .filter((author) => author.kind === 'person')
            .map((author) => ({ '@type': 'Person', name: author.name, ...(author.url ? { url: author.url } : {}) })),
          publisher: { '@type': 'Organization', name: 'Transparenta.eu', url: siteUrl },
        }
      : { '@context': 'https://schema.org', '@type': 'WebPage', name: input.title, url, isPartOf: { '@type': 'Article', url: articleUrl } }

  const head = buildRouteHead({
    markdownAlternate: locale === 'ro' && ['article', 'methodology', 'demography'].includes(kind),
    siteUrl,
    path,
    locale,
    title: card ? card.title + ' — TRANSPARENTA.EU' : input.title,
    description: card?.detail ?? input.description,
    indexable,
    languageAlternates: input.translated,
    ...(indexable ? { jsonLd: [page, breadcrumb] } : {}),
    image,
  })
  if (image) {
    if (image.url.endsWith('.png')) head.meta.push({ property: 'og:image:type', content: 'image/png' })
    if (!indexable) {
      const target = new URL(url)
      if (selection) target.searchParams.set(selection.param, selection.value)
      head.meta.push({ property: 'og:url', content: target.href })
    }
  }
  if (kind === 'article') {
    const type = head.meta.find(tag => tag.property === 'og:type')
    if (type) type.content = 'article'
    if (indexable && study.publishedAt) head.meta.push({ property: 'article:published_time', content: study.publishedAt })
    if (indexable) head.meta.push({ property: 'article:modified_time', content: study.revisedAt })
  }
  return head
}
