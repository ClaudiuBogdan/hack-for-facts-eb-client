import { memo } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { buildDiscretePaletteFromConfig } from '@/lib/map-bins/bins';
import type { AdvancedMapAnalyticsBinsPreset } from '@/schemas/advanced-map-analytics';
import { plural, t } from '@lingui/core/macro';
import { ChoiceMark, PanelListRow } from './panel-list-row';

interface AdvancedMapAnalyticsBinsPresetListItemProps {
  preset: AdvancedMapAnalyticsBinsPreset;
  isActive: boolean;
  readOnly?: boolean;
  onSetActive: (presetId: string) => void;
  onEdit: (presetId: string) => void;
  onDelete: (presetId: string) => void;
}

/** A colour preset as a light row: the round mark of the one in use, its name, its classes, their colours. */
export const AdvancedMapAnalyticsBinsPresetListItem = memo(function AdvancedMapAnalyticsBinsPresetListItem({
  preset,
  isActive,
  readOnly = false,
  onSetActive,
  onEdit,
  onDelete,
}: Readonly<AdvancedMapAnalyticsBinsPresetListItemProps>) {
  const name = preset.label.trim().length > 0 ? preset.label : t`Bins preset`;
  const { config } = preset;
  const classColors =
    config.intervalMode === 'discrete'
      ? buildDiscretePaletteFromConfig(config)
          .filter((entry) => !entry.isNoData)
          .map((entry) => entry.color)
      : [];
  const classCount = classColors.length;

  return (
    <PanelListRow
      id={preset.id}
      name={name}
      readOnly={readOnly}
      active={isActive}
      leading={
        <ChoiceMark
          active={isActive}
          label={isActive ? t`“${name}” colours the map` : t`Colour the map with “${name}”`}
          onChoose={() => onSetActive(preset.id)}
          disabled={readOnly}
        />
      }
      title={name}
      detail={config.intervalMode === 'discrete' ? plural(classCount, { one: '# class', other: '# classes' }) : t`Gradient`}
      onOpen={() => onEdit(preset.id)}
      trailing={
        <span data-testid="bins-preset-swatches" className="flex h-3 w-20 shrink-0 overflow-hidden rounded-sm ring-1 ring-border" aria-hidden="true">
          {config.intervalMode === 'discrete' ? (
            classColors.map((color, index) => <span key={`${index}-${color}`} className="flex-1" style={{ backgroundColor: color }} />)
          ) : (
            <span className="flex-1" style={{ backgroundImage: `linear-gradient(90deg, ${config.gradient.startColor}, ${config.gradient.endColor})` }} />
          )}
        </span>
      }
      menu={
        <>
          <DropdownMenuItem onSelect={() => onEdit(preset.id)}>
            <Pencil className="size-4" aria-hidden="true" />
            {t`Edit`}
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDelete(preset.id)}>
            <Trash2 className="size-4" aria-hidden="true" />
            {t`Delete`}
          </DropdownMenuItem>
        </>
      }
    />
  );
});
