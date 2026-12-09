import { memo } from 'react';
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
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { IconAction } from '@/features/maps-hub/components/maps-parts';
import { cn } from '@/lib/utils';
import type { AdvancedMapAnalyticsValueFilterRule, MapSupportedSeries } from '@/schemas/advanced-map-analytics';
import { PanelListRow } from './panel-list-row';
import { EmptyLine, PanelSection } from './panel-section-head';
import { t } from '@lingui/core/macro';

interface AdvancedMapAnalyticsValueFiltersPanelProps {
  collapsed: boolean;
  rules: AdvancedMapAnalyticsValueFilterRule[];
  series: MapSupportedSeries[];
  readOnly?: boolean;
  onToggleCollapsed: (collapsed: boolean) => void;
  onAddRule: () => void;
  onReorder: (activeRuleId: string, overRuleId: string) => void;
  onEditRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (ruleId: string, direction: 'up' | 'down') => void;
  onRuleEnabledChange: (ruleId: string, enabled: boolean) => void;
}

/** „Filtre”: which places are left out, the panel's last section (R13, Task 12). */
export function AdvancedMapAnalyticsValueFiltersPanel({
  collapsed,
  rules,
  series,
  readOnly = false,
  onToggleCollapsed,
  onAddRule,
  onReorder,
  onEditRule,
  onDeleteRule,
  onMoveRule,
  onRuleEnabledChange,
}: Readonly<AdvancedMapAnalyticsValueFiltersPanelProps>) {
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

  const list = (
    <ul className="-mx-2">
      {rules.map((rule, index) => (
        <ValueFilterListItem
          key={rule.id}
          rule={rule}
          index={index}
          totalRules={rules.length}
          series={series}
          readOnly={readOnly}
          onEditRule={onEditRule}
          onDeleteRule={onDeleteRule}
          onMoveRule={onMoveRule}
          onRuleEnabledChange={onRuleEnabledChange}
        />
      ))}
    </ul>
  );

  return (
    <PanelSection
      id="filters"
      title={t`Filters`}
      count={rules.length}
      collapsed={collapsed}
      onToggle={() => onToggleCollapsed(!collapsed)}
      add={
        readOnly ? null : (
          <IconAction label={t`Add a filter`} onClick={onAddRule}>
            <Plus className="size-4" aria-hidden="true" />
          </IconAction>
        )
      }
    >
      {rules.length === 0 ? (
        <EmptyLine action={readOnly ? undefined : t`Add a filter`} onAction={onAddRule}>
          {t`Leave places out by value, for example under 1,000 inhabitants.`}
        </EmptyLine>
      ) : readOnly ? (
        list
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={rules.map((rule) => rule.id)} strategy={verticalListSortingStrategy}>
            {list}
          </SortableContext>
        </DndContext>
      )}
    </PanelSection>
  );
}

interface ValueFilterListItemProps {
  rule: AdvancedMapAnalyticsValueFilterRule;
  index: number;
  totalRules: number;
  series: MapSupportedSeries[];
  readOnly?: boolean;
  onEditRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onMoveRule: (ruleId: string, direction: 'up' | 'down') => void;
  onRuleEnabledChange: (ruleId: string, enabled: boolean) => void;
}

/** A rule as a light row: its switch, then the rule as a sentence (struck through while off) and its own name, if any. */
const ValueFilterListItem = memo(function ValueFilterListItem({
  rule,
  index,
  totalRules,
  series,
  readOnly = false,
  onEditRule,
  onDeleteRule,
  onMoveRule,
  onRuleEnabledChange,
}: Readonly<ValueFilterListItemProps>) {
  const customName = rule.name.trim();

  return (
    <PanelListRow
      id={rule.id}
      name={resolveRuleDisplayName(rule, index)}
      readOnly={readOnly}
      leading={
        <span className="flex size-11 shrink-0 items-center justify-center sm:size-auto">
          <Switch
            checked={rule.enabled}
            onCheckedChange={(checked) => onRuleEnabledChange(rule.id, checked)}
            aria-label={rule.enabled ? t`Disable rule ${index + 1}` : t`Enable rule ${index + 1}`}
            disabled={readOnly}
            className="scale-90"
          />
        </span>
      }
      title={
        <span className={cn(!rule.enabled && 'text-muted-foreground line-through decoration-muted-foreground/50')}>
          {buildRuleSummary(rule, series, index)}
        </span>
      }
      detail={customName.length > 0 ? customName : undefined}
      onOpen={() => onEditRule(rule.id)}
      menu={
        <>
          <DropdownMenuItem onSelect={() => onEditRule(rule.id)}>
            <Pencil className="size-4" aria-hidden="true" />
            {t`Edit`}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === 0} onSelect={() => onMoveRule(rule.id, 'up')}>
            <ArrowUp className="size-4" aria-hidden="true" />
            {t`Move up`}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === totalRules - 1} onSelect={() => onMoveRule(rule.id, 'down')}>
            <ArrowDown className="size-4" aria-hidden="true" />
            {t`Move down`}
          </DropdownMenuItem>
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onDeleteRule(rule.id)}>
            <Trash2 className="size-4" aria-hidden="true" />
            {t`Delete`}
          </DropdownMenuItem>
        </>
      }
    />
  );
});

