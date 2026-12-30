import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Trans } from '@lingui/react/macro'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { MetricId } from '@/features/eurostat/model'
import type { Destination } from '../chart/opening'

// Loaded on the way to the button: most visits never open it.
const loadCatalog = () => import('../search/catalog')
const Catalog = lazy(async () => ({ default: (await loadCatalog()).Catalog }))

type Props = {
  readonly current: MetricId
  readonly destination: Destination
  readonly onSelect: (id: MetricId, year?: number) => void
  /** The dialog has left the page after a choice: the focus belongs to what it opened. */
  readonly onOpened: () => void
}

export function SearchButton({ current, destination, onSelect, onOpened }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const hasPicked = useRef(false)
  // `null` until the first opening, so the dialog's code is not asked for before.
  const [open, setOpen] = useState<boolean | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey)
        return
      const { target } = event
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select'))
      )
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
    hasPicked.current = false
    // The dialog has no trigger of its own to give the focus back to.
    setTimeout(() => button.current?.focus({ preventScroll: true }), 0)
  }
  const select = (id: MetricId, year?: number) => {
    hasPicked.current = true
    onSelect(id, year)
    setOpen(false)
  }
  // By now the page behind is no longer hidden from assistive technology.
  const handleClosed = () => {
    if (!hasPicked.current) return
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
        className="-mr-3 h-11 px-3 @5xl/comparison:h-9"
      >
        <Search className="size-4" aria-hidden="true" />
        <span className="@max-xl/comparison:sr-only">
          <Trans>Caută în datele Eurostat</Trans>
        </span>
        <span className="@xl/comparison:hidden" aria-hidden="true">
          <Trans>Caută</Trans>
        </span>
        <kbd
          className="hidden font-mono text-xs text-muted-foreground @5xl/comparison:inline"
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
            current={current}
            destination={destination}
            onSelect={select}
          />
        </Suspense>
      )}
    </>
  )
}
