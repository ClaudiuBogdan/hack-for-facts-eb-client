import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@/test/test-utils';
import { createDefaultAdvancedMapAnalyticsBinsPreset, type AdvancedMapAnalyticsBinsPreset } from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsBinsPanel } from './advanced-map-analytics-bins-panel';

function presetWithClasses(label: string, colors: readonly string[]): AdvancedMapAnalyticsBinsPreset {
  const preset = createDefaultAdvancedMapAnalyticsBinsPreset(label);
  return {
    ...preset,
    config: {
      ...preset.config,
      intervalMode: 'discrete',
      bins: colors.map((color, index) => ({ id: `bin-${index}`, min: index * 10, max: index * 10 + 10, label: '', color })),
    },
  };
}

function renderPanel(overrides: Partial<ComponentProps<typeof AdvancedMapAnalyticsBinsPanel>> = {}) {
  const props = {
    collapsed: false,
    presets: [presetWithClasses('Quartiles', ['#fef3c7', '#fdba74', '#dc2626'])],
    onToggleCollapsed: vi.fn(),
    onAddPreset: vi.fn(),
    onSetActivePreset: vi.fn(),
    onEditPreset: vi.fn(),
    onDeletePreset: vi.fn(),
    onReorderPresets: vi.fn(),
    ...overrides,
  };
  render(<AdvancedMapAnalyticsBinsPanel {...props} />);
  return props;
}

describe('AdvancedMapAnalyticsBinsPanel', () => {
  it('adds a colour scale from the head’s „+” and from the empty section’s link', () => {
    const props = renderPanel({ presets: [] });

    expect(screen.getByText(/The map colours the series in a gradient from yellow to red/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add a colour scale' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose the colours' }));
    expect(props.onAddPreset).toHaveBeenCalledTimes(2);
  });

  it('heads the section with its count and no „configured” sentence', () => {
    renderPanel();

    expect(screen.getByRole('button', { name: /^Colours/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('panel-section-count')).toHaveTextContent('1');
    expect(screen.queryByText(/configured/)).toBeNull();
  });

  it('collapses through its head: today’s persisted flag', () => {
    const props = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: /^Colours/ }));
    expect(props.onToggleCollapsed).toHaveBeenCalledWith(true);
  });

  it('chooses a preset with its round mark: onSetActivePreset', () => {
    const props = renderPanel();

    const mark = screen.getByRole('button', { name: 'Colour the map with “Quartiles”' });
    expect(mark).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(mark);
    expect(props.onSetActivePreset).toHaveBeenCalledWith(props.presets[0].id);
  });

  it('shows the preset in use pressed, with its classes and their colours', () => {
    const preset = presetWithClasses('Quartiles', ['#fef3c7', '#fdba74', '#dc2626']);
    renderPanel({ presets: [preset], activePresetId: preset.id });

    expect(screen.getByRole('button', { name: '“Quartiles” colours the map' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('3 classes')).toBeInTheDocument();
    const swatches = screen.getByTestId('bins-preset-swatches');
    expect(swatches.children).toHaveLength(3);
    expect((swatches.children[2] as HTMLElement).style.backgroundColor).toBe('rgb(220, 38, 38)');
  });

  it('opens the editor from the name, and keeps today’s menu items', async () => {
    const props = renderPanel();
    const id = props.presets[0].id;

    fireEvent.click(screen.getByText('Quartiles'));
    expect(props.onEditPreset).toHaveBeenCalledWith(id);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Actions for “Quartiles”' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Edit', 'Delete']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    expect(props.onDeletePreset).toHaveBeenCalledWith(id);
  });

  it('read-only: no „+”, no drag handle, no menu', () => {
    renderPanel({ readOnly: true });

    expect(screen.queryByRole('button', { name: 'Add a colour scale' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move “Quartiles”' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Actions for “Quartiles”' })).toBeNull();
  });
});
