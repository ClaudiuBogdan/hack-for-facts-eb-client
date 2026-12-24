import { useEffect, useRef } from 'react'
import { useRouter } from '@tanstack/react-router'
import type { RecordUnread } from './page-response'

/**
 * Reads the record of a server render that could not wait for it (`markRecordUnread`): the page's loader runs again in
 * the browser, where it has no deadline, and gives the page its record and the tab its title.
 *
 * For a page whose loader hands it the record. One that reads its own through a query fills in by itself. Once for each
 * marked result: StrictMode's effect replay sees the same object. `sync`: a background reload would run `head` again
 * with the marked data before the loader finishes.
 */
export function useReadUnreadRecord(loaderData: RecordUnread | undefined): void {
  const router = useRouter()
  const startedFor = useRef<RecordUnread | null>(null)
  useEffect(() => {
    if (!loaderData?.recordUnread || startedFor.current === loaderData) return
    startedFor.current = loaderData
    void router.invalidate({ sync: true })
  }, [loaderData, router])
}
