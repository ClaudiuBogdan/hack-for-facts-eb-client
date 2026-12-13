import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { hasPowerBreakdown } from '../lib/map-ballots'
import { MAP_KINDS, ballotsOfKind, mapBallotChip, mapKindLabel, mapKindOf, type MapBallot, type MapKind } from '../lib/party-map'

const CHIP = 'h-11 px-3 text-sm data-[state=on]:bg-foreground data-[state=on]:text-background sm:h-8'

/**
 * The Putere map's election (owner, 30 November 2026: kind, then year): a row of kinds, then the chosen kind's
 * elections as chips, newest first. A kind opens its newest election; a chip already chosen stays chosen.
 */
export function HartaBallotPicker({ ballot, onBallot }: { readonly ballot: MapBallot; readonly onBallot: (ballot: MapBallot) => void }) {
  const kindId = useId()
  const yearId = useId()
  const kind = mapKindOf(ballot)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span id={kindId} className="text-xs font-medium text-muted-foreground">
          {t`Alegerea`}
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-labelledby={kindId}
          className="flex-wrap justify-start"
          value={kind}
          onValueChange={(value) => {
            // Radix lets a chosen chip be unchosen: the empty value is no choice, and a kind already open stays put.
            if (value && value !== kind) onBallot(ballotsOfKind(value as MapKind)[0] ?? ballot)
          }}
        >
          {MAP_KINDS.map((key) => (
            <ToggleGroupItem key={key} value={key} className={CHIP}>
              {mapKindLabel(key)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex flex-col gap-1">
        <span id={yearId} className="text-xs font-medium text-muted-foreground">
          {t`Anul`}
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          aria-labelledby={yearId}
          className="flex-wrap justify-start"
          value={ballot}
          onValueChange={(value) => {
            if (value && value !== ballot) onBallot(value as MapBallot)
          }}
        >
          {ballotsOfKind(kind).filter(hasPowerBreakdown).map((key) => (
            <ToggleGroupItem key={key} value={key} className={CHIP}>
              {mapBallotChip(key)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  )
}
