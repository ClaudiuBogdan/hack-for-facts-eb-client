import { useEffect, useRef, useState } from 'react'
import { List } from 'lucide-react'
import { Trans, useLingui } from '@lingui/react/macro'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { localized } from '../registry/study-types'
import { StudyChapterPicture } from './study-chapter-picture'
import { STUDY_ARTICLE_ANCHOR, isPlainActivation } from './study-links'
import { STUDY_ARTICLE_LAYOUT, STUDY_LINK, STUDY_POPOVER_STILL } from './study-theme'
import { useStudy } from './use-study'

/**
 * The reading line, in pixels from the top of the screen: twice the bar's
 * height. A section a contents link has just jumped to sits right under the
 * bar (`scroll-mt-12`), above this line; the next one, even when a chapter in
 * progress is only a few lines tall, is still under it.
 */
const READING_LINE = 96

/**
 * Where the reader is, read from the page once per frame while it scrolls:
 *
 * - how far through the article they are, written straight onto the line's
 *   transform (no render per scroll event). It is measured on the article, not
 *   on the document: the app footer under it is tall, and a reader at the last
 *   sentence should see a full line;
 * - the chapter under their eyes (the last section whose top has passed the
 *   reading line), or null before the first one. React hears about it only
 *   when it changes.
 *
 * Both follow the reader's own scrolling (DESIGN.md §Motion), so there is
 * nothing to switch off for reduced motion. Reading the page on every frame,
 * rather than waiting for an observer to report a crossing, means a jump over
 * several chapters or back to the cover cannot leave a stale chapter marked.
 */
function useReadingPosition(anchors: readonly string[]) {
  const line = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<string | null>(null)
  const key = anchors.join(' ')
  useEffect(() => {
    const article = document.getElementById(STUDY_ARTICLE_ANCHOR.article)
    if (!article) return
    const sections = key.split(' ').flatMap((anchor) => document.getElementById(anchor) ?? [])
    let frame = 0
    const update = () => {
      frame = 0
      const box = article.getBoundingClientRect()
      const distance = box.height - window.innerHeight
      const done = distance > 0 ? Math.min(1, Math.max(0, -box.top / distance)) : 0
      line.current?.style.setProperty('--reading-progress', done.toFixed(4))
      let reading: string | null = null
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= READING_LINE) reading = section.id
      }
      setActive(reading)
    }
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [key])
  return { line, active }
}

/**
 * One slim bar that stays at the top of the page from the contents down. It
 * holds the whole chapter navigation in a single control (nothing sits beside
 * the text while reading, and the contents are one tap away on a phone) and
 * the reading-progress line on its lower edge.
 *
 * On the server the control is a link to the contents list right under it,
 * which is the navigation of a reader without script. With script, a plain
 * click, Enter or Space opens the same list in a popover instead, with the
 * chapter being read marked.
 */
export function StudyReadingBar() {
  const { study, locale } = useStudy()
  const { t } = useLingui()
  const { line, active } = useReadingPosition(study.chapters.map((chapter) => chapter.anchor))
  const [open, setOpen] = useState(false)
  // A chapter link closes the list and lets the browser land on the chapter: focus must not be pulled back to the bar.
  const followed = useRef(false)
  const follow = () => {
    followed.current = true
    setOpen(false)
  }
  const current = study.chapters.find((chapter) => chapter.anchor === active)
  return (
    <div className="sticky top-0 z-30 border-b bg-background print:hidden">
      {/* The top rule spans the content, not the screen (owner, 8 December 2026); the bottom one and the progress line run full width. */}
      <div className={STUDY_ARTICLE_LAYOUT.page}>
        <div className="flex h-12 items-center justify-between gap-4 border-t">
          <Popover
            open={open}
            onOpenChange={(next) => {
              if (!next) setOpen(false)
            }}
          >
            <PopoverTrigger asChild>
              <a
                href={`#${STUDY_ARTICLE_ANCHOR.contents}`}
                role="button"
                onClick={(event) => {
                  if (!isPlainActivation(event)) return
                  event.preventDefault()
                  setOpen((value) => !value)
                }}
                onKeyDown={(event) => {
                  // A link answers Enter by itself; as a button it must answer Space too.
                  if (event.key !== ' ') return
                  event.preventDefault()
                  setOpen((value) => !value)
                }}
                className={`-mx-2 flex h-10 min-w-0 items-center gap-2.5 rounded-md px-2 text-sm hover:bg-muted aria-expanded:bg-muted ${STUDY_LINK.focus}`}
              >
                <List className="size-4 shrink-0" aria-hidden="true" />
                <span className="shrink-0 font-medium">
                  <Trans>Cuprins</Trans>
                </span>{' '}
                <span className="truncate text-muted-foreground">{current ? `${current.number}. ${localized(current.title, locale)}` : localized(study.title, locale)}</span>
              </a>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              collisionPadding={12}
              onCloseAutoFocus={(event) => {
                if (!followed.current) return
                followed.current = false
                event.preventDefault()
              }}
              className={`max-h-[var(--radix-popover-content-available-height)] w-[22rem] max-w-[var(--radix-popover-content-available-width)] overflow-y-auto p-2 ${STUDY_POPOVER_STILL}`}
            >
              <nav aria-label={t`Cuprins`}>
                <ol>
                  {study.chapters.map((chapter) => (
                    <li key={chapter.id}>
                      <a
                        href={`#${chapter.anchor}`}
                        aria-current={current?.id === chapter.id ? 'location' : undefined}
                        onClick={follow}
                        className={`group grid min-h-11 grid-cols-[1.25rem_minmax(0,1fr)] items-baseline gap-x-2 rounded-sm px-2 py-2.5 text-sm leading-5 hover:bg-muted aria-[current]:bg-muted aria-[current]:font-medium ${STUDY_LINK.focus}`}
                      >
                        <span className="text-right text-muted-foreground tabular-nums group-aria-[current]:text-primary">{chapter.number}</span>
                        <span className="text-pretty">{localized(chapter.title, locale)}</span>
                      </a>
                    </li>
                  ))}
                </ol>
                <a
                  href={`#${STUDY_ARTICLE_ANCHOR.article}`}
                  onClick={follow}
                  className={`mt-1 flex min-h-11 items-center gap-2 border-t px-2 text-sm text-muted-foreground hover:text-foreground ${STUDY_LINK.focus}`}
                >
                  <span aria-hidden="true">↑</span> <Trans>Începutul studiului</Trans>
                </a>
              </nav>
            </PopoverContent>
          </Popover>
          {current ? <StudyChapterPicture chapterId={current.id} size="xs" className="hidden @md/article:block" /> : null}
        </div>
      </div>
      <div ref={line} className="absolute inset-x-0 -bottom-px h-0.5 origin-left scale-x-[var(--reading-progress,0)] bg-primary" aria-hidden="true" />
    </div>
  )
}
