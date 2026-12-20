import type { ComponentType } from 'react'
import { createModuleLoaderCache } from '@/lib/module-loader-cache'
import type { StudyPageKind } from './study-head'
import type { StudySlug } from '../registry/study-index'
import { loadStudyContent, loadVisibleStudies, studyBundle } from '../registry/study-catalog'
import type { StudyClaim, StudyLocale, StudyMeta, StudySource } from '../registry/study-types'
import { articleLocale, hasEnglishEdition, preloadStudyChapters } from './study-chapter-content'
import { preloadStudyFigures } from './study-figures'

/**
 * What a study page's loader returns. Metadata, claims and sources are small
 * and the page needs them on the server and in the browser; a figure's data
 * never goes through loader data (it would be written into the HTML twice).
 */
export interface StudyPageData {
  readonly study: StudyMeta
  readonly claims: readonly StudyClaim[]
  readonly sources: readonly StudySource[]
  /**
   * Whether the study has a complete English edition, whatever the reader's
   * language: it decides the English twin's indexing and the hreflang pair,
   * and whether an English reader gets English prose.
   */
  readonly translated: boolean
}

export function toStudyLocale(locale: string): StudyLocale {
  return locale === 'en' ? 'en' : 'ro'
}

/** The language a study page shows its own text in: the reader's when the study is translated, Romanian otherwise. */
export function studyTextLocale(data: Pick<StudyPageData, 'translated'>, readerLocale: StudyLocale): StudyLocale {
  return readerLocale === 'en' && data.translated ? 'en' : 'ro'
}

type DefaultPage = ComponentType<{ readonly data: StudyPageData; readonly readerLocale: StudyLocale }>
type StudyViewModule = { readonly custom: true; readonly Page: ComponentType } | { readonly custom: false; readonly Page: DefaultPage }

const defaultPages: Partial<Record<StudyPageKind, () => Promise<DefaultPage>>> = {
  article: () => import('../components/study-article-page').then((m) => m.StudyArticlePage),
  methodology: () => import('../components/study-methodology-page').then((m) => m.StudyMethodologyPage),
  editions: () => import('../components/study-editions-page').then((m) => m.StudyEditionsPage),
}

const views = createModuleLoaderCache<StudyViewModule>()

// Select the layout before importing it. An edition with its own reader
// should never download the generic reader and its figure components too.
function viewLoader(slug: StudySlug, kind: StudyPageKind): (() => Promise<StudyViewModule>) | undefined {
  const custom = studyBundle(slug).views?.[kind]
  if (custom) return async () => ({ custom: true, Page: await custom() })
  const fallback = defaultPages[kind]
  if (fallback) return async () => ({ custom: false, Page: await fallback() })
}

export function readStudyView(slug: StudySlug, kind: StudyPageKind) {
  const loader = viewLoader(slug, kind)
  return loader ? views.read(`${slug}/${kind}`, loader) : null
}

// Use the same imports on the server, on client navigation and before hydration.
async function prepareStudyPage(slug: StudySlug, kind: StudyPageKind, locale: string) {
  const loader = viewLoader(slug, kind)
  const content = loadStudyContent(slug)
  const [study, view] = await Promise.all([
    content,
    loader && views.preload(`${slug}/${kind}`, loader),
    kind === 'article' && !studyBundle(slug).views?.article &&
      content.then(({ STUDY }) => {
        const language = articleLocale(slug, STUDY.chapters, toStudyLocale(locale))
        return preloadStudyChapters(slug, STUDY.chapters, language)
      }),
    kind === 'article' && !studyBundle(slug).views?.article && preloadStudyFigures(slug),
  ])
  return { content: study, custom: view?.custom }
}

export async function loadStudyPage({
  slug,
  locale,
  kind,
}: {
  readonly slug: StudySlug
  readonly locale: string
  readonly kind: StudyPageKind
}): Promise<StudyPageData> {
  const { content, custom } = await prepareStudyPage(slug, kind, locale)
  // Custom views import the ledger directly. Don't duplicate it in the serialized router state.
  return {
    study: content.STUDY,
    claims: custom ? [] : content.CLAIMS,
    sources: custom ? [] : content.SOURCES,
    translated: hasEnglishEdition(slug, content.STUDY.chapters),
  }
}

function safeDecode(pathname: string): string {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

// The router hydrates without running loaders. Resolve only the visible study on the requested page.
export async function preloadStudyPageForHydration(kind: StudyPageKind): Promise<void> {
  if (typeof window === 'undefined') return
  const slug = /^\/studii\/([^/]+)(?:\/|$)/iu.exec(safeDecode(window.location.pathname))?.[1]
  if (!slug) return
  const { findVisibleStudy } = await import('../registry/study-index')
  const entry = findVisibleStudy(slug)
  if (entry) await prepareStudyPage(entry.slug, kind, document.documentElement.lang)
}

export async function loadStudyCatalogue(): Promise<{ readonly studies: readonly StudyMeta[] }> {
  return { studies: await loadVisibleStudies() }
}
