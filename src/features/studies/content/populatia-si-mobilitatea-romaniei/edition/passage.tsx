import { referenceUrl } from './references'
import { useHydrated } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { STUDY_ARTICLE_TYPE as type } from '@/features/studies/components/study-theme'
import { SOURCES } from '..'
import { useStudyLinks, inline, subtle, methods } from './links'

function formatted(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith('**') ? (
      <strong key={i} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : part.startsWith('`') ? (
      <code key={i} className="text-[.88em] [overflow-wrap:anywhere]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  )
}
export function References({ refs, compact = false }: { readonly refs: string[][]; readonly compact?: boolean }) {
  const { url } = useStudyLinks()
  return (
    <ul className="grid gap-2 text-sm leading-5 [overflow-wrap:anywhere]">
      {refs.map(([name, href], i) => {
        if (name === 'source') {
          const source = SOURCES.find((s) => s.id === href)
          if (!source) throw new Error('Unresolved source ' + href)
          return (
            <li key={i}>
              <a href={source.original?.url ?? source.url} className={compact ? 'underline' : inline} target="_blank" rel="noopener noreferrer">
                {source.publisher} · {source.title.ro}
                {!compact && <ArrowUpRight aria-hidden size={14} className="ml-1 inline" />}
              </a>
            </li>
          )
        }
        const ext = /^https?:/.test(href)
        return (
          <li key={i}>
            {ext || href.startsWith('?') || href.startsWith('#') ? (
              <a
                href={referenceUrl(href, url)}
                target={ext ? '_blank' : undefined}
                rel={ext ? 'noopener noreferrer' : undefined}
                className={compact ? 'underline' : inline}
              >
                {name}
                {ext && !compact && <ArrowUpRight aria-hidden size={14} className="ml-1 inline" />}
              </a>
            ) : (
              <span>
                {name}
                <span className="block text-xs text-muted-foreground">Arhiva studiului · {href}</span>
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
type CitationProps = { readonly n: number; readonly refs: string[][]; readonly method: string }

// Only the open popover needs to resolve source URLs or subscribe to router state.
function CitationDetails({ n, refs, method }: CitationProps) {
  const { url } = useStudyLinks()
  return (
    <>
      <p className="mb-3 text-xs font-medium text-muted-foreground">Surse și note · {n}</p>
      <References refs={refs.filter(([, href]) => href !== '?v=metoda#' + method)} />
      <a className={subtle + ' mt-4 w-full border-t pt-3'} href={url('metoda', method)}>
        Cum am calculat <ArrowRight size={14} />
      </a>
    </>
  )
}

function Citation({ chapter, ...props }: CitationProps & { readonly chapter: number }) {
  const { n } = props
  const label = 'Surse și note, referința ' + n
  const className = 'relative ml-1 cursor-pointer align-super text-[.68em] leading-none font-semibold text-primary tabular-nums after:absolute after:-inset-2 hover:underline'
  if (!useHydrated()) {
    return <a className={className} aria-label={label} href={`#nota-${chapter}-${n}`}>{n}</a>
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={className} aria-label={label}>
          {n}
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-h-[65dvh] w-[min(90vw,23rem)] overflow-auto p-5" collisionPadding={14}>
        <CitationDetails {...props} />
      </PopoverContent>
    </Popover>
  )
}
function table(text: string) {
  const rows = text
    .split('\n')
    .filter((r) => r.startsWith('|') && !/^\|[ :-]+\|/.test(r))
    .map((r) => r.slice(1, -1).split('|'))
  return (
    <div className="overflow-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b">
              {r.map((v, j) =>
                i === 0 ? (
                  <th key={j} className="p-2">
                    {formatted(v)}
                  </th>
                ) : (
                  <td key={j} className="p-2">
                    {formatted(v)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function slug(s: string) {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_ -]/gu, '')
    .replace(/ /g, '-')
}
type Block = { text: string; refs: string[][]; method?: string }
export function BlockText({ block, chapter, n = 0 }: { readonly block: Block; readonly chapter?: number; readonly n?: number }) {
  const { text, refs } = block
  const citation =
    chapter !== undefined && refs.length > 0 && text ? <Citation chapter={chapter} n={n} method={block.method ?? methods[chapter]} refs={refs} /> : null
  if (text.startsWith('### '))
    return (
      <h3 id={slug(text.slice(4))} className={type.subheading + ' mt-11 scroll-mt-24 first:mt-0'}>
        {text.slice(4)}
      </h3>
    )
  return (
    <>
      {text.startsWith('|') ? (
        <>{table(text)}{citation && <div className="mt-1 text-right">{citation}</div>}</>
      ) : /^1\. /.test(text) ? (
        <ol className="list-decimal space-y-3 pl-5">
          {text.split('\n').map((line, i) => (
            <li key={i}>
              {formatted(line.replace(/^\d+\. /, ''))}
              {i === 0 ? citation : null}
            </li>
          ))}
        </ol>
      ) : text.startsWith('- ') ? (
        <ul className="list-disc space-y-3 pl-5">
          {text.split('\n').map((line, i) => (
            <li key={i}>
              {formatted(line.replace(/^- /, ''))}
              {i === 0 ? citation : null}
            </li>
          ))}
        </ul>
      ) : text ? (
        <p className="whitespace-pre-line [overflow-wrap:anywhere]">
          {formatted(text)}
          {citation}
        </p>
      ) : null}
      {(chapter === undefined || !text) && refs.length > 0 && <References refs={refs} />}
    </>
  )
}