function buildRuleSummary(
  rule: AdvancedMapAnalyticsValueFilterRule,
  series: MapSupportedSeries[],
  index: number
): string {
  const connectorPrefix = index > 0 ? `${rule.joinWithPrevious} ` : '';
  const sourceLabel = resolveRuleSourceLabel(rule, series);

  if (rule.kind === 'stats') {
    const statsSummary = resolveStatsSummary(rule);
    return `${connectorPrefix}${sourceLabel}: ${statsSummary}`.trim();
  }

  const operatorLabel = resolveOperatorLabel(rule.operator);
  const firstValueText = rule.value != null ? String(rule.value) : '';
  const secondValueText = rule.secondValue != null ? String(rule.secondValue) : '';

  if (rule.operator === 'between' || rule.operator === 'not_between') {
    return `${connectorPrefix}${sourceLabel}: ${operatorLabel} ${firstValueText} ${t`and`} ${secondValueText}`.trim();
  }

  if (rule.operator === 'is_defined' || rule.operator === 'is_undefined') {
    return `${connectorPrefix}${sourceLabel}: ${operatorLabel}`.trim();
  }

  return `${connectorPrefix}${sourceLabel}: ${operatorLabel} ${firstValueText}`.trim();
}

function resolveRuleDisplayName(rule: AdvancedMapAnalyticsValueFilterRule, index: number): string {
  const trimmedName = rule.name.trim();
  if (trimmedName.length > 0) {
    return trimmedName;
  }

  return t`Rule ${index + 1}`;
}

function resolveRuleSourceLabel(rule: AdvancedMapAnalyticsValueFilterRule, series: MapSupportedSeries[]): string {
  const { seriesRef } = rule;
  if (seriesRef.mode !== 'series') {
    return t`active`;
  }

  const sourceSeries = series.find((entry) => entry.id === seriesRef.seriesId);
  if (!sourceSeries) {
    return seriesRef.seriesId;
  }

  const label = sourceSeries.label.trim();
  return label.length > 0 ? label : sourceSeries.id;
}

function resolveOperatorLabel(
  operator: Extract<AdvancedMapAnalyticsValueFilterRule, { kind: 'threshold' }>['operator']
): string {
  const labelsByOperator: Record<
    Extract<AdvancedMapAnalyticsValueFilterRule, { kind: 'threshold' }>['operator'],
    string
  > = {
    gt: '>',
    gte: '>=',
    lt: '<',
    lte: '<=',
    eq: '=',
    neq: '!=',
    between: t`between`,
    not_between: t`not between`,
    is_defined: t`is defined`,
    is_undefined: t`is undefined`,
  };

  return labelsByOperator[operator];
}

function resolveStatsSummary(rule: Extract<AdvancedMapAnalyticsValueFilterRule, { kind: 'stats' }>): string {
  if (rule.statsType === 'percentile_band') {
    return t`percentile ${rule.minPercentile}-${rule.maxPercentile}`;
  }

  if (rule.statsType === 'rank') {
    return `${rule.direction} ${rule.count}`;
  }

  if (rule.statsType === 'median_compare') {
    return `${rule.mode} ${t`median`}`;
  }

  if (rule.statsType === 'zscore') {
    return `${rule.mode} ${t`z`} ${rule.threshold}`;
  }

  if (rule.statsType === 'iqr_outlier') {
    return `${rule.side} ${t`iqr`} x${rule.multiplier}`;
  }

  return t`|rz| >= ${rule.threshold}`;
}
