import { Trans } from '@lingui/react/macro'

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

/**
 * Include or exclude transfers between budgets, like the budget explorer's
 * treemap toggle. Transfers are included by default (BUD-1WE7, 2 Dec 2026).
 */
export function TransferExclusionToggle({
  excluded,
  onChange,
}: Readonly<{ excluded: boolean; onChange: (excluded: boolean) => void }>) {
  return (
    <div className="space-y-2" data-testid="transfer-exclusion-toggle">
      <p className="text-sm font-medium text-muted-foreground">
        <Trans>Transfers</Trans>
      </p>
      <ToggleGroup
        type="single"
        value={excluded ? 'no-transfers' : 'all'}
        onValueChange={(value) => {
          if (value === 'all') onChange(false)
          else if (value === 'no-transfers') onChange(true)
        }}
        variant="outline"
        size="default"
        className="w-full sm:w-auto justify-start"
      >
        <ToggleGroupItem value="all" className="data-[state=on]:bg-foreground data-[state=on]:text-background">
          <Trans>Include transfers</Trans>
        </ToggleGroupItem>
        <ToggleGroupItem value="no-transfers" className="data-[state=on]:bg-foreground data-[state=on]:text-background">
          <Trans>Exclude transfers</Trans>
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}
