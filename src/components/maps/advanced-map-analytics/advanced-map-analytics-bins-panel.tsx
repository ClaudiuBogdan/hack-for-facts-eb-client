import { Plus } from 'lucide-react';
import type { AdvancedMapAnalyticsBinsPreset } from '@/schemas/advanced-map-analytics';
import { IconAction } from '@/features/maps-hub/components/maps-parts';
import { AdvancedMapAnalyticsBinsPresetList } from './advanced-map-analytics-bins-preset-list';
import { EmptyLine, PanelSection } from './panel-section-head';
import { t } from '@lingui/core/macro';

interface AdvancedMapAnalyticsBinsPanelProps {
  collapsed: boolean;
  presets: AdvancedMapAnalyticsBinsPreset[];
  activePresetId?: string;
  readOnly?: boolean;
  onToggleCollapsed: (collapsed: boolean) => void;
  onAddPreset: () => void;
  onSetActivePreset: (presetId: string) => void;
  onEditPreset: (presetId: string) => void;
  onDeletePreset: (presetId: string) => void;
  onReorderPresets: (activePresetId: string, overPresetId: string) => void;
}

/** „Culori”: how the series on the map is coloured, the panel's second section (R13, Task 12). */
export function AdvancedMapAnalyticsBinsPanel({
  collapsed,
  presets,
  activePresetId,
  readOnly = false,
  onToggleCollapsed,
  onAddPreset,
  onSetActivePreset,
  onEditPreset,
  onDeletePreset,
  onReorderPresets,
}: Readonly<AdvancedMapAnalyticsBinsPanelProps>) {
  return (
    <PanelSection
      id="colours"
      title={t`Colours`}
      count={presets.length}
      collapsed={collapsed}
      onToggle={() => onToggleCollapsed(!collapsed)}
      add={
        readOnly ? null : (
          <IconAction label={t`Add a colour scale`} onClick={onAddPreset}>
            <Plus className="size-4" aria-hidden="true" />
          </IconAction>
        )
      }
    >
      {presets.length === 0 ? (
        <EmptyLine action={readOnly ? undefined : t`Choose the colours`} onAction={onAddPreset}>
          {t`The map colours the series in a gradient from yellow to red.`}
        </EmptyLine>
      ) : (
        <AdvancedMapAnalyticsBinsPresetList
          presets={presets}
          activePresetId={activePresetId}
          onSetActive={onSetActivePreset}
          onEdit={onEditPreset}
          onDelete={onDeletePreset}
          onReorder={onReorderPresets}
          readOnly={readOnly}
        />
      )}
    </PanelSection>
  );
}
