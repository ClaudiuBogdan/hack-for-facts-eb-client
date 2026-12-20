import type { ComponentType } from 'react'
import type { LocalizedText, StudyLocale } from './study-types'

export interface StudyFigureTable {
  readonly caption: LocalizedText
  readonly columns: readonly LocalizedText[]
  /** Cells as display strings, already formatted for the reader's language. */
  readonly rows: (locale: StudyLocale) => readonly (readonly string[])[]
}

/**
 * One figure of a study. The static view is plain SVG or HTML drawn from real
 * data and rendered on the server: it is what crawlers, readers without
 * JavaScript and the first paint see. The interactive view, when there is one,
 * loads in the browser once the figure scrolls near the viewport and replaces
 * the static view in the same reserved box.
 */
export interface StudyFigureDefinition {
  readonly id: string
  readonly title: LocalizedText
  /** One or two sentences beside the figure: what to look at, and what it does not show. */
  readonly caption: LocalizedText
  readonly claimIds: readonly string[]
  readonly sourceIds: readonly string[]
  /**
   * Classes for the box both views share (a minimum height). The box stays still when the interactive view
   * arrives only because the two views are one skeleton (DESIGN.md §Editorial & long-form): keep them so.
   */
  readonly boxClassName: string
  readonly Static: ComponentType<{ readonly locale: StudyLocale }>
  readonly loadInteractive?: () => Promise<{ readonly default: ComponentType<{ readonly locale: StudyLocale }> }>
  /** The accessible table alternative, and the basis of the figure's download. */
  readonly table: StudyFigureTable
}

/**
 * A study's own pictures and words around the article's text, which belong to
 * no chapter: the cover's picture, one pixel drawing per chapter, the band of
 * highlights after the contents and the sentences set as pull-quotes. They
 * live in the figures module because the route preloads it with the article,
 * so none of them makes the first render wait (docs/studies/README.md).
 */
export interface StudyArticleArt {
  /** Beside the title on the cover: decoration, with its own key. */
  readonly Cover?: ComponentType<{ readonly locale: StudyLocale }>
  /**
   * One drawing per chapter id, rows of 32 characters, 16 rows, in the inks of
   * `STUDY_PIXEL_INKS` (`components/study-pixel-picture.tsx`). A chapter without
   * one is drawn without a picture.
   */
  readonly chapterPictures: Readonly<Record<string, readonly string[]>>
  /** The band after the contents. It renders the band's title as an `h2` with `titleId`. */
  readonly Highlights?: ComponentType<{ readonly locale: StudyLocale; readonly titleId: string }>
  /**
   * Sentences of the prose repeated large beside their paragraph. Each is drawn
   * only where a paragraph contains it word for word, so a quote can never say
   * what the chapter does not; `phone` also shows it on a narrow page, above
   * its paragraph.
   */
  readonly pullQuotes: readonly { readonly text: LocalizedText; readonly phone: boolean }[]
}

/** What a study's figures module exports (`content/<slug>/figures/index.ts`). */
export interface StudyFiguresModule {
  readonly FIGURES: readonly StudyFigureDefinition[]
  readonly ARTICLE?: StudyArticleArt
}
