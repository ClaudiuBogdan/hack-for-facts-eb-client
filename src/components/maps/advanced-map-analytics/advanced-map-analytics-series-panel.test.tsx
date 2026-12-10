import { fireEvent, render, screen } from '@/test/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { AdvancedMapAnalyticsSeriesPanel } from './advanced-map-analytics-series-panel';
import { createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics';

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

describe('AdvancedMapAnalyticsSeriesPanel', () => {
  function renderPanel(overrides?: Partial<ComponentProps<typeof AdvancedMapAnalyticsSeriesPanel>>) {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const props = {
      series: [series],
      activeSeriesId: undefined,
      selectedSeriesId: undefined,
      collapsed: false,
      onToggleCollapsed: vi.fn(),
      onAddSeries: vi.fn(),
      onSelectSeries: vi.fn(),
      onActivate: vi.fn(),
      onMakeMain: vi.fn(),
      onEdit: vi.fn(),
      onMoveUp: vi.fn(),
      onMoveDown: vi.fn(),
      onDuplicate: vi.fn(),
      onCopy: vi.fn(),
      onDelete: vi.fn(),
      onReorder: vi.fn(),
      ...overrides,
    };

    const renderResult = render(<AdvancedMapAnalyticsSeriesPanel {...props} />);
    return {
      ...renderResult,
      props,
      series,
    };
  }

  it('calls onAddSeries from the head’s „+”', () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Add a series' }));
    expect(props.onAddSeries).toHaveBeenCalledTimes(1);
  });

  it('an empty section is one sentence with a link that adds a series', () => {
    const { props } = renderPanel({ series: [] });

    expect(screen.getByText(/The map shows the values of a series/)).toBeInTheDocument();
    expect(screen.queryByTestId('panel-section-count')).toBeNull();
    const [, link] = screen.getAllByRole('button', { name: 'Add a series' });
    fireEvent.click(link);
    expect(props.onAddSeries).toHaveBeenCalledTimes(1);
  });

  it('heads the section with its count and no „configured” sentence', () => {
    renderPanel();

    expect(screen.getByRole('button', { name: /^Data series/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('panel-section-count')).toHaveTextContent('1');
    expect(screen.queryByText(/configured/)).toBeNull();
  });

  it('read-only: no „+”, no drag handle, no row menu', () => {
    renderPanel({ readOnly: true });

    expect(screen.queryByRole('button', { name: 'Add a series' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reorder series' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open row menu' })).toBeNull();
  });

  it('collapses through its head: today’s persisted flag, and the cards hide', () => {
    const onToggleCollapsed = vi.fn();
    const { rerender, props } = renderPanel({ onToggleCollapsed });

    expect(screen.getByText('Execution analytics', { selector: 'p.font-semibold' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /^Data series/ }));
    expect(onToggleCollapsed).toHaveBeenCalledWith(true);

    rerender(<AdvancedMapAnalyticsSeriesPanel {...props} collapsed={true} />);

    expect(screen.getByRole('button', { name: /^Data series/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Execution analytics', { selector: 'p.font-semibold' })).not.toBeVisible();
  });

  it('gives each card its kind and unit on the second line, never the id', () => {
    const { rerender, props, series } = renderPanel();

    rerender(<AdvancedMapAnalyticsSeriesPanel {...props} unitsBySeriesId={new Map([[series.id, 'RON']])} />);

    expect(screen.getByText('Execution analytics · RON')).toBeInTheDocument();
    expect(screen.queryByText(series.id.slice(0, 6))).toBeNull();
  });
});
