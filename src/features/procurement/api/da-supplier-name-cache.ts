/**
 * The direct-purchase supplier names `readNames` gives a server render, kept five minutes (owner, 5 December 2026:
 * "cache within 5min"). An analytics view with `furnizor=` named its suppliers by reading each one's latest record on
 * every render, which was about 40% of the production database's disk reads.
 *
 * - An entry is keyed by the disclosure publication the render planned under and the code as the address gives it.
 *   A publish moves the key, so no entry answers under another publication, and the caller's fresh check after the
 *   read still drops every name when the publication moved meanwhile.
 * - The accepted window (design §24.5a): no key covers a supplier's name (API 22a47bb2), so a name or privacy change
 *   in the registry that moves no key can still show for up to five minutes per pod. A render is given a kept name
 *   only while `DA_SUPPLIER_NAME_RENDER_MARGIN_MS` of its window is left, so that render finishes inside it too.
 * - It holds only what `readNames` returned: an answer served under the plan and still current after the fresh check,
 *   or `null` where that answer shows no name. Masked and code-only values are kept as served.
 * - Past its window an entry is gone, never served stale while it is read again (unlike `createServerMemo`). The
 *   window runs on a monotonic clock (`performance.now()`), so a step of the system clock cannot stretch it.
 * - A render that names a supplier from memory is marked as one that read it is, so no cache keeps it (`readNames`).
 * - Server only: in the browser a supplier's name is kept no longer than the page showing it (`DA_QUERY_CACHE`).
 */
export const DA_SUPPLIER_NAME_TTL_MS = 5 * 60 * 1000
/**
 * How much of its window a kept name must still have to be given to a render (root, 5 December 2026): the analytics
 * render's reads are held to a 3.5 s budget (`SSR_BUDGET_MS`), and its HTML follows. With this left, a document that
 * names a supplier from memory is finished inside the five minutes, end to end.
 */
export const DA_SUPPLIER_NAME_RENDER_MARGIN_MS = 10 * 1000
/** Codes are an open set: past this many entries, the oldest go. */
const DA_SUPPLIER_NAME_MAX_ENTRIES = 2_000

export interface DaSupplierNameCache {
  /** The kept outcome for a code under a publication, inside its window: a name, '' (shown by its code alone), or null (no name), and when it ends. */
  readonly get: (disclosure: string, code: string, now: number) => { readonly name: string | null; readonly expires: number } | undefined
  readonly set: (disclosure: string, code: string, name: string | null, now: number) => void
  readonly clear: () => void
}

export function createDaSupplierNameCache({ ttlMs = DA_SUPPLIER_NAME_TTL_MS, maxEntries = DA_SUPPLIER_NAME_MAX_ENTRIES } = {}): DaSupplierNameCache {
  const entries = new Map<string, { readonly name: string | null; readonly expires: number }>()
  // A structured key: no code can be read as another publication's.
  const keyOf = (disclosure: string, code: string) => JSON.stringify([disclosure, code])
  return {
    get(disclosure, code, now) {
      const key = keyOf(disclosure, code)
      const kept = entries.get(key)
      if (kept === undefined) return undefined
      if (kept.expires > now) return kept
      entries.delete(key)
      return undefined
    },
    set(disclosure, code, name, now) {
      const key = keyOf(disclosure, code)
      // Re-inserted, so a name read again counts as the newest.
      entries.delete(key)
      entries.set(key, { name, expires: now + ttlMs })
      // A Map iterates in insertion order: the first key is the oldest entry.
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next()
        if (oldest.done) break
        entries.delete(oldest.value)
      }
    },
    clear() {
      entries.clear()
    },
  }
}

const serverNames = createDaSupplierNameCache()

/** The server process's names; null in the browser, which keeps none. */
export function daSupplierNameCache(): DaSupplierNameCache | null {
  return typeof window === 'undefined' ? serverNames : null
}

/** Tests only: forget every kept name. */
export function resetDaSupplierNamesForTests(): void {
  serverNames.clear()
}
