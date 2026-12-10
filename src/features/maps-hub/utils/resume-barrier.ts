/**
 * The resume barrier of the map editor and of the series page (owner, 10 Dec: "keep them, never reopen"). When the
 * map editor goes back to the saved map (an undo, a restore), or either page is left with „Pleacă fără să salvezi”, the
 * local versions written until then stay in Versiuni, restorable by hand, but a later visit no longer resumes them as
 * unsaved changes: only a version written after the barrier does. Kept in this browser's localStorage under the local
 * versions' own key (account and map, or account and `dataset:<id>`: the two never meet), so a fresh tab sees it too.
 * Reads and writes nothing on the server, nor when storage is unavailable.
 */

const keyOf = (resourceKey: string) => `ama-resume-barrier:${resourceKey}`

/** The barrier's time in ms; NaN when there is none (every automatic version may resume). */
export function getResumeBarrier(resourceKey: string): number {
  if (typeof window === 'undefined') return Number.NaN
  try {
    const value = window.localStorage.getItem(keyOf(resourceKey))
    return value === null ? Number.NaN : new Date(value).getTime()
  } catch {
    return Number.NaN
  }
}

/** Sets the barrier now: the automatic versions written so far are kept but never resumed on their own. */
export function setResumeBarrier(resourceKey: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(keyOf(resourceKey), new Date().toISOString())
  } catch {
    // Storage full or blocked: the versions are only resumable as before.
  }
}

/** An automatic version written at `updatedAt` may resume (it is after the barrier, or there is none). */
export function isAfterResumeBarrier(resourceKey: string, updatedAt: string): boolean {
  const barrier = getResumeBarrier(resourceKey)
  return Number.isNaN(barrier) || new Date(updatedAt).getTime() > barrier
}
