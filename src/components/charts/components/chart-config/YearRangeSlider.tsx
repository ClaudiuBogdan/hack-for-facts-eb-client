import * as React from 'react';
import { Trans } from '@lingui/react/macro';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { useDebouncedCallback } from '@/lib/hooks/useDebouncedCallback';

interface YearRangeSliderProps {
  value: [number, number];
  onChange: (value: [number, number]) => void;
  min: number;
  max: number;
  /** The chart has no range: it shows every year its series hold. */
  allYears?: boolean;
  /** Clears the range, back to every year. */
  onAllYears?: () => void;
}

export const YearRangeSlider = ({ value, onChange, min, max, allYears = false, onAllYears }: YearRangeSliderProps) => {
  const [localValue, setLocalValue] = React.useState(value);

  React.useEffect(() => {
    setLocalValue(value);
  }, [value]);

  const debouncedOnChange = useDebouncedCallback<[[number, number]]>((val) => onChange(val), 500);

  const handleValueChange = (newValue: number[]) => {
    const newRange = newValue as [number, number];
    setLocalValue(newRange);
    debouncedOnChange(newRange);
  };

  // A move still waiting to be saved would put the range back after it is cleared.
  const handleAllYears = () => {
    debouncedOnChange.cancel();
    onAllYears?.();
  };

  const span = localValue[0] === localValue[1] ? `${localValue[0]}` : `${localValue[0]}–${localValue[1]}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label><Trans>Year Range</Trans></Label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">
            {allYears ? <Trans>Toți anii ({span})</Trans> : span}
          </span>
          {onAllYears && !allYears ? (
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={handleAllYears}>
              <Trans>Afișează toți anii</Trans>
            </Button>
          ) : null}
        </div>
      </div>
      {/* One year has nothing to choose between, and a slider with equal ends places its thumbs nowhere. */}
      {min < max ? (
        <Slider
          value={localValue}
          onValueChange={handleValueChange}
          min={min}
          max={max}
          step={1}
        />
      ) : null}
    </div>
  );
};
