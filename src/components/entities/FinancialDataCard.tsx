import React, { useMemo, useState } from 'react';
import { Accordion } from '@/components/ui/accordion';
import GroupedChapterAccordion from "./GroupedChapterAccordion";
import { GroupedChapter, GroupedFunctional, GroupedEconomic } from '@/schemas/financial';
import { formatNormalizedValue, formatNumber } from '@/lib/utils';
import { Trans } from '@lingui/react/macro';
import type { Currency, Normalization } from '@/schemas/charts';
import {
  FN_FIRST_ANALYTICS_PATH_ORDER,
  EC_FIRST_ANALYTICS_PATH_ORDER,
  type GroupedItemAnalyticsRequest,
  type GroupedItemCopyPromptRequest,
} from './grouped-item-analytics';

interface GroupedItemsDisplayProps {
  groups: GroupedChapter[];
  baseTotal: number;
  searchTerm: string;
  showTotalValueHeader?: boolean;
  normalization?: Normalization;
  currency?: Currency;
  /** The amounts are inflation-adjusted (applied); their unit names the API's CPI base year. */
  inflationAdjusted?: boolean;
  realBaseYear?: number | null;
  subchapterCodePrefix?: 'fn' | 'ec';
  onAnalyticsRequest?: (request: GroupedItemAnalyticsRequest) => void;
  onCopyPromptRequest?: (request: GroupedItemCopyPromptRequest) => void;
}

export const GroupedItemsDisplay: React.FC<GroupedItemsDisplayProps> = React.memo(
  ({
    groups,
    baseTotal,
    searchTerm,
    showTotalValueHeader = false,
    normalization,
    currency,
    inflationAdjusted,
    realBaseYear,
    subchapterCodePrefix = 'fn',
    onAnalyticsRequest,
    onCopyPromptRequest,
  }) => {
    // Sort chapters by totalAmount descending
    const sortedGroups = useMemo(
      () => [...groups].sort((a, b) => b.totalAmount - a.totalAmount),
      [groups]
    );

    const { totalValueFiltered, totalPercentageFiltered } = React.useMemo(() => {
      const sumFunctionalList = (funcs: GroupedFunctional[]): number =>
        funcs.reduce((funcSum: number, func: GroupedFunctional) => {
          if (func.economics.length > 0) {
            return funcSum + func.economics.reduce((ecoSum: number, eco: GroupedEconomic) => ecoSum + eco.amount, 0);
          }
          return funcSum + func.totalAmount;
        }, 0);

      const totalValue = groups.reduce((sum, ch) => {
        const fromFunctionals = sumFunctionalList(ch.functionals);
        const fromSubchapters = (ch.subchapters ?? []).reduce(
          (s, sub) => s + sumFunctionalList(sub.functionals),
          0
        );
        return sum + fromFunctionals + fromSubchapters;
      }, 0);

      const percentage = baseTotal > 0 ? (totalValue / baseTotal) * 100 : 0;
      return { totalValueFiltered: totalValue, totalPercentageFiltered: percentage };
    }, [groups, baseTotal]);

    const chapterValues = useMemo(() => sortedGroups.map((ch) => ch.prefix), [sortedGroups]);
    const [manualOpenChapters, setManualOpenChapters] = useState<string[]>([]);
    const resolvedOpenChapters = useMemo(
      () => (searchTerm ? chapterValues : manualOpenChapters.filter((value) => chapterValues.includes(value))),
      [chapterValues, manualOpenChapters, searchTerm]
    );

    const handleAccordionChange = (value: string[]) => {
      if (searchTerm) {
        return;
      }
      setManualOpenChapters(value);
    };

    if (groups.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-4">
          <p className="text-sm text-center text-slate-500 dark:text-slate-400">
            {searchTerm ? <Trans>Niciun rezultat.</Trans> : <Trans>No data available</Trans>}
          </p>
        </div>
      );
    }

	    const normalizationFormatOptions = {
	      normalization: normalization ?? 'total',
	      currency,
	      inflation_adjusted: inflationAdjusted,
	      real_base_year: realBaseYear,
	    } as const

	    const totalSummary = (
	      <div className="flex flex-col">
        <p className='flex justify-end items-center m-4 mb-0 font-semibold'>
          <Trans>Total:</Trans>{" "}
          {formatNormalizedValue(totalValueFiltered, normalizationFormatOptions, "standard")}
          {totalPercentageFiltered > 0 && totalPercentageFiltered <= 99.99 && (
            <span className="pl-2 text-sm text-muted-foreground">
              ({formatNumber(totalPercentageFiltered)}%)
            </span>
          )}
        </p>
        <p className="text-sm text-muted-foreground text-right m-4 mt-0">
          {formatNormalizedValue(totalValueFiltered, normalizationFormatOptions, "compact")}
        </p>
      </div>
    )

    return (
      <Accordion
        type="multiple"
        className="w-full"
        value={resolvedOpenChapters}
        onValueChange={handleAccordionChange}
      >
        {showTotalValueHeader && totalSummary}
        {sortedGroups.map((ch) => (
          <GroupedChapterAccordion
            key={ch.prefix}
            ch={ch}
            baseTotal={baseTotal}
            searchTerm={searchTerm}
            normalization={normalization}
            currency={currency}
            inflationAdjusted={inflationAdjusted}
            realBaseYear={realBaseYear}
            codePrefixForSubchapters={subchapterCodePrefix}
            onAnalyticsRequest={onAnalyticsRequest}
            onCopyPromptRequest={onCopyPromptRequest}
            analyticsSelection={
              subchapterCodePrefix === 'ec'
                ? { economicCode: ch.prefix }
                : { functionalCode: ch.prefix }
            }
            analyticsPathOrder={
              subchapterCodePrefix === 'ec'
                ? EC_FIRST_ANALYTICS_PATH_ORDER
                : FN_FIRST_ANALYTICS_PATH_ORDER
            }
          />
        ))}
        {totalSummary}
      </Accordion>
    );
  }
);

GroupedItemsDisplay.displayName = "GroupedItemsDisplay";
