import { fireEvent, render, screen, within } from '@/test/test-utils';
import { describe, expect, it, vi } from 'vitest';
import {
  createDefaultAdvancedMapAnalyticsSeries,
  createDefaultAdvancedMapAnalyticsStatsValueFilterRule,
  createDefaultAdvancedMapAnalyticsValueFilterRule,
} from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsValueFiltersPanel } from './advanced-map-analytics-value-filters-panel';

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PointerSensor: class PointerSensor {},
  KeyboardSensor: class KeyboardSensor {},
  closestCenter: vi.fn(),
  useSensor: vi.fn(() => ({})),
  useSensors: vi.fn(() => []),
}));

vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  verticalListSortingStrategy: vi.fn(),
  sortableKeyboardCoordinates: vi.fn(),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => undefined,
    transform: null,
    transition: null,
    isDragging: false,
  }),
}));

vi.mock('@dnd-kit/utilities', () => ({
  CSS: {
    Transform: {
      toString: () => '',
    },
  },
}));

describe('AdvancedMapAnalyticsValueFiltersPanel', () => {
  it('calls add callback when add rule button is clicked', () => {
    const onAddRule = vi.fn();

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={onAddRule}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    expect(screen.getByText(/Leave places out by value/)).toBeInTheDocument();
    const [headAdd, emptyLink] = screen.getAllByRole('button', { name: 'Add a filter' });
    fireEvent.click(headAdd);
    expect(onAddRule).toHaveBeenCalledTimes(1);
    fireEvent.click(emptyLink);
    expect(onAddRule).toHaveBeenCalledTimes(2);
  });

  it('opens rule editor from list row', () => {
    const onEditRule = vi.fn();
    const firstRule = createDefaultAdvancedMapAnalyticsValueFilterRule();

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[firstRule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={onEditRule}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /^Filters/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('panel-section-count')).toHaveTextContent('1');
    expect(screen.queryByText(/configured/)).toBeNull();
    fireEvent.click(screen.getByText('active: is defined'));
    expect(onEditRule).toHaveBeenCalledWith(firstRule.id);
  });

  it('renders compact rule summary', () => {
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'lt';
    rule.value = 0;
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    series.label = 'Spending';

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[rule]}
        series={[series]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    expect(screen.getByText('active: < 0')).toBeInTheDocument();
  });

  it('renders custom rule name when provided', () => {
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.name = 'Custom Value Filter';
    rule.operator = 'lt';
    rule.value = 0;

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[rule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    // The rule reads as its sentence; its own name is the detail line.
    expect(screen.getByText('active: < 0')).toBeInTheDocument();
    expect(screen.getByText('Custom Value Filter')).toBeInTheDocument();
  });

  it('calls edit and delete callbacks from row menu', async () => {
    const onEditRule = vi.fn();
    const onDeleteRule = vi.fn();
    const onMoveRule = vi.fn();
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[rule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={onEditRule}
        onDeleteRule={onDeleteRule}
        onMoveRule={onMoveRule}
        onRuleEnabledChange={vi.fn()}
      />
    );

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Actions for “Rule 1”' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Edit', 'Move up', 'Move down', 'Delete']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Edit' }));
    expect(onEditRule).toHaveBeenCalledWith(rule.id);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Actions for “Rule 1”' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(onDeleteRule).toHaveBeenCalledWith(rule.id);
    expect(onMoveRule).not.toHaveBeenCalled();
  });

  it('calls move rule callback from row menu', async () => {
    const onMoveRule = vi.fn();
    const firstRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    const secondRule = createDefaultAdvancedMapAnalyticsValueFilterRule();

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[firstRule, secondRule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={onMoveRule}
        onRuleEnabledChange={vi.fn()}
      />
    );

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Actions for “Rule 2”' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move up' }));

    expect(onMoveRule).toHaveBeenCalledWith(secondRule.id, 'up');
  });

  it('calls enabled toggle callback when switch is changed', () => {
    const onRuleEnabledChange = vi.fn();
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[rule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={onRuleEnabledChange}
      />
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Disable rule 1' }));
    expect(onRuleEnabledChange).toHaveBeenCalledWith(rule.id, false);
  });

  it('strikes through a rule that is off', () => {
    const rule = { ...createDefaultAdvancedMapAnalyticsValueFilterRule(), enabled: false };

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[rule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    expect(screen.getByRole('switch', { name: 'Enable rule 1' })).not.toBeChecked();
    expect(screen.getByText('active: is defined')).toHaveClass('line-through');
  });

  it('collapses through its head: today’s persisted flag', () => {
    const onToggleCollapsed = vi.fn();

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[createDefaultAdvancedMapAnalyticsValueFilterRule()]}
        series={[]}
        onToggleCollapsed={onToggleCollapsed}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    expect(onToggleCollapsed).toHaveBeenCalledWith(true);
  });

  it('read-only: no „+”, no drag handle, no menu; the switch shows, disabled', () => {
    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[createDefaultAdvancedMapAnalyticsValueFilterRule()]}
        series={[]}
        readOnly
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Add a filter' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move “Rule 1”' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Actions for “Rule 1”' })).toBeNull();
    expect(screen.getByRole('switch', { name: 'Disable rule 1' })).toBeDisabled();
  });

  it('renders compact summary for stats rules', () => {
    const statsRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    statsRule.direction = 'top';
    statsRule.count = 5;

    render(
      <AdvancedMapAnalyticsValueFiltersPanel
        collapsed={false}
        rules={[statsRule]}
        series={[]}
        onToggleCollapsed={vi.fn()}
        onAddRule={vi.fn()}
        onReorder={vi.fn()}
        onEditRule={vi.fn()}
        onDeleteRule={vi.fn()}
        onMoveRule={vi.fn()}
        onRuleEnabledChange={vi.fn()}
      />
    );

    expect(screen.getByText('active: top 5')).toBeInTheDocument();
  });
});
