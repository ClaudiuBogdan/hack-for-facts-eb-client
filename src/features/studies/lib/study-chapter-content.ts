import { createModuleLoaderCache } from '@/lib/module-loader-cache'
import type { StudySlug } from '../registry/study-index'
import { studyBundle, type StudyChapterModule } from '../registry/study-catalog'
import type { StudyChapter, StudyLocale } from '../registry/study-types'

export type { StudyChapterModule }

/**
 * Every chapter's prose, one MDX file per chapter and language:
 * `src/features/studies/content/<slug>/chapters/<chapter id>.<locale>.mdx`.
 * Each study's glob is lazy and sits behind its publication status
 * (`study-catalog.ts`), so each file is its own chunk, loaded only for the
 * study a reader opens (never the learning modules' per-locale group in
 * `vite.config.ts`).
 */
const cache = createModuleLoaderCache<StudyChapterModule>()

function chapterPath(slug: StudySlug, chapterId: string, locale: StudyLocale): string {
  return `/src/features/studies/content/${slug}/chapters/${chapterId}.${locale}.mdx`
}

function chapterLoader(slug: StudySlug, key: string): (() => Promise<StudyChapterModule>) | undefined {
  return studyBundle(slug).chapters[key]
}

export type ChapterContentReference = {
  readonly slug: StudySlug
  readonly key: string
  readonly locale: StudyLocale
}

/** The file that holds a chapter's prose in `locale`, or null while that file is unwritten. */
export function resolveChapterContent(slug: StudySlug, chapterId: string, locale: StudyLocale): ChapterContentReference | null {
  const key = chapterPath(slug, chapterId, locale)
  return chapterLoader(slug, key) ? { slug, key, locale } : null
}

/** True when every written chapter has an English translation: only then is there an English edition. */
export function hasEnglishEdition(slug: StudySlug, chapters: readonly StudyChapter[]): boolean {
  const written = chapters.filter((chapter) => resolveChapterContent(slug, chapter.id, 'ro'))
  return written.length > 0 && written.every((chapter) => resolveChapterContent(slug, chapter.id, 'en'))
}

/**
 * The one language a reader gets the whole article in: English only when the
 * English edition is complete, Romanian otherwise (never a mix of chapters).
 * The loader, the hydration preload and the page all use it.
 */
export function articleLocale(slug: StudySlug, chapters: readonly StudyChapter[], readerLocale: StudyLocale): StudyLocale {
  return readerLocale === 'en' && hasEnglishEdition(slug, chapters) ? 'en' : 'ro'
}

/**
 * Loads every written chapter of a study in one language. A route's loader
 * calls it before a server render or a client navigation; a first load in the
 * browser calls it through the article component's `preload`, because the
 * router hydrates without running loaders and waits only for route chunks
 * (`@tanstack/router-core` `ssr-client`). Without it, hydration would suspend
 * on the prose.
 */
export async function preloadStudyChapters(slug: StudySlug, chapters: readonly StudyChapter[], locale: StudyLocale): Promise<void> {
  await Promise.all(
    chapters.map((chapter) => {
      const reference = resolveChapterContent(slug, chapter.id, locale)
      const loader = reference ? chapterLoader(slug, reference.key) : undefined
      return reference && loader ? cache.preload(reference.key, loader) : undefined
    }),
  )
}

/** A chapter's MDX component once loaded; suspends while it loads. */
export function readChapterContent(reference: ChapterContentReference): StudyChapterModule {
  const loader = chapterLoader(reference.slug, reference.key)
  if (!loader) throw new Error(`Missing study chapter: ${reference.key}`)
  return cache.read(reference.key, loader)
}
