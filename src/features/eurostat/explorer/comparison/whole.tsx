import type { ReactNode } from 'react'

/** Text that stays on one line: „UE-27" would otherwise break at its hyphen. */
export function Whole({ children }: { readonly children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>
}

/** A unit longer than this would not fit on a phone's line. */
const LONGEST_WHOLE_UNIT = 32

/** „ · % din PIB", after what it qualifies. Nothing where the source names no unit. */
export function UnitSuffix({ unit }: { readonly unit: string }) {
  if (!unit) return null
  return <> · {unit.length > LONGEST_WHOLE_UNIT ? unit : <Whole>{unit}</Whole>}</>
}
