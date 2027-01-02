import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { usePublication } from '../publication'
import { Trans } from '@lingui/react/macro'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { MetricId } from '@/features/eurostat/model'
import type { Destination } from '../chart/opening'

// Loaded on the way to the button: most visits never open it.
const loadCatalog = () => import('../search/catalog')
const Catalog = lazy(async () => ({ default: (await loadCatalog()).Catalog }))

type Props = {
  /** The comparisons of the release on screen. Without them the search lists datasets only, each a link to its page. */
  readonly charts?: {
    readonly current: MetricId
    readonly destination: Destination
    readonly onSelect: (id: MetricId, year?: number) => void
  }
  /** The dialog has left the page after a choice: the focus belongs to what it opened. */
  readonly onOpened: () => void
}

export function SearchButton({ charts, onOpened }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const hasPicked = useRef(false)
  // `null` until the first opening, so the dialog's code is not asked for before.
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const publication = usePublication()
  const restoring = !!publication && typeof search.q === 'string' && search.q.length > 0
  const [open, setOpen] = useState<boolean | null>(restoring ? true : null)
  const clearQuery = () => {
    if (!restoring) return
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous: Record<string, unknown>) => ({ ...previous, q: undefined }),
      // The way back to the search results stays.
      state: ({ eurostatQuery }) => ({ eurostatQuery }),
    })
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const { target } = event
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select')))
        return
      if (document.querySelector('[role="dialog"][data-state="open"]')) return
      event.preventDefault()
      setOpen(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const change = (next: boolean) => {
    setOpen(next)
    if (next) return
    clearQuery()
    hasPicked.current = false
    // The dialog has no trigger of its own to give the focus back to.
    setTimeout(() => button.current?.focus({ preventScroll: true }), 0)
  }
  /** The choice itself changes the address, so only the dialog is left to close. */
  const closeAfterPick = () => {
    hasPicked.current = true
    setOpen(false)
  }
  // By now the page behind is no longer hidden from assistive technology.
  const handleClosed = () => {
    if (!hasPicked.current) return
    clearQuery()
    hasPicked.current = false
    onOpened()
  }

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        aria-haspopup="dialog"
        aria-keyshortcuts="/"
        onClick={() => setOpen(true)}
        onPointerEnter={() => void loadCatalog()}
        onFocus={() => void loadCatalog()}
        // Square and quietly outlined, as the year and view controls below it; on a wide desktop, as wide as the two.
        className="h-11 shrink-0 justify-start rounded-none border border-foreground/25 bg-background px-3 font-normal text-muted-foreground hover:border-foreground/50 hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background @3xl/comparison:h-10 @5xl/comparison:w-[21.25rem]"
      >
        <Search className="size-4 text-foreground" aria-hidden="true" />
        <span className="@max-xl/comparison:sr-only">
          <Trans>Caută în datele Eurostat</Trans>
        </span>
        <span className="@xl/comparison:hidden" aria-hidden="true">
          <Trans>Caută</Trans>
        </span>
        <kbd
          className="-mr-1 ml-auto hidden size-6 items-center justify-center rounded-sm border border-foreground/25 font-mono text-xs @5xl/comparison:inline-flex"
          aria-hidden="true"
        >
          /
        </kbd>
      </Button>
      {open === null ? null : (
        <Suspense fallback={null}>
          <Catalog
            open={open}
            onOpenChange={change}
            onClosed={handleClosed}
            onLinkOpened={closeAfterPick}
            charts={
              charts && {
                ...charts,
                onSelect: (id, year) => {
                  charts.onSelect(id, year)
                  closeAfterPick()
                },
              }
            }
          />
        </Suspense>
      )}
    </>
  )
}
