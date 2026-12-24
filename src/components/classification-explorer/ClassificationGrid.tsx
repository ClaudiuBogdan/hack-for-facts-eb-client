import { useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ChevronRight, Layers } from 'lucide-react'
import { Trans } from '@lingui/react/macro'
import { keepLanguage } from '@/lib/keep-language'
import type { ClassificationNode, ClassificationType } from '@/types/classification-explorer'
import { TextHighlight } from './TextHighlight'

type ClassificationGridProps = {
  readonly type: ClassificationType
  readonly items: readonly ClassificationNode[]
  readonly searchTerm?: string
}

/** A list up to this long is drawn whole, in the server's HTML too: the chapters. A search can find a thousand codes. */
const WHOLE_LIST_MAX = 100

export function ClassificationGrid({
  type,
  items,
  searchTerm = '',
}: ClassificationGridProps) {
  if (items.length === 0) {
    return (
      <div className="flex h-96 items-center justify-center rounded-lg border border-dashed">
        <div className="text-center space-y-2">
          <Layers className="mx-auto h-12 w-12 text-muted-foreground/50" />
          <p className="text-muted-foreground">
            <Trans>No classifications found</Trans>
          </p>
        </div>
      </div>
    )
  }

  const Rows = items.length <= WHOLE_LIST_MAX ? WholeList : VirtualList

  return (
    <div className="space-y-4">
      {/* Stats bar */}
      <div className="flex items-center rounded-lg border bg-muted/30 px-4 py-3">
        <div className="flex items-center gap-2 text-sm">
          <Layers className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{items.length}</span>
          <span className="text-muted-foreground">
            <Trans>classifications</Trans>
          </span>
        </div>
      </div>

      <Rows type={type} items={items} searchTerm={searchTerm} />
    </div>
  )
}

type RowsProps = Required<ClassificationGridProps>

const LIST_BOX = 'h-[calc(100vh-280px)] md:h-[calc(100vh-300px)] overflow-auto rounded-lg border bg-card'

function WholeList({ type, items, searchTerm }: RowsProps) {
  return (
    <div className={LIST_BOX} style={{ contain: 'strict' }}>
      <div className="divide-y">
        {items.map((item) => (
          <div key={item.code}>
            <ClassificationRow type={type} item={item} searchTerm={searchTerm} />
          </div>
        ))}
      </div>
    </div>
  )
}

function VirtualList({ type, items, searchTerm }: RowsProps) {
  const parentRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 72,
    overscan: 6,
  })

  return (
    <div
      ref={parentRef}
      className={LIST_BOX}
      style={{ contain: 'strict' }}
    >
      <div
        className="divide-y"
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => (
          <div
            key={virtualItem.key}
            data-index={virtualItem.index}
            ref={virtualizer.measureElement}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              transform: `translateY(${virtualItem.start}px)`,
            }}
          >
            <ClassificationRow type={type} item={items[virtualItem.index]!} searchTerm={searchTerm} />
          </div>
        ))}
      </div>
    </div>
  )
}

function ClassificationRow({ type, item, searchTerm }: { readonly type: ClassificationType; readonly item: ClassificationNode; readonly searchTerm: string }) {
  return (
    <Link
      to={`/classifications/${type}/${item.code}` as string}
      search={keepLanguage as never}
      className="group block w-full text-left transition-colors hover:bg-muted bg-transparent"
    >
      <div className="flex items-center gap-4 px-4 py-3">
        <div className="shrink-0">
          <span className="font-mono text-sm font-bold text-muted-foreground">
            <TextHighlight text={item.code} search={searchTerm} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug break-words">
            {item.name ? (
              <TextHighlight text={item.name} search={searchTerm} />
            ) : (
              <span className="italic text-muted-foreground/60"><Trans>Missing title</Trans></span>
            )}
          </p>
        </div>
        <div className="shrink-0">
          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
        </div>
      </div>
    </Link>
  )
}
