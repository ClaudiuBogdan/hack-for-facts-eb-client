import type { ReactNode } from 'react'

/** Text that stays on one line: „UE-27" would otherwise break at its hyphen. */
export function Whole({ children }: { readonly children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>
}
