import { AlertTriangle, Pencil, Settings2 } from 'lucide-react';
import { t } from '@lingui/core/macro';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { MapViewType } from '@/hooks/useGeoJson';
import { cn } from '@/lib/utils';
import { MapAnalyticsDescriptionInline } from './map-analytics-description-inline';

interface MapAnalyticsEditorHeaderProps {
  readonly title: string;
  readonly description: string;
  readonly readOnly: boolean;
  readonly warningCount: number;
  readonly mapViewType: MapViewType;
  readonly onOpenWarnings: () => void;
  /** Opens "About this map": the pencil and "Add description". */
  readonly onEditAbout?: () => void;
  /** Opens the Map settings dialog: the gear. */
  readonly onOpenSettings?: () => void;
  /** The workspace decides whether the map may switch (its guard); without it there is no select. */
  readonly onMapViewTypeChange?: (value: MapViewType) => void;
  /** The surface under the description, for its fade. */
  readonly fadeFromClassName?: string;
  readonly className?: string;
}

export function MapAnalyticsEditorHeader({
  title,
  description,
  readOnly,
  warningCount,
  mapViewType,
  onOpenWarnings,
  onEditAbout,
  onOpenSettings,
  onMapViewTypeChange,
  fadeFromClassName = 'from-background',
  className,
}: MapAnalyticsEditorHeaderProps) {
  const canEditAbout = !readOnly && onEditAbout !== undefined;
  const canOpenSettings = !readOnly && onOpenSettings !== undefined;
  const canChangeMapViewType = !readOnly && onMapViewTypeChange !== undefined;
  const hasDescription = description.trim().length > 0;
  const hasWarnings = warningCount > 0;
  const hasMetaRow = canChangeMapViewType || hasWarnings || canOpenSettings;

  return (
    <section className={cn('space-y-2 border-b border-border/40 pb-4', className)}>
      <div className="flex items-start gap-2">
        <h1 className="min-w-0 flex-1 break-words text-xl font-bold tracking-tight text-foreground">{title}</h1>
        {canEditAbout ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mr-2 -mt-0.5 size-8 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onEditAbout}
            aria-label={t`Edit title and description`}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {hasDescription ? (
        <MapAnalyticsDescriptionInline
          description={description}
          collapsedMaxHeightClassName="max-h-24"
          fadeFromClassName={fadeFromClassName}
        />
      ) : canEditAbout ? (
        <button
          type="button"
          onClick={onEditAbout}
          className="w-fit rounded text-xs font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {t`Add description`}
        </button>
      ) : null}

      {hasMetaRow ? (
        <div data-testid="map-analytics-editor-meta-row" className="flex items-center gap-3 pt-1">
          {canChangeMapViewType ? (
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-xs text-muted-foreground" aria-hidden="true">{t`Map boundaries`}</span>
              <Select
                value={mapViewType}
                onValueChange={(next) => onMapViewTypeChange?.(next === 'County' ? 'County' : 'UAT')}
              >
                <SelectTrigger aria-label={t`Map boundaries`} className="h-8 w-auto gap-1.5 px-2.5 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="UAT">{t`UAT`}</SelectItem>
                  <SelectItem value="County">{t`County`}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="ml-auto flex items-center gap-1">
            {hasWarnings ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="relative size-8 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:text-amber-500 dark:hover:bg-amber-950/50"
                onClick={onOpenWarnings}
                aria-label={warningCount === 1 ? t`${warningCount} warning` : t`${warningCount} warnings`}
              >
                <AlertTriangle className="size-4" aria-hidden="true" />
                <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-amber-500 text-[9px] font-bold text-white">
                  {warningCount}
                </span>
              </Button>
            ) : null}
            {canOpenSettings ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2 size-8 text-muted-foreground hover:text-foreground"
                onClick={onOpenSettings}
                aria-label={t`Map settings`}
              >
                <Settings2 className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
