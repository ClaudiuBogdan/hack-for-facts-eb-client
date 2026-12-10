import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { cn } from '@/lib/utils'

export type ChamberMarkChamber = 'camera' | 'senat' | 'comun'

/**
 * Green and red mean how a vote went, never a chamber (owner, 9 Dec 2026): a chamber is a neutral shape and its name.
 * A filled square for the Chamber of Deputies, a filled disc for the Senate, a hollow square for a joint sitting, so
 * the shape tells them apart where colour cannot.
 */
const SHAPE: Readonly<Record<ChamberMarkChamber, string>> = {
  camera: 'rounded-[2px] bg-foreground/70',
  senat: 'rounded-full bg-foreground/70',
  comun: 'rounded-[2px] border-2 border-foreground/70',
}

const NAME: Readonly<Record<ChamberMarkChamber, MessageDescriptor>> = {
  camera: msg`Camera Deputaților`,
  senat: msg`Senat`,
  comun: msg`Camerele reunite`,
}

/** The chamber's shape and name. `hideName` keeps the name for screen readers only (a column already titled). */
export function ChamberMark({
  chamber,
  hideName = false,
  className,
}: {
  readonly chamber: ChamberMarkChamber
  readonly hideName?: boolean
  readonly className?: string
}) {
  const { i18n } = useLingui()
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2 text-sm text-foreground/80', className)} data-chamber={chamber}>
      <span aria-hidden="true" className={cn('size-2.5 shrink-0', SHAPE[chamber])} />
      <span className={hideName ? 'sr-only' : 'truncate'}>{i18n._(NAME[chamber])}</span>
    </span>
  )
}
