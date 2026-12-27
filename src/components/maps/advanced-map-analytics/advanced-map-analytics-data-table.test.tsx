import { populationMethodologyReference } from '@/lib/population-methodology';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as mapDecimals from '@/lib/map-series/decimal';
import {
  AdvancedMapAnalyticsDataTable,
} from './advanced-map-analytics-data-table';
import { paginateAdvancedMapAnalyticsTableRows } from './advanced-map-analytics-table-pagination';
import type {
  AdvancedMapAnalyticsBinsFilterSection,
  AdvancedMapAnalyticsTableRow,
  AdvancedMapAnalyticsTableSeriesColumn,
} from './advanced-map-analytics-table-types';

vi.mock('@/lib/map-series/decimal', { spy: true });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AdvancedMapAnalyticsDataTable', () => {
  const seriesColumns: AdvancedMapAnalyticsTableSeriesColumn[] = [
    { id: 'series-active', label: 'Execution analytics', unit: 'RON' },
    { id: 'series-secondary', label: 'INS Population', unit: undefined },
  ];

  const rows: AdvancedMapAnalyticsTableRow[] = [
    {
      sirutaCode: '12345',
      uatName: 'Demo UAT',
      countyName: 'Cluj',
      valuesBySeriesId: {
        'series-active': "1500",
        'series-secondary': undefined,
      },
    },
  ];

  const binsFilterSections: AdvancedMapAnalyticsBinsFilterSection[] = [
    {
      presetId: 'preset-1',
      presetLabel: 'Preset 1',
      options: [
        { groupId: 'G1', label: '0-1000', color: '#ff0000', checked: true },
        { groupId: 'NO_DATA', label: 'Fara date', color: '#cccccc', checked: false },
      ],
    },
  ];

  function getRankValueByUatName(uatName: string): string {
    const row = screen.getByText(uatName).closest('tr');
    if (!row) {
      throw new Error(`Expected row for UAT "${uatName}".`);
    }

    const cells = within(row).getAllByRole('cell');
    return cells[0]?.textContent?.trim() ?? '';
  }

  function getVisibleUatOrder(): string[] {
    const rowsWithCells = screen
      .getAllByRole('row')
      .filter((row) => within(row).queryAllByRole('cell').length > 0);

    return rowsWithCells
      .map((row) => {
        const cells = within(row).getAllByRole('cell');
        return cells[1]?.textContent?.trim() ?? '';
      })
      .filter((value) => value.length > 0);
  }

  it('renders static and dynamic columns and formats missing values', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    expect(screen.getByText('UAT')).toBeInTheDocument();
    expect(screen.getByText('County')).toBeInTheDocument();
    expect(screen.getByText('SIRUTA')).toBeInTheDocument();
    expect(screen.getByText('Execution analytics (active)')).toBeInTheDocument();
    expect(screen.getByText('INS Population')).toBeInTheDocument();
    expect(screen.getByText('Missing')).toBeInTheDocument();
  });

  it('renders row rank by active-series descending order', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            sirutaCode: '4',
            uatName: 'Gamma',
            countyName: 'County 4',
            valuesBySeriesId: {
              'series-active': "100",
              'series-secondary': "20",
            },
          },
          {
            sirutaCode: '1',
            uatName: 'Alpha',
            countyName: 'County 1',
            valuesBySeriesId: {
              'series-active': "300",
              'series-secondary': "50",
            },
          },
          {
            sirutaCode: '2',
            uatName: 'beta',
            countyName: 'County 2',
            valuesBySeriesId: {
              'series-active': "300",
              'series-secondary': "10",
            },
          },
          {
            sirutaCode: '3',
            uatName: 'No Value',
            countyName: 'County 3',
            valuesBySeriesId: {
              'series-active': undefined,
              'series-secondary': "30",
            },
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    expect(getRankValueByUatName('Alpha')).toBe('1');
    expect(getRankValueByUatName('beta')).toBe('2');
    expect(getRankValueByUatName('Gamma')).toBe('3');
    expect(getRankValueByUatName('No Value')).toBe('-');
  });

  it('auto-sorts table rows by active series descending', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            sirutaCode: '1',
            uatName: 'Alpha',
            countyName: 'County 1',
            valuesBySeriesId: {
              'series-active': "100",
              'series-secondary': "5",
            },
          },
          {
            sirutaCode: '2',
            uatName: 'Beta',
            countyName: 'County 2',
            valuesBySeriesId: {
              'series-active': "300",
              'series-secondary': "10",
            },
          },
          {
            sirutaCode: '3',
            uatName: 'Gamma',
            countyName: 'County 3',
            valuesBySeriesId: {
              'series-active': "200",
              'series-secondary': "15",
            },
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    expect(getVisibleUatOrder()).toEqual(['Beta', 'Gamma', 'Alpha']);
  });

  it('renders series columns in the same order as provided series', () => {
    const customSeriesColumns: AdvancedMapAnalyticsTableSeriesColumn[] = [
      { id: 'series-secondary', label: 'INS Population', unit: undefined },
      { id: 'series-active', label: 'Execution analytics', unit: 'RON' },
    ];

    render(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={customSeriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    const headerTexts = screen.getAllByRole('columnheader').map((header) =>
      (header.textContent ?? '').replace(/\s+/g, ' ').trim()
    );
    const secondarySeriesIndex = headerTexts.findIndex((headerText) =>
      headerText.includes('INS Population')
    );
    const activeSeriesIndex = headerTexts.findIndex((headerText) =>
      headerText.includes('Execution analytics (active)')
    );

    expect(secondarySeriesIndex).toBeGreaterThan(-1);
    expect(activeSeriesIndex).toBeGreaterThan(-1);
    expect(secondarySeriesIndex).toBeLessThan(activeSeriesIndex);
  });

  it('keeps rank tied to active-series order when sorting by a different series', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            sirutaCode: '1',
            uatName: 'Alpha',
            countyName: 'County 1',
            valuesBySeriesId: {
              'series-active': "100",
              'series-secondary': "1",
            },
          },
          {
            sirutaCode: '2',
            uatName: 'Beta',
            countyName: 'County 2',
            valuesBySeriesId: {
              'series-active': "300",
              'series-secondary': "3",
            },
          },
          {
            sirutaCode: '3',
            uatName: 'Gamma',
            countyName: 'County 3',
            valuesBySeriesId: {
              'series-active': "200",
              'series-secondary': "2",
            },
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    expect(getRankValueByUatName('Beta')).toBe('1');
    expect(getRankValueByUatName('Gamma')).toBe('2');
    expect(getRankValueByUatName('Alpha')).toBe('3');

    fireEvent.click(screen.getByRole('button', { name: 'INS Population' }));

    expect(getRankValueByUatName('Beta')).toBe('1');
    expect(getRankValueByUatName('Gamma')).toBe('2');
    expect(getRankValueByUatName('Alpha')).toBe('3');
  });

  it('filters rows by UAT/entity name only with case-insensitive search', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            sirutaCode: '1',
            uatName: 'Alpha City',
            countyName: 'County One',
            valuesBySeriesId: {
              'series-active': "10",
              'series-secondary': "1",
            },
          },
          {
            sirutaCode: '2',
            uatName: 'Beta Village',
            countyName: 'Alpha County',
            valuesBySeriesId: {
              'series-active': "20",
              'series-secondary': "2",
            },
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Search entity name' }), {
      target: { value: 'ALPHA' },
    });

    expect(screen.getByText('Alpha City')).toBeInTheDocument();
    expect(screen.queryByText('Beta Village')).not.toBeInTheDocument();
  });

  it('keeps global rank values when search narrows visible rows', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            sirutaCode: '1',
            uatName: 'Alpha',
            countyName: 'County 1',
            valuesBySeriesId: {
              'series-active': "300",
              'series-secondary': "0",
            },
          },
          {
            sirutaCode: '2',
            uatName: 'Beta',
            countyName: 'County 2',
            valuesBySeriesId: {
              'series-active': "200",
              'series-secondary': "0",
            },
          },
          {
            sirutaCode: '3',
            uatName: 'Gamma',
            countyName: 'County 3',
            valuesBySeriesId: {
              'series-active': "100",
              'series-secondary': "0",
            },
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    fireEvent.change(screen.getByRole('textbox', { name: 'Search entity name' }), {
      target: { value: 'ma' },
    });

    expect(screen.getByText('Gamma')).toBeInTheDocument();
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
    expect(screen.queryByText('Beta')).not.toBeInTheDocument();
    expect(getRankValueByUatName('Gamma')).toBe('3');
  });

  it('calls onRowClick only when entity CUI is available', () => {
    const onRowClick = vi.fn();
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            ...rows[0],
            entityCui: '12345678',
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        onRowClick={onRowClick}
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    const row = screen.getByText('Demo UAT').closest('tr');
    expect(row).not.toBeNull();
    fireEvent.click(row as HTMLElement);

    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(onRowClick.mock.calls[0]?.[0]?.entityCui).toBe('12345678');
  });

  it('does not call onRowClick when entity CUI is missing', () => {
    const onRowClick = vi.fn();
    render(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        onRowClick={onRowClick}
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    const row = screen.getByText('Demo UAT').closest('tr');
    expect(row).not.toBeNull();
    fireEvent.click(row as HTMLElement);

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it('renders bins sections in Filter menu and triggers callbacks', async () => {
    const onToggleBinFilter = vi.fn();
    const onClearPresetBinFilters = vi.fn();
    const onClearAllBinFilters = vi.fn();

    render(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={onToggleBinFilter}
        onClearPresetBinFilters={onClearPresetBinFilters}
        onClearAllBinFilters={onClearAllBinFilters}
        hasActiveBinFilters={true}
      />
    );

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Filter' }));

    expect(await screen.findByText('Bins')).toBeInTheDocument();
    expect(screen.getByText('Preset 1')).toBeInTheDocument();
    expect(screen.getByText('0-1000')).toBeInTheDocument();
    expect(screen.getByText('Fara date')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: '0-1000' }));
    expect(onToggleBinFilter).toHaveBeenCalledWith('preset-1', 'G1', false);

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClearPresetBinFilters).toHaveBeenCalledWith('preset-1');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear all filters' }));
    expect(onClearAllBinFilters).toHaveBeenCalledTimes(1);
  });

  it('renders Export CSV button only when enabled', () => {
    const { rerender } = render(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();

    rerender(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={true}
        activeSeriesId="series-active"
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
  });

  it('exports sorted visible columns as CSV', async () => {
    const exportRows: AdvancedMapAnalyticsTableRow[] = [
      {
        sirutaCode: '200',
        uatName: 'Zeta, "Town"',
        countyName: 'Y County',
        entityCui: '87654321',
        valuesBySeriesId: {
          'series-active': "300",
          'series-secondary': "5",
        },
      },
      {
        sirutaCode: '100',
        uatName: 'Alpha\nCity',
        countyName: 'A County',
        valuesBySeriesId: {
          'series-active': "100",
          'series-secondary': undefined,
        },
      },
    ];

    const createObjectURLMock = vi.fn((_blob: Blob) => 'blob:advanced-map-analytics-table');
    const revokeObjectURLMock = vi.fn((_url: string) => undefined);
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURLMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURLMock,
    });

    let createdAnchor: HTMLAnchorElement | undefined;
    const anchorClickMock = vi.fn();
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi
      .spyOn(document, 'createElement')
      .mockImplementation(((tagName: string, options?: ElementCreationOptions) => {
        const element = originalCreateElement(tagName, options);
        if (tagName.toLowerCase() === 'a') {
          createdAnchor = element as HTMLAnchorElement;
          createdAnchor.click = anchorClickMock;
        }
        return element;
      }) as typeof document.createElement);

    try {
      // Freeze the export timestamp while leaving Radix focus cleanup on real timers.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-02T03:17:19Z'));

      render(
        <AdvancedMapAnalyticsDataTable
          rows={exportRows}
          seriesColumns={seriesColumns}
          mapTitle="Public Budget Map"
          showExportCsv={true}
          activeSeriesId="series-active"
          binsFilterSections={binsFilterSections}
          onToggleBinFilter={vi.fn()}
          onClearPresetBinFilters={vi.fn()}
          onClearAllBinFilters={vi.fn()}
          hasActiveBinFilters={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: 'County' }));
      fireEvent.pointerDown(screen.getByRole('button', { name: 'View' }));
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'SIRUTA' }));

      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

      expect(createObjectURLMock).toHaveBeenCalledTimes(1);
      const csvBlob = createObjectURLMock.mock.calls[0]?.[0];
      expect(csvBlob).toBeInstanceOf(Blob);
      if (!(csvBlob instanceof Blob)) {
        throw new Error('Expected CSV export to create a Blob.');
      }
      const csvContent = await csvBlob.text();
      expect(csvContent).toBe(
        [
          'SIRUTA,CUI,UAT,County,Execution analytics,INS Population,Population methodology',
          `100,,"Alpha\nCity",A County,100,,"${populationMethodologyReference()}"`,
          '200,87654321,"Zeta, ""Town""",Y County,300,5,',
        ].join('\n')
      );

      expect(createdAnchor).toBeDefined();
      expect(createdAnchor?.download).toBe('map-public-budget-map-20260302-031719.csv');
      expect(createdAnchor?.href).toBe('blob:advanced-map-analytics-table');
      expect(anchorClickMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:advanced-map-analytics-table');
    } finally {
      vi.useRealTimers();
      createElementSpy.mockRestore();
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', {
          configurable: true,
          writable: true,
          value: originalCreateObjectURL,
        });
      } else {
        delete (URL as unknown as Record<string, unknown>).createObjectURL;
      }
      if (originalRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', {
          configurable: true,
          writable: true,
          value: originalRevokeObjectURL,
        });
      } else {
        delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
      }
    }
  });

  it('searches member UAT rows while keeping the parent group visible', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            rowId: 'group:manual:grp_1',
            kind: 'group',
            sirutaCode: 'grp_1',
            uatName: 'Group 1',
            countyName: 'Manual groups',
            groupId: 'grp_1',
            groupLabel: 'Group 1',
            memberCount: 2,
            valuesBySeriesId: { 'series-active': "30" },
          },
          {
            rowId: 'group-member:manual:grp_1:1001',
            kind: 'group-member',
            parentRowId: 'group:manual:grp_1',
            sirutaCode: '1001',
            uatName: 'Alpha',
            countyName: 'Alba',
            groupId: 'grp_1',
            groupLabel: 'Group 1',
            valuesBySeriesId: { 'series-active': "10" },
            searchText: 'alpha 1001',
          },
          {
            rowId: 'group-member:manual:grp_1:1002',
            kind: 'group-member',
            parentRowId: 'group:manual:grp_1',
            sirutaCode: '1002',
            uatName: 'Beta',
            countyName: 'Bihor',
            groupId: 'grp_1',
            groupLabel: 'Group 1',
            valuesBySeriesId: { 'series-active': "20" },
            searchText: 'beta 1002',
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        hiddenUngroupedUatCount={2}
        rowMode="group_rows_with_members"
        groupedRowModesAvailable={true}
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );
    expect(screen.getAllByText('2 UATs')).toHaveLength(1);
    expect(screen.getByText('2 ungrouped UATs hidden.')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search group or UAT' }), {
      target: { value: 'beta' },
    });

    expect(screen.getByText('Group 1')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
  });

  it('sorts grouped rows by group value while keeping members nested', () => {
    render(
      <AdvancedMapAnalyticsDataTable
        rows={[
          {
            rowId: 'group:manual:low',
            kind: 'group',
            sirutaCode: 'low',
            uatName: 'Low group',
            countyName: 'Manual groups',
            groupId: 'low',
            groupLabel: 'Low group',
            memberCount: 1,
            valuesBySeriesId: { 'series-active': "10" },
          },
          {
            rowId: 'group-member:manual:low:1001',
            kind: 'group-member',
            parentRowId: 'group:manual:low',
            sirutaCode: '1001',
            uatName: 'Low member',
            countyName: 'Alba',
            groupId: 'low',
            groupLabel: 'Low group',
            valuesBySeriesId: { 'series-active': "10" },
          },
          {
            rowId: 'group:manual:high',
            kind: 'group',
            sirutaCode: 'high',
            uatName: 'High group',
            countyName: 'Manual groups',
            groupId: 'high',
            groupLabel: 'High group',
            memberCount: 1,
            valuesBySeriesId: { 'series-active': "30" },
          },
          {
            rowId: 'group-member:manual:high:1002',
            kind: 'group-member',
            parentRowId: 'group:manual:high',
            sirutaCode: '1002',
            uatName: 'High member',
            countyName: 'Bihor',
            groupId: 'high',
            groupLabel: 'High group',
            valuesBySeriesId: { 'series-active': "30" },
          },
        ]}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        hiddenUngroupedUatCount={1}
        rowMode="group_rows_with_members"
        groupedRowModesAvailable={true}
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );
    expect(screen.getAllByText('1 UAT')).toHaveLength(2);
    expect(screen.getByText('1 ungrouped UAT hidden.')).toBeInTheDocument();

    const bodyRows = screen
      .getAllByRole('row')
      .filter((row) => within(row).queryAllByRole('cell').length > 0);
    const labels = bodyRows.map((row) => within(row).getAllByRole('cell')[1]?.textContent ?? '');
    const ranks = bodyRows.map((row) => within(row).getAllByRole('cell')[0]?.textContent?.trim() ?? '');

    expect(labels[0]).toContain('High group');
    expect(labels[1]).toContain('High member');
    expect(labels[2]).toContain('Low group');
    expect(labels[3]).toContain('Low member');
    expect(ranks).toEqual(['1', '1.1', '2', '2.1']);
  });

  it('paginates grouped rows by parent group blocks', () => {
    const groupedRows: AdvancedMapAnalyticsTableRow[] = [
      {
        rowId: 'group:manual:first',
        kind: 'group',
        sirutaCode: 'first',
        uatName: 'First group',
        countyName: 'Manual groups',
        groupId: 'first',
        groupLabel: 'First group',
        valuesBySeriesId: { 'series-active': "20" },
      },
      {
        rowId: 'group-member:manual:first:1001',
        kind: 'group-member',
        parentRowId: 'group:manual:first',
        sirutaCode: '1001',
        uatName: 'First member',
        countyName: 'Alba',
        groupId: 'first',
        groupLabel: 'First group',
        valuesBySeriesId: { 'series-active': "20" },
      },
      {
        rowId: 'group:manual:second',
        kind: 'group',
        sirutaCode: 'second',
        uatName: 'Second group',
        countyName: 'Manual groups',
        groupId: 'second',
        groupLabel: 'Second group',
        valuesBySeriesId: { 'series-active': "10" },
      },
      {
        rowId: 'group-member:manual:second:1002',
        kind: 'group-member',
        parentRowId: 'group:manual:second',
        sirutaCode: '1002',
        uatName: 'Second member',
        countyName: 'Bihor',
        groupId: 'second',
        groupLabel: 'Second group',
        valuesBySeriesId: { 'series-active': "10" },
      },
    ];

    expect(
      paginateAdvancedMapAnalyticsTableRows(
        groupedRows,
        'group_rows_with_members',
        0,
        1
      ).map((row) => row.uatName)
    ).toEqual(['First group', 'First member']);
    expect(
      paginateAdvancedMapAnalyticsTableRows(
        groupedRows,
        'group_rows_with_members',
        1,
        1
      ).map((row) => row.uatName)
    ).toEqual(['Second group', 'Second member']);
  });

  it('exposes grouped row view controls', async () => {
    const onRowModeChange = vi.fn();
    const onShowMemberValuesChange = vi.fn();

    render(
      <AdvancedMapAnalyticsDataTable
        rows={rows}
        seriesColumns={seriesColumns}
        mapTitle="Demo map"
        showExportCsv={false}
        activeSeriesId="series-active"
        rowMode="group_rows_with_members"
        onRowModeChange={onRowModeChange}
        groupedRowModesAvailable={true}
        showMemberValues={true}
        onShowMemberValuesChange={onShowMemberValuesChange}
        binsFilterSections={binsFilterSections}
        onToggleBinFilter={vi.fn()}
        onClearPresetBinFilters={vi.fn()}
        onClearAllBinFilters={vi.fn()}
        hasActiveBinFilters={false}
      />
    );

    fireEvent.pointerDown(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Show member values' }));
    expect(onShowMemberValuesChange).toHaveBeenCalledWith(false);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'View' }));
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Groups' }));
    expect(onRowModeChange).toHaveBeenCalledWith('group_rows');
  });

  describe('order of the rows', () => {
    // The columns a reader hid are remembered in the browser; an earlier test hides the code column.
    beforeEach(() => localStorage.clear());

    const COLUMN_BUTTONS = { uat_name: 'UAT', county_name: 'County', siruta_code: 'SIRUTA' } as const;
    // Romanian letters with a comma and with a cedilla, both cases, equal names, names that differ only in letter
    // case or accent, numbers inside names and codes, and a row with no code.
    const places: ReadonlyArray<readonly [name: string, county: string, sirutaCode: string | undefined]> = [
      ['Știuca', 'Timiș', '159446'],
      ['Stiuca', 'Timiș', '9'],
      ['ștIuca', 'Timis', '10'],
      ['Şcheia', 'Suceava', '100'],
      ['Țifești', 'Vrancea', '178019'],
      ['Tifesti', 'Vrancea', '20'],
      ['Ăbrud', 'Alba', '3'],
      ['Abrud', 'Alba', '2'],
      ['Âncești', 'Alba', '1'],
      ['Întorsura Buzăului', 'Covasna', '64096'],
      ['Intorsura', 'Dolj', '71956'],
      ['Mihai Viteazu', 'Cluj', '57902'],
      ['Mihai Viteazu', 'Constanta', '7000'],
      ['Mihai Viteazu', 'Constanța', '62547'],
      ['Sector 10', 'București', '110'],
      ['Sector 2', 'București', '12'],
      ['Zerind', 'Arad', undefined],
    ];
    const placeRows: AdvancedMapAnalyticsTableRow[] = places.map(([uatName, countyName, sirutaCode], index) => ({
      sirutaCode,
      uatName,
      countyName,
      rowId: `row-${index}`,
      valuesBySeriesId: { 'series-active': index % 5 === 4 ? undefined : String(Math.floor(index / 6)) },
    }));

    // The order the table has always had, written out with the browser's own comparison: text columns read numbers as
    // numbers, equal ones fall back to the name without that, then to the code with the default rules.
    function byNameThenCode(left: AdvancedMapAnalyticsTableRow, right: AdvancedMapAnalyticsTableRow): number {
      return (
        left.uatName.localeCompare(right.uatName, undefined, { sensitivity: 'base' }) ||
        (left.sirutaCode ?? '').localeCompare(right.sirutaCode ?? '')
      );
    }
    function expectedOrder(columnId: keyof typeof COLUMN_BUTTONS, desc: boolean): string[] {
      const valueOf = (row: AdvancedMapAnalyticsTableRow) =>
        ({ uat_name: row.uatName, county_name: row.countyName, siruta_code: row.sirutaCode ?? '' })[columnId] ?? '';
      return [...placeRows]
        .sort((left, right) => {
          const [a, b] = [valueOf(left), valueOf(right)];
          if (!a || !b) return a === b ? byNameThenCode(left, right) : a ? -1 : 1;
          const order = a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) || byNameThenCode(left, right);
          return desc ? -order : order;
        })
        .map((row) => `${row.uatName}|${row.sirutaCode ?? '-'}`);
    }
    function renderPlaces(activeSeriesId?: string) {
      render(
        <AdvancedMapAnalyticsDataTable
          rows={placeRows}
          seriesColumns={[seriesColumns[0]!]}
          mapTitle="Demo map"
          showExportCsv={false}
          activeSeriesId={activeSeriesId}
          binsFilterSections={binsFilterSections}
          onToggleBinFilter={vi.fn()}
          onClearPresetBinFilters={vi.fn()}
          onClearAllBinFilters={vi.fn()}
          hasActiveBinFilters={false}
        />
      );
    }
    function visibleCells(): string[][] {
      return screen
        .getAllByRole('row')
        .map((row) => within(row).queryAllByRole('cell').map((cell) => cell.textContent?.trim() ?? ''))
        .filter((cells) => cells.length > 1);
    }
    const visibleOrder = () => visibleCells().map((cells) => `${cells[1]}|${cells[3] || '-'}`);

    it.each(['uat_name', 'county_name', 'siruta_code'] as const)('sorts %s with Romanian letters, numbers and equal names, both ways', (columnId) => {
      renderPlaces();
      const button = () => screen.getByRole('button', { name: COLUMN_BUTTONS[columnId] });

      fireEvent.click(button());
      expect(visibleOrder()).toEqual(expectedOrder(columnId, false));
      fireEvent.click(button());
      expect(visibleOrder()).toEqual(expectedOrder(columnId, true));
    });

    it('ranks equal values by name, then by code', () => {
      renderPlaces('series-active');

      const expected = placeRows
        .filter((row) => row.valuesBySeriesId['series-active'] !== undefined)
        .sort((left, right) => Number(right.valuesBySeriesId['series-active']) - Number(left.valuesBySeriesId['series-active']) || byNameThenCode(left, right))
        .map((row, index) => `${index + 1}|${row.uatName}|${row.sirutaCode ?? '-'}`);
      // On screen equal values stand the other way round: descending turns the whole comparison, names included.
      const ranked = visibleCells().filter((cells) => cells[0] !== '-').sort((left, right) => Number(left[0]) - Number(right[0]));
      expect(ranked.map((cells) => `${cells[0]}|${cells[1]}|${cells[3] || '-'}`)).toEqual(expected);
    });

    it('builds no comparison rules for each pair of names', () => {
      const compare = vi.spyOn(String.prototype, 'localeCompare');
      renderPlaces();
      fireEvent.click(screen.getByRole('button', { name: 'County' }));

      expect(compare.mock.calls.filter(([, , options]) => options !== undefined)).toHaveLength(0);
    });

    it('does not rank all rows again for each letter typed in the search', () => {
      renderPlaces('series-active');
      vi.mocked(mapDecimals.compareMapDecimals).mockClear();

      fireEvent.change(screen.getByRole('textbox', { name: 'Search entity name' }), { target: { value: 'zerind' } });

      expect(visibleOrder()).toEqual(['Zerind|-']);
      expect(mapDecimals.compareMapDecimals).not.toHaveBeenCalled();
    });

    it('counts the ranks of a grouped table over the rows on screen', () => {
      const group = (id: string, value: string, members: readonly string[]): AdvancedMapAnalyticsTableRow[] => [
        { kind: 'group', rowId: id, uatName: id, countyName: '', memberCount: members.length, valuesBySeriesId: { 'series-active': value } },
        ...members.map((name): AdvancedMapAnalyticsTableRow => ({
          kind: 'group-member', rowId: `${id}-${name}`, parentRowId: id, uatName: name, countyName: 'Alba', valuesBySeriesId: { 'series-active': '1' },
        })),
      ];
      render(
        <AdvancedMapAnalyticsDataTable
          rows={[...group('Vale', '30', ['Abrud']), ...group('Munte', '20', ['Știuca', 'Zerind'])]}
          seriesColumns={[seriesColumns[0]!]}
          mapTitle="Demo map"
          showExportCsv={false}
          activeSeriesId="series-active"
          rowMode="group_rows_with_members"
          groupedRowModesAvailable
          binsFilterSections={binsFilterSections}
          onToggleBinFilter={vi.fn()}
          onClearPresetBinFilters={vi.fn()}
          onClearAllBinFilters={vi.fn()}
          hasActiveBinFilters={false}
        />
      );
      const ranks = () => ['Vale', 'Abrud', 'Munte', 'Știuca', 'Zerind'].filter((name) => screen.queryByText(name)).map((name) => `${getRankValueByUatName(name)} ${name}`);

      expect(ranks()).toEqual(['1 Vale', '1.1 Abrud', '2 Munte', '2.1 Știuca', '2.2 Zerind']);
      fireEvent.change(screen.getByRole('textbox', { name: /search/i }), { target: { value: 'zerind' } });
      expect(ranks()).toEqual(['1 Munte', '1.1 Zerind']);
    });
  });
});
