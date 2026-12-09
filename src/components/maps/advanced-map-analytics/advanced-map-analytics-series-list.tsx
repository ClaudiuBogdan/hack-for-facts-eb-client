import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsSeriesListItem } from './advanced-map-analytics-series-list-item';

interface AdvancedMapAnalyticsSeriesListProps {
  series: MapSupportedSeries[];
  activeSeriesId?: string;
  selectedSeriesId?: string;
  /** Each series' unit, as the map shows it: the cards' second line. */
  unitsBySeriesId?: ReadonlyMap<string, string | undefined>;
  readOnly?: boolean;
  onSelectSeries: (seriesId: string) => void;
  onActivate: (seriesId: string, enabled: boolean) => void;
  onMakeMain: (seriesId: string) => void;
  onEdit: (seriesId: string) => void;
  onMoveUp: (seriesId: string) => void;
  onMoveDown: (seriesId: string) => void;
  onDuplicate: (seriesId: string) => void;
  onCopy: (seriesId: string) => void;
  onDelete: (seriesId: string) => void;
  onReorder: (activeSeriesId: string, overSeriesId: string) => void;
}

export function AdvancedMapAnalyticsSeriesList({
  series,
  activeSeriesId,
  selectedSeriesId,
  unitsBySeriesId,
  readOnly = false,
  onSelectSeries,
  onActivate,
  onMakeMain,
  onEdit,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onCopy,
  onDelete,
  onReorder,
}: Readonly<AdvancedMapAnalyticsSeriesListProps>) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const overId = event.over?.id;
    if (!overId) {
      return;
    }

    const activeId = String(event.active.id);
    const targetId = String(overId);

    if (activeId === targetId) {
      return;
    }

    onReorder(activeId, targetId);
  };

  const renderedItems = (
    <div className="space-y-2.5">
      {series.map((item, index) => (
        <AdvancedMapAnalyticsSeriesListItem
          key={item.id}
          series={item}
          unit={unitsBySeriesId?.get(item.id)}
          isActive={item.id === activeSeriesId}
          isSelected={item.id === selectedSeriesId}
          isMoveUpDisabled={index === 0}
          isMoveDownDisabled={index === series.length - 1}
          readOnly={readOnly}
          onSelectSeries={onSelectSeries}
          onActivate={onActivate}
          onMakeMain={onMakeMain}
          onEdit={onEdit}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
          onDelete={onDelete}
        />
      ))}
    </div>
  );

  if (readOnly) {
    return renderedItems;
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={series.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        {renderedItems}
      </SortableContext>
    </DndContext>
  );
}
