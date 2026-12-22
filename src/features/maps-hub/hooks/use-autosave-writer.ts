import { useLayoutEffect, useRef } from 'react'

export interface AutosaveWrite {
  readonly timestamp: string
  readonly isCurrent: () => boolean
}

interface Writer {
  dirtyHash?: string
  pendingHash?: string
  lastAutoId?: number
}

/** One writer per mounted editor and resource. Only its own latest automatic version can be updated. */
export function useAutosaveWriter(resourceKey: string, dirtyHash: string | undefined) {
  const writer = useRef<Writer | null>(null)
  useLayoutEffect(() => {
    writer.current = {}
    return () => {
      writer.current = null
    }
  }, [resourceKey])

  useLayoutEffect(() => {
    if (writer.current) writer.current.dirtyHash = dirtyHash
  }, [resourceKey, dirtyHash])

  return writer
}
