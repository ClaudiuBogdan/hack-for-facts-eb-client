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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label><Trans>Year Range</Trans></Label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">
            {allYears ? <Trans>Toți anii ({localValue[0]}–{localValue[1]})</Trans> : `${localValue[0]}–${localValue[1]}`}
          </span>
          {onAllYears && !allYears ? (
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={onAllYears}>
              <Trans>Toți anii</Trans>
            </Button>
          ) : null}
        </div>
      </div>
      <Slider
        value={localValue}
        onValueChange={handleValueChange}
        min={min}
        max={max}
        step={1}
      />
    </div>
  );
};
