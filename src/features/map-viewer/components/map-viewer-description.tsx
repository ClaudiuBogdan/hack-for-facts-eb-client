import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { flattenMarkdownLine } from './map-viewer-markdown-line'

/**
 * The map's description, its author's Markdown, through the maps' shared Markdown (no raw HTML, only http(s) links, in
 * a new tab) with images as their alt text: nothing is requested from another host, in an embed least of all.
 * Headings are capped below the page title.
 *
 * Clamped to three lines, with „Show more" only when the text runs past them: measured in the browser after render,
 * and again when the text or the width changes (the Markdown arrives a moment later). Clamped, every line is 24 px and
 * no block has a margin, so the cut falls between two lines; the last one fades. Opened, the blocks get their spacing.
 */

// react-markdown and remark-gfm load when a description is shown, not with every map.
const MapDescriptionMarkdown = lazy(() =>
  import('@/components/maps/advanced-map-analytics/map-description-markdown').then((module) => ({ default: module.MapDescriptionMarkdown })),
)

/** The maps' description styles (`MapDescriptionRenderer`'s), on a 24 px line. */
const PROSE = cn(
  'prose prose-sm max-w-none break-words text-muted-foreground leading-6 dark:prose-invert',
  'prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-foreground prose-headings:leading-6',
  'prose-h1:text-base prose-h1:mt-0 prose-h1:mb-1.5',
  'prose-h2:text-sm prose-h2:mt-3 prose-h2:mb-1',
  'prose-h3:text-sm prose-h3:mt-2.5 prose-h3:mb-1',
  'prose-h4:text-xs prose-h4:mt-2 prose-h4:mb-1 prose-h4:uppercase prose-h4:tracking-wide prose-h4:text-muted-foreground',
  'prose-p:my-1.5 prose-p:leading-6 prose-li:leading-6',
  'prose-ul:my-1.5 prose-ul:pl-5 prose-ol:my-1.5 prose-ol:pl-5 prose-li:my-0',
  'prose-blockquote:my-2 prose-blockquote:border-l-2 prose-blockquote:border-muted-foreground/30 prose-blockquote:pl-3 prose-blockquote:not-italic prose-blockquote:text-muted-foreground',
  'prose-code:rounded prose-code:bg-muted/60 prose-code:px-1 prose-code:py-0.5 prose-code:text-[0.85em] prose-code:before:content-none prose-code:after:content-none',
  'prose-hr:my-3 prose-hr:border-border',
  'prose-a:text-primary prose-a:underline-offset-2 hover:prose-a:underline',
)

/** Clamped: no block margins, so three 24 px lines are exactly 4.5rem. */
const CLAMPED = cn(
  'max-h-[4.5rem] overflow-hidden',
  'prose-p:my-0 prose-ul:my-0 prose-ol:my-0 prose-blockquote:my-0 prose-hr:my-0 prose-table:my-0 prose-pre:my-0',
  'prose-h1:my-0 prose-h2:my-0 prose-h3:my-0 prose-h4:my-0',
)

/** The last of the three lines fades out: the cut reads as meant. */
const FADE = '[mask-image:linear-gradient(to_bottom,#000_calc(100%-1.5rem),transparent)]'

export interface MapViewerDescriptionProps {
  readonly markdown: string
  /** Whether it is clamped; off, it is shown whole (the phone's drawer). */
  readonly clamp?: boolean
  readonly className?: string
}

export function MapViewerDescription({ markdown, clamp = true, className }: Readonly<MapViewerDescriptionProps>) {
  const boxRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const [overflows, setOverflows] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    // Opened, the box is as tall as its text: what was measured clamped still holds.
    if (!clamp || expanded || !box) return
    const measure = () => setOverflows(box.scrollHeight > box.clientHeight + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    for (const child of box.children) observer.observe(child)
    return () => observer.disconnect()
  }, [clamp, expanded, markdown])

  if (markdown.trim().length === 0) return null
  const clamped = clamp && !expanded
  return (
    <div className={className}>
      <div ref={boxRef} id={id} data-description-box="" className={cn(PROSE, clamped && CLAMPED, clamped && overflows && FADE)}>
        <Suspense fallback={null}>
          <MapDescriptionMarkdown description={markdown} allowImages={false} />
        </Suspense>
      </div>
      {clamp && (overflows || expanded) ? (
        <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((open) => !open)}>
          {expanded ? t({ message: 'Show less', context: 'map description' }) : t({ message: 'Show more', context: 'map description' })}
        </Button>
      ) : null}
    </div>
  )
}

export interface MapViewerDescriptionLineProps {
  readonly markdown: string
  /** Opens the whole description (the „About this map" dialog); the button is where the focus goes back. */
  readonly onMore: (opener: HTMLElement) => void
  readonly className?: string
}

/**
 * The description as one plain line, cut with an ellipsis, and „More" at its end when there is more to see: the line
 * runs past its width (measured in the browser, again on a resize), or the description has more than one part.
 */
export function MapViewerDescriptionLine({ markdown, onMore, className }: Readonly<MapViewerDescriptionLineProps>) {
  const { text, parts } = useMemo(() => flattenMarkdownLine(markdown), [markdown])
  const lineRef = useRef<HTMLSpanElement>(null)
  const [overflows, setOverflows] = useState(false)

  useEffect(() => {
    const line = lineRef.current
    if (!line) return
    const measure = () => setOverflows(line.scrollWidth > line.clientWidth + 1)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(line)
    return () => observer.disconnect()
  }, [text])

  if (!text) return null
  return (
    <p className={cn('flex min-w-0 items-baseline gap-1.5 text-sm text-muted-foreground', className)}>
      <span ref={lineRef} className="min-w-0 truncate">
        {text}
      </span>
      {overflows || parts > 1 ? (
        // An inline link-like button in the text's colour, its chevron saying it opens more.
        <button
          type="button"
          aria-haspopup="dialog"
          className="inline-flex shrink-0 items-center gap-0.5 self-center rounded-sm text-sm font-normal text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => onMore(event.currentTarget)}
        >
          {t`More`}
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      ) : null}
    </p>
  )
}
