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

/** What a study's figures module exports (`content/<slug>/figures/index.ts`). */
export interface StudyFiguresModule {
  readonly FIGURES: readonly StudyFigureDefinition[]
}
