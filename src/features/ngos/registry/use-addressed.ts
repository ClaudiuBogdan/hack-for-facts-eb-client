import { useState } from 'react'

/**
 * One piece of the answer's view: shown at once, written to the address
 * after. The address wins whenever it changes (Back, a link) or the
 * selection does (`scope`) — not by remounting the page on a new address,
 * which would close and reopen the filter sheet, its focus lost.
 */
export function useAddressed<T>(fromAddress: T, scope: string, write: (value: T) => void): readonly [T, (value: T) => void] {
  const [local, setLocal] = useState({ from: fromAddress, scope, value: fromAddress })
  const current = local.from === fromAddress && local.scope === scope
  if (!current) setLocal({ from: fromAddress, scope, value: fromAddress })
  return [
    current ? local.value : fromAddress,
    (value: T) => {
      setLocal({ from: fromAddress, scope, value })
      write(value)
    },
  ] as const
}
