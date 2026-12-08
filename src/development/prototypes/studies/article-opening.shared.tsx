import type { ReactNode } from 'react'
import type { MDXComponents } from 'mdx/types'
import { Link } from '@tanstack/react-router'
import { CLAIMS, SOURCES, STUDY } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import Chapter2 from '@/features/studies/content/populatia-si-mobilitatea-romaniei/chapters/02-romania-metropolitana.ro.mdx'
import { FIGURES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/figures'
import { StudyProvider } from '@/features/studies/components/study-context'
import { findClaim } from '@/features/studies/components/use-study'
import { formatStudyClaim, formatStudyDate } from '@/features/studies/lib/study-format'
import type { StudyFigureDefinition } from '@/features/studies/registry/study-figure-types'
import type { StudyChapter } from '@/features/studies/registry/study-types'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

/**
 * What every direction of the article opening draws: the real study record,
 * the real claim ledger, the real chapter 2 prose and the real figure. Only
 * the first three chapters are shown (a shell, the written one, a shell), which
 * is the mix the real page has today.
 */
export const OPENING = {
  study: STUDY,
  chapters: STUDY.chapters,
  shown: STUDY.chapters.slice(0, 3),
  writtenChapterId: '02-romania-metropolitana',
  date: formatStudyDate(STUDY.revisedAt, 'ro'),
} as const

export function isWritten(chapter: StudyChapter): boolean {
  return chapter.id === OPENING.writtenChapterId
}

export function findFigure(id: string): StudyFigureDefinition {
  const figure = FIGURES.find((candidate) => candidate.id === id)
  if (!figure) throw new Error(`Unknown study figure: ${id}`)
  return figure
}

export function OpeningStudy({ children }: { readonly children: ReactNode }) {
  return <StudyProvider value={{ study: STUDY, claims: CLAIMS, sources: SOURCES, locale: 'ro' }}>{children}</StudyProvider>
}

/** Chapter 2's prose, drawn with a direction's own components. */
export function OpeningProse({ components }: { readonly components: MDXComponents }) {
  return <Chapter2 components={components} />
}

/** A number of the prose that opens its own row of the methodology page. */
export function OpeningClaim({ id }: { readonly id: string }) {
  const claim = findClaim(CLAIMS, id)
  return (
    <Link
      to="/studii/$slug/metodologie"
      params={{ slug: STUDY.slug }}
      hash={`cifra-${claim.id}`}
      className="font-semibold whitespace-nowrap text-foreground tabular-nums underline decoration-muted-foreground/60 decoration-dotted decoration-1 underline-offset-4 hover:text-primary hover:decoration-primary"
    >
      <data value={String(claim.value)}>{formatStudyClaim(claim, 'ro')}</data>
    </Link>
  )
}

export function VerifyLink({ figure, className = '' }: { readonly figure: StudyFigureDefinition; readonly className?: string }) {
  return (
    <Link
      to="/studii/$slug/metodologie"
      params={{ slug: STUDY.slug }}
      hash={`cifra-${figure.claimIds[0]}`}
      className={`inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline ${className}`}
    >
      Verifică datele <span aria-hidden="true">→</span>
    </Link>
  )
}

export function DraftBadge({ children = 'În lucru' }: { readonly children?: ReactNode }) {
  return <span className="inline-flex w-fit items-center rounded-sm bg-status-partial-bg px-1.5 py-0.5 text-xs font-medium text-status-partial-fg">{children}</span>
}
