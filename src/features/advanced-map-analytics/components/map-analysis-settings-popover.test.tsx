import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReportSeries } from '@/features/map-analysis/model/input';
import { createDefaultAnalysisReportSettings, type AnalysisReportSettings, type MapSupportedSeries } from '@/schemas/advanced-map-analytics';
import { MapAnalysisSettingsPopover } from './map-analysis-settings-popover';

const definition = { type: 'line-items-aggregated-yearly' } as unknown as MapSupportedSeries;
const SERIES: ReportSeries[] = [
  { id: 'expenses', label: 'Cheltuieli', unit: 'RON', domain: 'uat', definition },
  { id: 'population', label: 'Populație', unit: 'loc.', domain: 'uat', definition },
];

/** A touch screen: the selects are the phone's own, which a test can change. */
let restoreMatchMedia: () => void = () => {};
beforeEach(() => {
  const spy = vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query === '(pointer: coarse)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList
  );
  restoreMatchMedia = () => spy.mockRestore();
});
afterEach(() => restoreMatchMedia());

async function open(settings: AnalysisReportSettings = createDefaultAnalysisReportSettings(), hasGroups = true, countyMap = false) {
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<MapAnalysisSettingsPopover settings={settings} series={SERIES} hasGroups={hasGroups} countyMap={countyMap} onChange={onChange} />);
  await user.click(screen.getByRole('button', { name: 'Analysis settings' }));
  return { user, onChange, dialog: await screen.findByRole('dialog') };
}

describe('MapAnalysisSettingsPopover', () => {
  it('sets the series the analysis opens on, and back to the map’s', async () => {
    const { onChange, dialog } = await open();
    const select = within(dialog).getByRole('combobox', { name: 'The series the analysis opens on' });
    expect(select).toHaveValue('__automatic__');
    fireEvent.change(select, { target: { value: 'population' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ defaultSeriesId: 'population' }));
    fireEvent.change(select, { target: { value: '__automatic__' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ defaultSeriesId: undefined }));
  });

  it('shows a default the map no longer offers as the automatic choice', async () => {
    const { dialog } = await open({ ...createDefaultAnalysisReportSettings(), defaultSeriesId: 'gone', defaultVersusId: 'population' });
    expect(within(dialog).getByRole('combobox', { name: 'The series the analysis opens on' })).toHaveValue('__automatic__');
    expect(within(dialog).getByRole('combobox', { name: 'The series Relations compares with' })).toHaveValue('population');
  });

  it('sets the „față de” series', async () => {
    const { onChange, dialog } = await open();
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'The series Relations compares with' }), { target: { value: 'expenses' } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ defaultVersusId: 'expenses' }));
  });

  it('sets the default rule with the presets and, in half steps, „Altul…”', async () => {
    const { user, onChange, dialog } = await open();
    expect(within(dialog).getByRole('radio', { name: 'Extremes only' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(dialog).getByRole('radio', { name: 'Moderate' }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ unusualK: 2 }));
    await user.click(within(dialog).getByRole('radio', { name: 'Other…' }));
    const field = within(dialog).getByRole('textbox', { name: 'k, from 1 to 6' });
    await user.clear(field);
    await user.type(field, '2,3{Enter}');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Choose a number from 1 to 6, in steps of 0.5.');
    await user.clear(field);
    await user.type(field, '4,5{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ unusualK: 4.5 }));
  });

  it('shows and hides each section, the others kept', async () => {
    const { user, onChange, dialog } = await open();
    await user.click(within(dialog).getByRole('switch', { name: 'Relations' }));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ sections: { distribution: true, unusual: true, groups: true, relations: false } })
    );
  });

  it('offers no groups switch to turn on when the map has no active group set', async () => {
    const { dialog } = await open(createDefaultAnalysisReportSettings(), false);
    const groups = within(dialog).getByRole('switch', { name: /Groups/ });
    expect(groups).toBeDisabled();
    expect(groups).toHaveAttribute('aria-checked', 'false');
    expect(within(dialog).getByText('The map has no active group set.')).toBeInTheDocument();
  });

  it('says why a county map has no groups, not that no set is active (Task 5 N-3)', async () => {
    const { dialog } = await open(createDefaultAnalysisReportSettings(), false, true);
    expect(within(dialog).getByRole('switch', { name: /Groups/ })).toBeDisabled();
    expect(within(dialog).getByText('A county map has no groups: group sets are made of UATs.')).toBeInTheDocument();
    expect(within(dialog).queryByText('The map has no active group set.')).toBeNull();
  });
});
