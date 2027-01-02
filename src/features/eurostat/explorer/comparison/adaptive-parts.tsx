import { Suspense, lazy, type ComponentProps } from 'react'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { digitsFor, stateValues } from '../atlas/scale'

// The shapes of the countries are asked for only on the way to the map.
const EuropeMap = lazy(async () => ({ default: (await import('../atlas/map')).EuropeMap }))

/** The map of the comparison, with thresholds as fine as the values need. */
export function AdaptiveMap(props: Omit<ComponentProps<typeof EuropeMap>, 'digits'>) {
  return (
    <Suspense
      fallback={
        <p className="flex h-88 items-center justify-center text-sm text-muted-foreground @3xl/comparison:h-124">
          <Trans>Se încarcă harta…</Trans>
        </p>
      }
    >
      <EuropeMap {...props} digits={digitsFor(stateValues(props.series))} />
    </Suspense>
  )
}

type PeerNoticeProps = {
  /** What the address asks for. */
  readonly asked: string
  readonly shown: string
  readonly onRepair: () => void
}

/** The peer in the address has no series beside the one shown, so the default stands in for it. */
export function PeerNotice({ asked, shown, onRepair }: PeerNoticeProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 border-l-2 border-primary bg-muted/50 px-3 py-1 text-sm">
      <p role="status" className="py-2">
        <Trans>
          Nu există date comparabile pentru {asked}. Comparația este cu {shown}.
        </Trans>
      </p>
      <Button
        type="button"
        variant="link"
        className="h-11 px-0 text-primary underline underline-offset-4 sm:h-9"
        onClick={onRepair}
      >
        <Trans>Actualizează linkul</Trans>
      </Button>
    </div>
  )
}
