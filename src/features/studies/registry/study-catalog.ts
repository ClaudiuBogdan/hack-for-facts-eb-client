import type { ComponentType } from 'react'
import type { MDXComponents } from 'mdx/types'
import type { StudyPageKind } from '../lib/study-head'
import type { StudySlug } from './study-index'
import { POPULATIA_SI_MOBILITATEA_STATUS, visibleStudySlugs } from './study-index'
import type { StudyFiguresModule } from './study-figure-types'
import type { StudyContentModule, StudyMeta } from './study-types'

export type StudyChapterModule = {
  readonly default: ComponentType<{ readonly components?: MDXComponents }>
}

/** Everything a study loads on demand: its metadata, claims and sources, its figures and its chapters' prose. */
export interface StudyBundle {
  readonly content: () => Promise<StudyContentModule>
  /** Optional page layouts loaded separately so Play and the maps stay off the article path. */
  readonly views?: Partial<Record<StudyPageKind, () => Promise<ComponentType>>>
  readonly figures: () => Promise<StudyFiguresModule>
  /** One loader per MDX file, keyed by its path from the project root (`/src/features/studies/content/<slug>/chapters/<chapter id>.<locale>.mdx`). */
  readonly chapters: Readonly<Record<string, () => Promise<StudyChapterModule>>>
}

/**
 * Each study's code, behind its publication status. Only loaders and lazy
 * components import this module (`-route-tree-weight.test.ts`, family
 * "studies").
 *
 * The gate compares the study's status constant with `import.meta.env.DEV`,
 * both known when the bundle is built, so a production build drops a draft's
 * branch and with it every `import()` of its content: no chunk of a draft is
 * published, even unrouted. A new study adds its entry here with the same
 * gate; `yarn build` and the check in `docs/studies/README.md` prove it.
 */
const STUDY_BUNDLES: Readonly<Record<StudySlug, StudyBundle | undefined>> = {
  'populatia-si-mobilitatea-romaniei':
    POPULATIA_SI_MOBILITATEA_STATUS !== 'draft' || import.meta.env.DEV
      ? {
          content: () => import('../content/populatia-si-mobilitatea-romaniei'),
          views: {
            article: () => import('../content/populatia-si-mobilitatea-romaniei/edition/reading').then((m) => m.Reader),
            demography: () => import('../content/populatia-si-mobilitatea-romaniei/edition/demography').then((m) => m.Demography),
            methodology: () => import('../content/populatia-si-mobilitatea-romaniei/edition/support').then((m) => m.Evidence),
            editions: () => import('../content/populatia-si-mobilitatea-romaniei/edition/errata').then((m) => m.Errata),
            visuals: () => import('../content/populatia-si-mobilitatea-romaniei/edition/visuals').then((m) => m.Visuals),
            play: () => import('../content/populatia-si-mobilitatea-romaniei/edition/local').then((m) => m.Local),
          },
          figures: () => import('../content/populatia-si-mobilitatea-romaniei/figures'),
          chapters: import.meta.glob<StudyChapterModule>('/src/features/studies/content/populatia-si-mobilitatea-romaniei/chapters/*.mdx'),
        }
      : undefined,
}

/** A study's code; throws for a draft in a production build, which no route reaches (the routes answer 404 first). */
export function studyBundle(slug: StudySlug): StudyBundle {
  const bundle = STUDY_BUNDLES[slug]
  if (!bundle) throw new Error(`Study not in this build: ${slug}`)
  return bundle
}

export function loadStudyContent(slug: StudySlug): Promise<StudyContentModule> {
  return studyBundle(slug).content()
}

/** The metadata of every study this build may show, in catalogue order. */
export async function loadVisibleStudies(): Promise<readonly StudyMeta[]> {
  const modules = await Promise.all(visibleStudySlugs().map((slug) => loadStudyContent(slug)))
  return modules.map((module) => module.STUDY)
}
