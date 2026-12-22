import { AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { mediumLargeModalClassName, modalHeaderClassName } from '@/components/ui/modal-sizes';
import { ModalSection } from '@/components/ui/modal-section';
import type { MapSeriesWarning } from '@/lib/map-series/interfaces';
import { t } from '@lingui/core/macro';

interface AdvancedMapAnalyticsWarningsModalProps {
  open: boolean;
  warnings: MapSeriesWarning[];
  onOpenChange: (open: boolean) => void;
}

export function AdvancedMapAnalyticsWarningsModal({
  open,
  warnings,
  onOpenChange,
}: Readonly<AdvancedMapAnalyticsWarningsModalProps>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${mediumLargeModalClassName} max-w-4xl`}>
        <DialogHeader className={modalHeaderClassName}>
          <DialogTitle>{t`Warnings`}</DialogTitle>
          <DialogDescription>
            {t`Detailed warnings generated for map-series fetch and calculations.`}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-4">
          {warnings.length === 0 ? (
            <EmptyState title={t`No warnings.`} icon={<AlertTriangle className="h-8 w-8" />} />
          ) : (
            <div className="space-y-3">
              {warnings.map((warning, index) => (
                <ModalSection key={buildWarningKey(warning, index)} className="p-3">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{formatWarningType(warning.type)}</p>
                      <p className="text-sm text-muted-foreground break-words">{warning.message}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1 text-xs text-muted-foreground md:grid-cols-2">
                    <span>{t`Series`}: {warning.seriesId || t`N/A`}</span>
                    <span>{t`Dependency`}: {warning.dependencySeriesId || t`N/A`}</span>
                    <span>{t`SIRUTA`}: {warning.sirutaCode || t`N/A`}</span>
                  </div>

                  {warning.details ? (
                    <div className="rounded-md bg-muted/40 p-2">
                      <pre className="text-xs whitespace-pre-wrap break-words">
                        {JSON.stringify(displayWarningDetails(warning), null, 2)}
                      </pre>
                    </div>
                  ) : null}
                </ModalSection>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function formatWarningType(type: MapSeriesWarning['type']): string {
  switch (type) {
    case 'missing_dependency': return t`Missing dependency`;
    case 'undefined_merge_result': return t`Undefined result`;
    case 'divide_by_zero': return t`Division by zero`;
    case 'mixed_unit': return t`Mixed units`;
    case 'sparse_coverage': return t`Low coverage`;
    case 'show_period_growth_ignored': return t`Period growth ignored`;
    case 'population_provenance': return t`Annual INS population`;
    case 'missing_population': return t`Missing population data`;
    case 'missing_dataset_code': return t`Missing dataset code`;
    case 'ins_dataset_missing': return t`Missing INS dataset`;
    case 'ins_no_observations': return t`No INS observations`;
    case 'ins_no_siruta_values': return t`No INS values by SIRUTA code`;
    case 'ins_mixed_units': return t`Mixed INS units`;
    case 'ins_partial_mock_coverage': return t`Partial coverage with sample INS data`;
    case 'invalid_row': return t`Invalid row`;
    case 'duplicate_row': return t`Duplicate row`;
    case 'value_filter_invalid_rule': return t`Invalid filter rule`;
    case 'value_filter_missing_series': return t`Missing filter source series`;
    case 'value_filter_missing_active_series': return t`Missing active series`;
    case 'value_filter_no_matches': return t`No filter matches`;
    case 'value_filter_stats_invalid_parameters': return t`Invalid filter parameters`;
    case 'value_filter_stats_insufficient_sample': return t`Too few values`;
    case 'value_filter_stats_zero_variance': return t`Zero variance`;
    case 'value_filter_stats_no_defined_values': return t`No defined values`;
    case 'domain_mismatch': return t`Incompatible series domains`;
    case 'missing_grouping': return t`Missing grouping`;
    case 'invalid_grouped_series': return t`Invalid grouped series`;
    case 'url_budget': return t`Link length limit`;
    case 'bins_invalid_config': return t`Invalid bins configuration`;
    case 'bins_auto_regenerated': return t`Bins regenerated automatically`;
    case 'bins_no_active_series': return t`No active series`;
    case 'bins_active_preset_missing': return t`Missing active bins preset`;
    case 'bins_large_count': return t`Too many bins`;
    case 'bins_empty_defined_values': return t`No values to classify`;
    default: return t`Warning`;
  }
}

function displayWarningDetails({ type, details }: MapSeriesWarning) {
  if (type === 'value_filter_invalid_rule' && typeof details?.reason === 'string') {
    return { ...details, reason: formatWarningType(details.reason) };
  }
  return details;
}

function buildWarningKey(warning: MapSeriesWarning, index: number): string {
  return `${warning.type}-${warning.seriesId ?? 'global'}-${warning.dependencySeriesId ?? 'none'}-${
    warning.sirutaCode ?? 'none'
  }-${index}`;
}
