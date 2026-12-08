import type { StudySlug } from '../registry/study-index'
import { loadStudyContent, loadVisibleStudies } from '../registry/study-catalog'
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

export async function loadStudyPage({ slug, locale, withChapters }: { readonly slug: StudySlug; readonly locale: string; readonly withChapters: boolean }): Promise<StudyPageData> {
  const content = await loadStudyContent(slug)
  const chapters = content.STUDY.chapters
  if (withChapters) await Promise.all([preloadStudyChapters(slug, chapters, articleLocale(slug, chapters, toStudyLocale(locale))), preloadStudyFigures(slug)])
  return {
    study: content.STUDY,
    claims: content.CLAIMS,
    sources: content.SOURCES,
    translated: hasEnglishEdition(slug, chapters),
  }
}

function safeDecode(pathname: string): string {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

/**
 * The browser's first render of an article: the router hydrates without
 * running loaders, so the article component's `preload` loads the chapters the
 * server rendered, in the language the server chose (`articleLocale`, from the
 * address and the document's language). The router matches paths without
 * regard to case, so this does too.
 */
export async function preloadArticleForHydration(): Promise<void> {
  if (typeof window === 'undefined') return
  // The router matches the decoded path (`/stud%69i/…` is `/studii/…`), so this reads the decoded one too.
  const pathname = safeDecode(window.location.pathname)
  const slug = /^\/studii\/([^/]+)\/?$/iu.exec(pathname)?.[1]
  if (!slug) return
  const { findVisibleStudy } = await import('../registry/study-index')
  const entry = findVisibleStudy(slug)
  if (!entry) return
  const content = await loadStudyContent(entry.slug)
  const chapters = content.STUDY.chapters
  await Promise.all([
    preloadStudyChapters(entry.slug, chapters, articleLocale(entry.slug, chapters, toStudyLocale(document.documentElement.lang))),
    preloadStudyFigures(entry.slug),
  ])
}

export async function loadStudyCatalogue(): Promise<{ readonly studies: readonly StudyMeta[] }> {
  return { studies: await loadVisibleStudies() }
}
