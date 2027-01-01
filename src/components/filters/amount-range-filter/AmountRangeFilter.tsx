import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BaseListFilterProps } from "../base-filter/interfaces";
import { useDebouncedCallback } from "@/lib/hooks/useDebouncedCallback";
import { useEffect, useState } from "react";

export function AmountRangeFilter({
    minValue: initialMinValue,
    maxValue: initialMaxValue,
    maxValueAllowed,
    unit,
    onMinValueChange,
    onMaxValueChange,
    className,
    debounceMs = 1000,
}: BaseListFilterProps) {

    const [localMinValue, setLocalMinValue] = useState<string | undefined>(initialMinValue?.toString());
    const [localMaxValue, setLocalMaxValue] = useState<string | undefined>(initialMaxValue?.toString());

    // Update the local values when the values are removed from the filter: each by itself, or the first
    // bound applied would wipe the second while it is typed.
    useEffect(() => setLocalMinValue(initialMinValue?.toString()), [initialMinValue]);
    useEffect(() => setLocalMaxValue(initialMaxValue?.toString()), [initialMaxValue]);

    const debouncedMinValueChange = useDebouncedCallback<[string]>(onMinValueChange, debounceMs);
    const debouncedMaxValueChange = useDebouncedCallback<[string]>(onMaxValueChange, debounceMs);

    const parseValue = (value: string) => {
        let parsedValue = Number(value);
        if (maxValueAllowed !== undefined && parsedValue > maxValueAllowed) {
            parsedValue = maxValueAllowed;
        }
        if (parsedValue < 0) {
            parsedValue = 0;
        }
        return parsedValue.toString();
    }

    // An emptied field is no limit (`Number('')` is 0, and a maximum of 0 hides every row), and is said at once: the
    // panel may close before the wait for more digits is over.
    const handleMinValueChange = (value: string) => {
        const parsedValue = value === "" ? undefined : parseValue(value);
        setLocalMinValue(parsedValue);
        debouncedMinValueChange.cancel();
        if (parsedValue === undefined) onMinValueChange(undefined);
        else debouncedMinValueChange(parsedValue);
    }

    const handleMaxValueChange = (value: string) => {
        const parsedValue = value === "" ? undefined : parseValue(value);
        setLocalMaxValue(parsedValue);
        debouncedMaxValueChange.cancel();
        if (parsedValue === undefined) onMaxValueChange(undefined);
        else debouncedMaxValueChange(parsedValue);
    }
    return (
        <div className={cn("w-full flex flex-col space-y-3 py-4", className)}>
            <div className="flex flex-col space-y-1.5">
                <Label htmlFor="minAmount">Valoare Minima</Label>
                <div className="relative flex items-center px-[1px]">
                    <Input
                        type="number"
                        id="minAmount"
                        min={0}
                        step={1000}
                        placeholder="Ex: 2000"
                        value={localMinValue || ""}
                        max={maxValueAllowed}
                        onChange={(e) => handleMinValueChange(e.target.value)}
                        // Left for the button that closes the panel: what was typed is applied, not lost.
                        onBlur={debouncedMinValueChange.flush}
                        className="w-full pr-16"
                    />
                    {unit && <span className="absolute right-3 text-gray-500">{unit}</span>}
                </div>
            </div>
            <div className="flex flex-col space-y-1.5">
                <Label htmlFor="maxAmount">Valoare Maxima</Label>
                <div className="relative flex items-center px-[1px]">
                    <Input
                        type="number"
                        min={0}
                        step={1000}
                        id="maxAmount"
                        placeholder="Ex: 4000"
                        value={localMaxValue || ""}
                        max={maxValueAllowed}
                        onChange={(e) => handleMaxValueChange(e.target.value)}
                        onBlur={debouncedMaxValueChange.flush}
                        className="w-full pr-16"
                    />
                    {unit && <span className="absolute right-3 text-gray-500">{unit}</span>}
                </div>
            </div>
        </div>
    );
} 