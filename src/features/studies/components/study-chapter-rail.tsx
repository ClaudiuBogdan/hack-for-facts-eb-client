import { useEffect, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { resolveChapterContent } from '../lib/study-chapter-content'
import type { StudyChapter } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { STUDY_LINK, STUDY_RULE } from './study-theme'
import { useStudy } from './use-study'

/**
 * The chapter whose section is under the reader's eyes, or null before the
 * first one. An indicator reporting where the reader is (DESIGN.md §Motion):
 * nothing is hidden, and without script the list is simply a list.
 */
function useActiveChapter(chapters: readonly StudyChapter[]): string | null {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id)
        }
      },
      // A thin band a quarter of the way down the screen: the section crossing it is the one being read.
      { rootMargin: '-25% 0px -70% 0px' },
    )
    for (const chapter of chapters) {
      const element = document.getElementById(chapter.anchor)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [chapters])
  return active
}

/**
 * The study's chapter list. On a wide screen it is the rail: it stays beside
 * the text and marks the chapter being read. On a narrow one it is the list
 * under the header. A chapter that is not written yet says so in words.
 */
export function StudyChapterRail() {
  const { study, locale } = useStudy()
  const active = useActiveChapter(study.chapters)
  return (
    <nav
      aria-labelledby="cuprins-titlu"
      className={`${STUDY_RULE.strong} pt-4 pb-10 @5xl/study:sticky @5xl/study:top-6 @5xl/study:max-h-[calc(100dvh-3rem)] @5xl/study:self-start @5xl/study:overflow-y-auto @5xl/study:pb-0`}
    >
      <h2 id="cuprins-titlu" className="text-sm font-semibold">
        <Trans>Cuprins</Trans>
      </h2>
      <ol className="mt-3 grid gap-x-8 @xl/study:grid-cols-2 @5xl/study:grid-cols-1">
        {study.chapters.map((chapter) => {
          const written = resolveChapterContent(study.slug, chapter.id, locale) !== null
          return (
            <li key={chapter.id}>
              <a
                href={`#${chapter.anchor}`}
                aria-current={active === chapter.anchor ? 'location' : undefined}
                className={`group flex gap-3 py-1.5 text-sm leading-5 text-muted-foreground hover:text-foreground aria-[current]:font-medium aria-[current]:text-foreground ${STUDY_LINK.focus}`}
              >
                <span className="w-4 shrink-0 tabular-nums group-aria-[current]:text-primary">{chapter.number}</span>
                <span className="text-pretty">
                  {localized(chapter.title, locale)}
                  {written ? null : (
                    <span className="block text-xs font-normal text-muted-foreground">
                      <Trans>în lucru</Trans>
                    </span>
                  )}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
