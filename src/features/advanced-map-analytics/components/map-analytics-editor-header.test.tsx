import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MapAnalyticsEditorHeader } from './map-analytics-editor-header';

type HeaderProps = Parameters<typeof MapAnalyticsEditorHeader>[0];

function renderHeader(overrides: Partial<HeaderProps> = {}) {
  const props: HeaderProps = {
    title: 'Budget map',
    description: 'What this map shows.',
    readOnly: false,
    warningCount: 0,
    mapViewType: 'UAT',
    onEditAbout: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenWarnings: vi.fn(),
    onMapViewTypeChange: vi.fn(),
    ...overrides,
  };
  render(<MapAnalyticsEditorHeader {...props} />);
  return props;
}

describe('MapAnalyticsEditorHeader', () => {
  it('gives the owner the pencil, the boundaries select and the gear', async () => {
    const props = renderHeader();

    expect(screen.getByRole('heading', { level: 1, name: 'Budget map' })).toBeInTheDocument();
    expect(await screen.findByText('What this map shows.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit title and description' }));
    expect(props.onEditAbout).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }));
    expect(props.onOpenSettings).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('combobox', { name: 'Map boundaries' })).toHaveTextContent('UAT');
    expect(screen.queryByRole('button', { name: 'Add description' })).not.toBeInTheDocument();
  });

  it('shows only the title, the description and the warnings when read-only', () => {
    const props = renderHeader({
      readOnly: true,
      warningCount: 2,
      description: '',
      onMapViewTypeChange: undefined,
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Budget map' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit title and description' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Map settings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add description' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Map boundaries' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '2 warnings' }));
    expect(props.onOpenWarnings).toHaveBeenCalledTimes(1);
  });

  it('shows the warnings button with its count', () => {
    renderHeader({ warningCount: 1 });

    const warnings = screen.getByRole('button', { name: '1 warning' });
    expect(within(warnings).getByText('1')).toBeInTheDocument();
  });

  it('leaves out the warnings button and the empty meta row', () => {
    const { container } = render(
      <MapAnalyticsEditorHeader
        title="Budget map"
        description=""
        readOnly={true}
        warningCount={0}
        mapViewType="UAT"
        onOpenWarnings={vi.fn()}
      />
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelector('[data-testid="map-analytics-editor-meta-row"]')).toBeNull();
  });

  it('offers "Add description" when the description is empty', () => {
    const props = renderHeader({ description: '   ' });

    fireEvent.click(screen.getByRole('button', { name: 'Add description' }));
    expect(props.onEditAbout).toHaveBeenCalledTimes(1);
  });

  it('hands the chosen boundaries to the workspace and keeps showing the map value', async () => {
    const props = renderHeader();

    const select = screen.getByRole('combobox', { name: 'Map boundaries' });
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: 'County' }));

    expect(props.onMapViewTypeChange).toHaveBeenCalledWith('County');
    // The workspace refused (the guard): the value shown is still the map's.
    expect(screen.getByRole('combobox', { name: 'Map boundaries' })).toHaveTextContent('UAT');
  });
});
