import { buildRouteHead, localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import type { StudyMeta } from '../registry/study-types'
import { localized } from '../registry/study-types'

export type StudyPageKind = 'article' | 'methodology' | 'explorer' | 'editions'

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
  /** The localized names of the catalogue and the sub-page, for the breadcrumb. */
  readonly crumbs: { readonly catalogue: string; readonly page?: string }
}

export function studyPath(slug: string, kind: StudyPageKind): string {
  if (kind === 'methodology') return `/studii/${slug}/metodologie`
  if (kind === 'explorer') return `/studii/${slug}/exploreaza`
  if (kind === 'editions') return `/studii/${slug}/editii`
  return `/studii/${slug}`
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
          headline: studyTitle,
          description: input.description,
          inLanguage: input.translated ? locale : 'ro',
          url,
          ...(study.publishedAt ? { datePublished: study.publishedAt } : {}),
          dateModified: study.revisedAt,
          author: study.authors.map((author) => ({ '@type': 'Organization', name: author.name, ...(author.url ? { url: author.url } : {}) })),
          publisher: { '@type': 'Organization', name: 'Transparenta.eu', url: siteUrl },
        }
      : { '@context': 'https://schema.org', '@type': 'WebPage', name: input.title, url, isPartOf: { '@type': 'Article', url: articleUrl } }

  return buildRouteHead({
    siteUrl,
    path,
    locale,
    title: input.title,
    description: input.description,
    indexable,
    languageAlternates: input.translated,
    ...(indexable ? { jsonLd: [page, breadcrumb] } : {}),
    ...(study.cover
      ? { image: { url: `${siteUrl}${study.cover.src}`, alt: localized(study.cover.alt, locale), width: study.cover.width, height: study.cover.height } }
      : {}),
  })
}
