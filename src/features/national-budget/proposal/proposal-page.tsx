import { useEffect, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { findLine } from './api/proposal'
import { ChapterNav } from './header'
import { Flow } from './flow'
import { Stories } from './stories'
import { PublicTotal } from './public-total'
import { Detail } from './detail'
import { Changes } from './changes'
import { LineTable } from './line-table'
import { Sources } from './sources'
import { route, lineLink } from './navigation'

export function ProposalPage() {
  const linie = route.useSearch({select: search => search.linie})
  const line = findLine(linie)
  const navigate = route.useNavigate()
  const start = useRef<HTMLElement>(null)
  const previous = useRef(linie)

  useEffect(() => {
    if (previous.current !== linie) {
      previous.current = linie
      if (!window.location.hash) start.current?.focus({ preventScroll: true })
    }
    if (!linie) return
    const reset = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role=dialog]')) void navigate(lineLink())
    }
    window.addEventListener('keydown', reset)
    return () => window.removeEventListener('keydown', reset)
  }, [linie, navigate])

  return (
    <article data-budget="" ref={start} tabIndex={-1} className="relative w-full bg-background outline-none">
      <Flow line={line} />
      {linie && !line && (
        <p
          className="mx-auto max-w-6xl px-4 pb-4 text-sm"
          role="status"
        >{t`Acest cod nu apare în proiect. Mai jos vezi bugetul de stat în ansamblu.`}</p>
      )}
      <ChapterNav key={line?.id ?? 'home'} detail={!!line} />
      {line ? (
        <Detail line={line} />
      ) : (
        <>
          <Stories />
          <Changes />
          <PublicTotal />
          <LineTable />
        </>
      )}
      <Sources />
    </article>
  )
}
