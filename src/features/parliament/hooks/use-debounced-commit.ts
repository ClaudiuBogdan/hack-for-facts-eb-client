import { useEffect, useRef, useState } from 'react'

/** Debounce before a keystroke reaches the URL/query (PNRR convention). */
const COMMIT_DEBOUNCE_MS = 300

/**
 * A text field whose committed value lives in the address. The field shows the DRAFT, exactly as typed: the address
 * holds the trimmed text, and a field that showed the address would drop each space as it is typed. The draft commits
 * after 300 ms; a change from outside (a chip removed, „clear all", a deep link) comes back into the field without
 * clobbering an edit in progress.
 */
export function useDebouncedCommit(value: string | undefined, onCommit: (value: string | undefined) => void) {
  const committed = value ?? ''
  const [draft, setDraft] = useState(committed)
  const lastCommitted = useRef(committed)

  useEffect(() => {
    if (committed !== lastCommitted.current) {
      lastCommitted.current = committed
      setDraft(committed)
    }
  }, [committed])

  useEffect(() => {
    const next = draft.trim()
    if (next === committed) return
    const handle = window.setTimeout(() => {
      lastCommitted.current = next
      onCommit(next.length > 0 ? next : undefined)
    }, COMMIT_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [draft, committed, onCommit])

  const clear = () => {
    lastCommitted.current = ''
    setDraft('')
    onCommit(undefined)
  }

  return { draft, setDraft, clear }
}
