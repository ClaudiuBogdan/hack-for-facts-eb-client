import { useState, type ReactNode } from 'react';
// The panel's icon buttons carry tooltips: the shared render gives them their provider.
import { act, fireEvent, render, screen, waitFor, within } from '@/test/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createDefaultAdvancedMapAnalyticsSeries,
} from '@/schemas/advanced-map-analytics';
import { createUploadedMapDatasetSeries } from '@/features/advanced-map-analytics/uploaded-map-dataset';
import type { MapSeriesWarning } from '@/lib/map-series/interfaces';
import type { AdvancedMapDatasetJsonItem } from '@/features/advanced-map-datasets/api/schemas';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createComparableMapEditorHash } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';
import type { MapAnalysisReportProps } from '@/features/map-analysis/components/map-analysis-report';

const mockIsMobile = vi.fn(() => false);
const navigateMock = vi.fn();
let mockRouterSearch: Record<string, unknown> = {};
let latestReportProps: MapAnalysisReportProps | undefined;
const useHotkeysMock = vi.fn();
const toastMock = vi.fn();
const toastDismissMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastWarningMock = vi.fn();
const toastErrorMock = vi.fn();
let toastIdSequence = 0;
const clipboardWriteTextMock = vi.fn();
const clipboardReadTextMock = vi.fn();
let mockEntityProfileResult = {
  data: null as
    | {
        leader_name: string | null;
        leader_title: string | null;
        address_raw: string | null;
        address_locality: string | null;
        official_email: string | null;
        phone_primary: string | null;
        website_url: string | null;
      }
    | null,
  isLoading: false,
  error: null as Error | null,
};
let capturedGetTooltipContent:
  | ((args: {
      properties: Record<string, unknown>;
      heatmapData: unknown[];
      mapViewType: 'UAT' | 'County';
      filters: Record<string, unknown>;
    }) => string)
  | undefined;
let latestInteractiveMapProps: Record<string, unknown> | undefined;
let latestSeriesPanelProps: Record<string, unknown> | undefined;
let latestSeriesEditorModalProps: Record<string, unknown> | undefined;
let latestValueFiltersPanelProps: Record<string, unknown> | undefined;
let latestBinsPanelProps: Record<string, unknown> | undefined;
let latestBinsModalProps: Record<string, unknown> | undefined;
let latestBinsHookArgs: Record<string, unknown> | undefined;
let mockGeoJsonData: {
  data: unknown;
  isLoading: boolean;
  isPending?: boolean;
  error: Error | null;
} = {
  data: null,
  isLoading: false,
  error: null,
};
let mockCountyGeoJsonData: {
  data: unknown;
  isLoading: boolean;
  error: Error | null;
} = {
  data: null,
  isLoading: false,
  error: null,
};
let mockSeriesDataResult = {
  valuesBySeriesId: new Map<string, Map<string, string | undefined>>(),
  mapValuesBySeriesId: new Map<string, Map<string, string | undefined>>(),
  domainsBySeriesId: new Map<string, { type: 'uat' } | { type: 'group'; groupWorkspaceId: string }>(),
  unitsBySeriesId: new Map<string, string | undefined>(),
  warnings: [],
  activeSeriesId: undefined as string | undefined,
  activeValues: undefined as Map<string, string | undefined> | undefined,
  isLoading: false,
  error: null as Error | null,
};
let mockUploadedDatasetPayloadsResult = {
  payloadsBySeriesId: new Map<string, Map<string, AdvancedMapDatasetJsonItem>>(),
  isLoading: false,
};
const virtualizerMockState = vi.hoisted(() => ({
  visibleIndexes: undefined as Set<number> | undefined,
  scrollToIndex: vi.fn(),
  scrollToOffset: vi.fn(),
}));
let mockBinsResult = {
  binsEditorState: null as { mode: 'add' | 'edit'; presetId: string } | null,
  activeBinsPreset: undefined,
  modalBinsPreset: undefined,
  binsClassification: {
    groupsBySiruta: new Map<string, unknown>(),
    palette: [],
  },
  binsCanApply: false,
  combinedWarnings: [] as MapSeriesWarning[],
  toggleBinsPanelCollapsed: vi.fn(),
  addBinsPreset: vi.fn(),
  editBinsPreset: vi.fn(),
  deleteBinsPreset: vi.fn(),
  setActiveBinsPreset: vi.fn(),
  reorderBinsPresets: vi.fn(),
  applyBinsPreset: vi.fn(),
  closeBinsEditor: vi.fn(),
  activeNoDataConfig: undefined,
};

async function startAddingUatsToFirstGroupWorkspace() {
  await openFirstGroupWorkspaceConfig();
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Merge UATs in this workspace' }));
}

async function openFirstGroupWorkspaceConfig() {
  await openGroupWorkspaceConfigByIndex(0);
}

async function openGroupWorkspaceConfigByIndex(index: number) {
  fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[index]);
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
}

/** „Creează grupuri”, the link of the empty Places section. */
function clickEmptyGroupWorkspaceAddButton() {
  fireEvent.click(screen.getByRole('button', { name: 'Create groups' }));
}

type TestMapState = ReturnType<typeof createMapState>;

/** The msgstr a catalogue gives a msgid (single-line entries). */
function catalogueText(locale: 'en' | 'ro', msgid: string): string | undefined {
  const catalogue = readFileSync(resolve(process.cwd(), `src/locales/${locale}/messages.po`), 'utf8');
  const entry = catalogue.split('\n\n').find((block) => block.includes(`\nmsgid ${JSON.stringify(msgid)}\n`));
  const msgstr = entry?.split('\n').find((line) => line.startsWith('msgstr '));
  return msgstr === undefined ? undefined : (JSON.parse(msgstr.slice('msgstr '.length)) as string);
}

/** Analiză's view arrives with its own code (a lazy part): its module in, and the render that shows it done. */
async function settleAnalysisView() {
  await act(async () => {
    await import('./map-analysis-editor-view');
  });
}

async function renderEditableWorkspace(
  initialState: TestMapState,
  {
    parseLikeStore = false,
    displayUnitOverridesBySeriesId,
  }: { readonly parseLikeStore?: boolean; readonly displayUnitOverridesBySeriesId?: Map<string, string | null> } = {}
) {
  const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
  let latestState = initialState;
  let setStateFromOutside: ((updater: (previousState: TestMapState) => TestMapState) => void) | undefined;
  let setDescriptionFromOutside: ((description: string) => void) | undefined;

  function Harness() {
    const [state, setState] = useState(initialState);
    const [mapDescription, setMapDescription] = useState('');
    latestState = state;
    setDescriptionFromOutside = setMapDescription;
    // The editor's draft store parses every state it is given, so the workspace never gets back the object it built.
    const store = (updater: TestMapState | ((previousState: TestMapState) => TestMapState)) => {
      setState((previousState) => {
        const nextState = typeof updater === 'function' ? updater(previousState) : updater;
        const storedState = parseLikeStore ? AdvancedMapAnalyticsUrlStateSchema.parse(nextState) : nextState;
        latestState = storedState;
        return storedState;
      });
    };
    setStateFromOutside = store;
    return (
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={state}
        setMapState={store}
        mapDescription={mapDescription}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
        displayUnitOverridesBySeriesId={displayUnitOverridesBySeriesId}
      />
    );
  }

  const { unmount, rerender } = render(<Harness />);
  await settleAnalysisView();
  return {
    unmount,
    rerender: () => rerender(<Harness />),
    getState: () => latestState,
    commitDescriptionFromOutside: (description: string) => {
      act(() => {
        setDescriptionFromOutside?.(description);
      });
    },
    updateFromOutside:(updater: (previousState: TestMapState) => TestMapState) => {
      act(() => {
        setStateFromOutside?.(updater);
      });
    },
  };
}

function getLastToast() {
  const [message, options] = (toastMock.mock.lastCall ?? []) as [
    string | undefined,
    { duration?: number; action?: { label: string; onClick: () => void } } | undefined,
  ];
  const results = toastMock.mock.results;
  return { message, options, id: results[results.length - 1]?.value as string | undefined };
}

function clickUndoOnLastToast() {
  const { options } = getLastToast();
  expect(options?.action?.label).toBe('Undo');
  act(() => {
    options?.action?.onClick();
  });
}

function createDeleteUndoState() {
  const firstSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  firstSeries.id = 'series_first';
  firstSeries.label = 'First series';
  const secondSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  secondSeries.id = 'series_second';
  secondSeries.label = 'Second series';
  const boundSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  boundSeries.id = 'series_bound';
  boundSeries.label = 'Bound series';
  boundSeries.groupWorkspaceId = 'manual-map-groups';
  const groupedSeries = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
  if (groupedSeries.type !== 'map-grouped-value-series') {
    throw new Error('Expected grouped series in test setup.');
  }
  groupedSeries.id = 'series_grouped';
  groupedSeries.label = 'Grouped series';
  groupedSeries.sourceSeriesId = boundSeries.id;
  groupedSeries.groupWorkspaceId = 'manual-map-groups';

  return createMapState({
    activeView: 'map',
    series: [firstSeries, secondSeries, boundSeries, groupedSeries],
    activeSeriesId: groupedSeries.id,
    activeGroupWorkspaceId: 'manual-map-groups',
    groupWorkspaces: [
      {
        id: 'manual-map-groups',
        key: 'manual',
        label: 'Manual groups',
        groups: [
          {
            id: 'grp_north',
            label: 'North cluster',
            memberSirutaCodes: ['1001', '2002'],
            memberOrder: ['1001', '2002'],
            primarySirutaCode: '1001',
          },
          { id: 'grp_south', label: 'South cluster', memberSirutaCodes: ['3003'] },
        ],
      },
      { id: 'empty-workspace', key: 'manual', label: 'Empty workspace', groups: [] },
    ],
    valueFilters: {
      rules: [
        { id: 'rule_low', kind: 'threshold', name: 'Low' },
        { id: 'rule_high', kind: 'threshold', name: 'High' },
      ],
    },
    binsPresets: [
      { id: 'preset_quartiles', label: 'Quartiles' },
      { id: 'preset_deciles', label: 'Deciles' },
    ],
    activeBinPresetId: 'preset_quartiles',
    tableBinFiltersByPresetId: { preset_quartiles: ['bin_1'] },
  });
}

async function renderDeleteUndoWorkspace() {
  mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
  // The bins hook is mocked; its delete edits the map through the updateState the workspace hands it.
  mockBinsResult.deleteBinsPreset = vi.fn((presetId: string) => {
    const updateState = latestBinsHookArgs?.updateState as ((updater: (draft: TestMapState) => void) => void) | undefined;
    updateState?.((draft) => {
      draft.binsPresets = draft.binsPresets.filter((preset) => preset.id !== presetId);
      if (draft.activeBinPresetId === presetId) {
        draft.activeBinPresetId = undefined;
      }
      delete draft.tableBinFiltersByPresetId[presetId];
    });
  });
  return renderEditableWorkspace(createDeleteUndoState(), { parseLikeStore: true });
}

function callPanelProp<TArgs extends unknown[]>(props: Record<string, unknown> | undefined, name: string, ...args: TArgs) {
  const handler = props?.[name] as ((...handlerArgs: TArgs) => void) | undefined;
  expect(handler).toBeTypeOf('function');
  act(() => {
    handler?.(...args);
  });
}

function pressDuplicateShortcut() {
  const handler = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+d').slice(-1)[0]?.[1] as
    | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
    | undefined;
  expect(handler).toBeTypeOf('function');
  act(() => {
    handler?.({ preventDefault: vi.fn(), target: document.body });
  });
}

async function openWorkspacePanelMenuItem(name: string) {
  await openFirstGroupWorkspaceConfig();
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

function createWorkspaceWithEmptyGroups() {
  return createMapState({
    activeView: 'map',
    groupWorkspaces: [
      {
        id: 'manual-map-groups',
        key: 'manual',
        label: 'Manual groups',
        groups: [
          { id: 'grp_alpha', label: 'Alpha cluster', memberSirutaCodes: ['1001'] },
          { id: 'grp_beta', label: 'Beta cluster', memberSirutaCodes: [] },
          { id: 'grp_gamma', label: 'Gamma cluster', memberSirutaCodes: [] },
        ],
      },
    ],
  });
}

async function startAddingUatsToGroupByIndex(groupIndex: number) {
  await openFirstGroupWorkspaceConfig();
  fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Open group menu' })[groupIndex]);
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Add UATs to this group' }));
}

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  // The real search codec helpers: the place's page opens at an address the app's search stringify builds.
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigateMock,
  useSearch: () => mockRouterSearch,
  // The place details link the UAT page: the anchor the router renders, its params and search in the address.
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: Readonly<{ children: ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> } & Record<string, unknown>>) => {
    const path = Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to);
    const query = new URLSearchParams(search).toString();
    return (
      <a href={query ? `${path}?${query}` : path} {...rest}>
        {children}
      </a>
    );
  },
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({
    count,
    estimateSize,
    getItemKey,
  }: {
    count: number;
    estimateSize?: (index: number) => number;
    getItemKey?: (index: number) => string | number;
  }) => {
    const getItemSize = (index: number) => estimateSize?.(index) ?? 48;
    const getItemStart = (targetIndex: number) => {
      let start = 0;
      for (let index = 0; index < targetIndex; index += 1) {
        start += getItemSize(index);
      }
      return start;
    };
    const buildVirtualItems = () => {
      const indexes =
        virtualizerMockState.visibleIndexes === undefined
          ? Array.from({ length: count }, (_, index) => index)
          : Array.from(virtualizerMockState.visibleIndexes)
              .filter((index) => index >= 0 && index < count)
              .sort((left, right) => left - right);

      return indexes.map((index) => {
        const size = getItemSize(index);
        const start = getItemStart(index);
        return {
          index,
          key: getItemKey?.(index) ?? index,
          start,
          size,
          end: start + size,
        };
      });
    };

    return {
      getVirtualItems: buildVirtualItems,
      getTotalSize: () =>
        Array.from({ length: count }, (_, index) => getItemSize(index)).reduce(
          (total, size) => total + size,
          0
        ),
      measureElement: () => undefined,
      scrollToIndex: (...args: unknown[]) => virtualizerMockState.scrollToIndex(...args),
      scrollToOffset: (...args: unknown[]) => virtualizerMockState.scrollToOffset(...args),
    };
  },
}));

vi.mock('react-hotkeys-hook', () => ({
  useHotkeys: (...args: unknown[]) => useHotkeysMock(...args),
}));

vi.mock('sonner', () => ({
  toast: Object.assign((...args: unknown[]) => toastMock(...args), {
    success: (...args: unknown[]) => toastSuccessMock(...args),
    warning: (...args: unknown[]) => toastWarningMock(...args),
    info: (...args: unknown[]) => toastWarningMock(...args),
    error: (...args: unknown[]) => toastErrorMock(...args),
    dismiss: (...args: unknown[]) => toastDismissMock(...args),
  }),
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mockIsMobile(),
}));

vi.mock('@/lib/hooks/useUserCurrency', () => ({
  useUserCurrency: () => ['RON'],
}));

vi.mock('@/lib/hooks/useUserInflationAdjusted', () => ({
  useUserInflationAdjusted: () => [false],
}));

vi.mock('@/lib/hooks/useEntityDetails', () => ({
  useEntityProfile: () => mockEntityProfileResult,
}));

vi.mock('@/hooks/useGeoJson', () => ({
  // A query that is fetching is also pending; one that has not started (the
  // server render) is pending without loading.
  useGeoJsonData: (mapViewType: 'UAT' | 'County') => {
    const result: { data: unknown; isLoading: boolean; isPending?: boolean; error: Error | null } =
      mapViewType === 'County' ? mockCountyGeoJsonData : mockGeoJsonData;
    return { ...result, isPending: result.isPending ?? result.isLoading };
  },
}));

vi.mock('@/hooks/useAdvancedMapAnalyticsSeriesData', () => ({
  useAdvancedMapAnalyticsSeriesData: () => mockSeriesDataResult,
}));

vi.mock('@/features/advanced-map-analytics/hooks/use-uploaded-map-dataset-payloads', () => ({
  useUploadedMapDatasetPayloads: () => mockUploadedDatasetPayloadsResult,
}));

vi.mock('@/hooks/useAdvancedMapAnalyticsBins', () => ({
  useAdvancedMapAnalyticsBins: (args: Readonly<Record<string, unknown>>) => {
    latestBinsHookArgs = args;
    return mockBinsResult;
  },
}));

/** Whether the table's colour-class filter lets every row through (off: it shows none, as most tests need). */
const tableFilterState = vi.hoisted(() => ({ passRows: false }));
vi.mock('@/hooks/useAdvancedMapAnalyticsTableBinsFilter', () => ({
  useAdvancedMapAnalyticsTableBinsFilter: ({ rows }: { rows: unknown[] }) => ({
    filteredRows: tableFilterState.passRows ? rows : [],
    binsFilterSections: [],
    hasActiveBinFilters: false,
  }),
}));

vi.mock('@/components/ssr/ClientOnly', () => ({
  ClientOnly: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/maps/InteractiveMap', () => ({
  InteractiveMap: ({
    onFeatureClick,
    onFeatureBoxSelect,
    getTooltipContent,
    ...rest
  }: {
    onFeatureClick: (properties: Record<string, unknown>, event?: unknown) => void;
    onFeatureBoxSelect?: (features: Record<string, unknown>[]) => void;
    getTooltipContent?: (args: {
      properties: Record<string, unknown>;
      heatmapData: unknown[];
      mapViewType: 'UAT' | 'County';
      filters: Record<string, unknown>;
    }) => string;
    countyBoundaryGeoJsonData?: unknown | null;
    onBackgroundClick?: () => void;
  }) => (
    <div
      data-testid="interactive-map"
      data-map-interaction-root="true"
      ref={() => {
        capturedGetTooltipContent = getTooltipContent;
        latestInteractiveMapProps = {
          getTooltipContent,
          onFeatureClick,
          onFeatureBoxSelect,
          ...rest,
        };
      }}
    >
      <button
        type="button"
        onClick={() =>
          onFeatureClick({
            natcode: '1001',
            name: 'Mapped UAT',
            county: 'Test county',
            cui: '12345678',
          })
        }
      >
        Map click with CUI
      </button>
      <button
        type="button"
        onClick={() =>
          onFeatureClick({
            natcode: '9999',
            name: 'Missing UAT',
            county: 'Test county',
          })
        }
      >
        Map click without CUI
      </button>
      <button
        type="button"
        onClick={() =>
          onFeatureClick({
            natcode: '2002',
            name: 'Second UAT',
            county: 'Alt county',
            cui: '87654321',
          })
        }
      >
        Map click second UAT
      </button>
      <button
        type="button"
        onClick={() =>
          onFeatureBoxSelect?.([
            {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
              cui: '12345678',
            },
            {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
              cui: '87654321',
            },
          ])
        }
      >
        Map command drag select UATs
      </button>
      <button type="button" onClick={() => rest.onBackgroundClick?.()}>
        Map click with no UAT
      </button>
    </div>
  ),
}));

vi.mock('@/components/ui/LoadingSpinner', () => ({
  LoadingSpinner: ({ text }: { text?: string }) => <div>{text ?? 'Loading...'}</div>,
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-series-panel', () => ({
  AdvancedMapAnalyticsSeriesPanel: (props: Record<string, unknown>) => {
    latestSeriesPanelProps = props;
    return <div>Series Panel</div>;
  },
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-value-filters-panel', () => ({
  AdvancedMapAnalyticsValueFiltersPanel: (props: Record<string, unknown>) => {
    latestValueFiltersPanelProps = props;
    return <div>Value Filters Panel</div>;
  },
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-bins-panel', () => ({
  AdvancedMapAnalyticsBinsPanel: (props: Record<string, unknown>) => {
    latestBinsPanelProps = props;
    return <div>Bins Panel</div>;
  },
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-series-editor-modal', () => ({
  AdvancedMapAnalyticsSeriesEditorModal: (props: Readonly<Record<string, unknown>>) => {
    latestSeriesEditorModalProps = props;
    return null;
  },
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-value-filter-editor-modal', () => ({
  AdvancedMapAnalyticsValueFilterEditorModal: () => null,
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-bins-modal', () => ({
  AdvancedMapAnalyticsBinsModal: (props: Readonly<Record<string, unknown>>) => {
    latestBinsModalProps = props;
    return null;
  },
}));

vi.mock('@/components/maps/advanced-map-analytics/advanced-map-analytics-warnings-modal', () => ({
  AdvancedMapAnalyticsWarningsModal: () => null,
}));

vi.mock('@/features/map-analysis/components/map-analysis-report', () => ({
  MapAnalysisReport: (props: MapAnalysisReportProps) => {
    latestReportProps = props;
    return <div data-testid="map-analysis-report">{props.authorControls}</div>;
  },
}));

vi.mock('./map-analytics-quick-actions', () => ({
  MapAnalyticsQuickActions: ({ hidden, hiddenOnMobile, className }: { hidden?: boolean; hiddenOnMobile?: boolean; className?: string }) => (
    <div
      data-testid="map-analytics-quick-actions"
      data-hidden={hidden ? 'true' : undefined}
      data-hidden-on-mobile={hiddenOnMobile ? 'true' : undefined}
      className={className}
    >
      Quick Actions
    </div>
  ),
}));

function createMapState(overrides?: Record<string, unknown>) {
  return AdvancedMapAnalyticsUrlStateSchema.parse({
    activeView: 'table',
    mapName: 'Public Map',
    ...overrides,
  });
}

describe('MapAnalyticsWorkspace mobile controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navigateMock.mockReset();
    mockRouterSearch = {};
    latestReportProps = undefined;
    useHotkeysMock.mockReset();
    toastIdSequence = 0;
    toastMock.mockReset();
    toastMock.mockImplementation(() => `toast-${++toastIdSequence}`);
    toastDismissMock.mockReset();
    toastSuccessMock.mockReset();
    toastWarningMock.mockReset();
    toastErrorMock.mockReset();
    clipboardWriteTextMock.mockReset();
    clipboardReadTextMock.mockReset();
    virtualizerMockState.visibleIndexes = undefined;
    virtualizerMockState.scrollToIndex.mockClear();
    virtualizerMockState.scrollToOffset.mockClear();
    capturedGetTooltipContent = undefined;
    latestInteractiveMapProps = undefined;
    latestSeriesPanelProps = undefined;
    latestSeriesEditorModalProps = undefined;
    latestValueFiltersPanelProps = undefined;
    latestBinsPanelProps = undefined;
    latestBinsModalProps = undefined;
    latestBinsHookArgs = undefined;
    window.localStorage.removeItem('maps-editor-panel');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: clipboardWriteTextMock,
        readText: clipboardReadTextMock,
      },
    });
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: null,
      isLoading: false,
      error: null,
    };
    mockCountyGeoJsonData = {
      data: null,
      isLoading: false,
      error: null,
    };
    mockSeriesDataResult = {
      valuesBySeriesId: new Map<string, Map<string, string | undefined>>(),
      mapValuesBySeriesId: new Map<string, Map<string, string | undefined>>(),
      domainsBySeriesId: new Map<string, { type: 'uat' } | { type: 'group'; groupWorkspaceId: string }>(),
      unitsBySeriesId: new Map<string, string | undefined>(),
      warnings: [],
      activeSeriesId: undefined,
      activeValues: undefined,
      isLoading: false,
      error: null,
    };
    mockUploadedDatasetPayloadsResult = {
      payloadsBySeriesId: new Map<string, Map<string, AdvancedMapDatasetJsonItem>>(),
      isLoading: false,
    };
    mockBinsResult = {
      binsEditorState: null,
      activeBinsPreset: undefined,
      modalBinsPreset: undefined,
      binsClassification: {
        groupsBySiruta: new Map<string, unknown>(),
        palette: [],
      },
      binsCanApply: false,
      combinedWarnings: [] as MapSeriesWarning[],
      toggleBinsPanelCollapsed: vi.fn(),
      addBinsPreset: vi.fn(),
      editBinsPreset: vi.fn(),
      deleteBinsPreset: vi.fn(),
      setActiveBinsPreset: vi.fn(),
      reorderBinsPresets: vi.fn(),
      applyBinsPreset: vi.fn(),
      closeBinsEditor: vi.fn(),
      activeNoDataConfig: undefined,
    };
    mockEntityProfileResult = {
      data: null,
      isLoading: false,
      error: null,
    };
  });

  it('shows top toggle and keeps full controls collapsed by default on mobile public view', async () => {
    mockIsMobile.mockReturnValue(true);
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState()}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    const toggleButton = screen.getByRole('button', { name: 'Show Map Controls' });
    expect(toggleButton).toBeInTheDocument();
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Series Panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-analytics-quick-actions')).toBeInTheDocument();
    const controlsContainer = screen.getByRole('complementary');
    expect(controlsContainer).toHaveClass('border-r');
  });

  it('renders analytics main view when activeView is analytics', async () => {
    mockIsMobile.mockReturnValue(false);
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'analytics' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await settleAnalysisView();
    expect(screen.getByTestId('map-analysis-report')).toBeInTheDocument();
    expect(screen.queryByTestId('interactive-map')).not.toBeInTheDocument();
  });

  it('shows analytics loading state when geojson-backed series are still loading', async () => {
    mockIsMobile.mockReturnValue(false);
    const geoJsonSeries = createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series');
    geoJsonSeries.enabled = true;
    mockGeoJsonData = {
      data: null,
      isLoading: true,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'analytics',
          series: [geoJsonSeries],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(screen.getByText('Loading analytics data...')).toBeInTheDocument();
    expect(screen.queryByTestId('map-analysis-report')).not.toBeInTheDocument();
  });

  it('shows the map as loading, not unavailable, before the boundaries query has started', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: undefined,
      isLoading: false,
      isPending: true,
      error: null,
    };

    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(screen.getByText('Loading advanced map analytics...')).toBeInTheDocument();
    expect(screen.queryByText('Map geometry is unavailable.')).not.toBeInTheDocument();
  });

  it('shows analytics error when geojson-backed series request fails', async () => {
    mockIsMobile.mockReturnValue(false);
    const geoJsonSeries = createDefaultAdvancedMapAnalyticsSeries('geojson-dataset-series');
    geoJsonSeries.enabled = true;
    mockGeoJsonData = {
      data: null,
      isLoading: false,
      error: new Error('GeoJSON analytics request failed'),
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'analytics',
          series: [geoJsonSeries],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(screen.getByText('GeoJSON analytics request failed')).toBeInTheDocument();
    expect(screen.queryByTestId('map-analysis-report')).not.toBeInTheDocument();
  });

  it('keeps table view behavior unchanged', async () => {
    mockIsMobile.mockReturnValue(false);
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'table' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(screen.getByText('No enabled series.')).toBeInTheDocument();
    expect(screen.queryByTestId('map-analysis-report')).not.toBeInTheDocument();
  });

  it('expands and collapses full controls from the top toggle on mobile', async () => {
    mockIsMobile.mockReturnValue(true);
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState()}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show Map Controls' }));

    const expandedButton = screen.getByRole('button', { name: 'Hide Map Controls' });
    expect(expandedButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Series Panel')).toBeInTheDocument();
    expect(screen.getByText('Value Filters Panel')).toBeInTheDocument();
    expect(screen.getByText('Bins Panel')).toBeInTheDocument();

    fireEvent.click(expandedButton);
    expect(screen.getByRole('button', { name: 'Show Map Controls' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('on a phone, folds an owner’s controls above the map and opens them in place, never over it', async () => {
    mockIsMobile.mockReturnValue(true);
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState()}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
        bar={<div data-testid="editor-bar" />}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(screen.queryByText('Series Panel')).not.toBeInTheDocument();
    expect(screen.getByTestId('editor-bar')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show Map Controls' }));
    expect(screen.getByText('Series Panel')).toBeInTheDocument();
    // The public page's overlay is `absolute` with a scrim; the editor's panel stays in the page's flow.
    expect(screen.getByRole('complementary')).not.toHaveClass('absolute');

    fireEvent.click(screen.getByRole('button', { name: 'Hide Map Controls' }));
    expect(screen.queryByText('Series Panel')).not.toBeInTheDocument();
  });

  it('does not show top-level toggle on desktop and renders controls directly', async () => {
    mockIsMobile.mockReturnValue(false);
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState()}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(screen.queryByRole('button', { name: 'Show Map Controls' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide Map Controls' })).not.toBeInTheDocument();
    expect(screen.getByText('Series Panel')).toBeInTheDocument();
    expect(screen.getByText('Value Filters Panel')).toBeInTheDocument();
    expect(screen.getByText('Bins Panel')).toBeInTheDocument();
    expect(screen.getByTestId('map-analytics-quick-actions')).toBeInTheDocument();
  });

  it('puts the bar above the panel and the map, outside both', async () => {
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    const { container } = render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState()}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
        bar={<div data-testid="editor-bar" />}
      />
    );

    const bar = screen.getByTestId('editor-bar');
    expect(container.firstElementChild?.firstElementChild).toBe(bar);
    // The row after it holds the panel and the map.
    const row = bar.nextElementSibling;
    expect(row?.querySelector('aside')).not.toBeNull();
    expect(row?.querySelector('main')).not.toBeNull();
    expect(bar.closest('aside')).toBeNull();
  });

  it('creates a manual group by clicking UATs while create group mode is active', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({ activeView: 'map' });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBe(latestState.groupWorkspaces[0]?.id);
      expect(latestState.groupWorkspaces).toHaveLength(1);
      expect(latestState.groupWorkspaces[0]?.groups).toHaveLength(1);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001']);
    });
  });

  it('removes an active manual group UAT when clicking it again in create mode', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({ activeView: 'map' });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    const mapClickButton = await screen.findByRole('button', { name: 'Map click with CUI' });
    fireEvent.click(mapClickButton);

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001']);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Map click with CUI' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups).toHaveLength(0);
    });
    expect(toastSuccessMock).toHaveBeenLastCalledWith('Removed UAT and deleted the empty group.');
    // A map click is a plain toggle: no undo notice.
    expect(toastMock).not.toHaveBeenCalled();
  });

  it('adds UATs from command-drag selection while create group mode is active', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({ activeView: 'map' });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    expect(screen.getByText('Click UATs on the map to add them to “Groups 1”. Command-drag adds many at once.')).toBeInTheDocument();
    expect(latestInteractiveMapProps?.onFeatureBoxSelect).toBeTypeOf('function');

    fireEvent.click(await screen.findByRole('button', { name: 'Map command drag select UATs' }));

    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBe(latestState.groupWorkspaces[0]?.id);
      expect(latestState.groupWorkspaces[0]?.groups).toHaveLength(1);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberOrder).toEqual(['1001', '2002']);
    });
    expect(latestState.groupWorkspaces[0]?.groups[0]?.label).toBe('Group 2');
    expect(toastSuccessMock).toHaveBeenLastCalledWith('Added 2 UATs to group.');
  });

  it('shows manual group colors and selected group contour while create mode is active', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { natcode: '1001', name: 'Mapped UAT' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
            },
          },
          {
            type: 'Feature',
            properties: { natcode: '2002', name: 'Second UAT' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[1, 0], [2, 0], [2, 0.5], [2, 1], [1, 1], [1, 0]]],
            },
          },
          {
            type: 'Feature',
            properties: { natcode: '9999', name: 'Third UAT' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[2, 0], [3, 0], [3, 1], [2, 1], [2, 0]]],
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({ activeView: 'map' });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001']);
    });

    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click second UAT' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups).toHaveLength(2);
      expect(latestState.groupWorkspaces[0]?.groups[1]?.memberSirutaCodes).toEqual(['2002']);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Map click without CUI' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups).toHaveLength(2);
      expect(latestInteractiveMapProps?.alwaysResolveFeatureStyle).toBe(true);
      expect(latestInteractiveMapProps?.groupingBoundaryGeoJsonData).toBeNull();
      const selectedBoundaryGeoJsonData =
        latestInteractiveMapProps?.selectedGroupingBoundaryGeoJsonData as
          | { type?: string; features?: Array<{ geometry?: { type?: string; coordinates?: unknown[] } }> }
          | undefined;
      expect(selectedBoundaryGeoJsonData?.type).toBe('FeatureCollection');
      expect(selectedBoundaryGeoJsonData?.features).toHaveLength(1);
      expect(selectedBoundaryGeoJsonData?.features?.[0]?.geometry?.type).toBe('MultiLineString');
      expect(selectedBoundaryGeoJsonData?.features?.[0]?.geometry?.coordinates).toHaveLength(6);
    });

    const getFeatureStyle = latestInteractiveMapProps?.getFeatureStyle;
    if (typeof getFeatureStyle !== 'function') {
      throw new Error('InteractiveMap did not receive getFeatureStyle');
    }

    const firstGroupStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '1001' }, geometry: null },
      new Map()
    );
    const activeGroupStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '2002' }, geometry: null },
      new Map()
    );
    const ungroupedStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '3003' }, geometry: null },
      new Map()
    );

    expect(firstGroupStyle.fillColor).toBe('#e5e7eb');
    expect(firstGroupStyle.fillOpacity).toBe(0.14);
    expect(activeGroupStyle.fillColor).toBe('#059669');
    expect(activeGroupStyle.fillOpacity).toBe(0.82);
    expect(activeGroupStyle.weight).toBe(0.25);
    expect(activeGroupStyle.opacity).toBe(0.12);
    expect(ungroupedStyle.fillColor).toBe('#e5e7eb');
    expect(ungroupedStyle.fillOpacity).toBe(0.14);
  });

  it('renames manual groups and removes members from the group list', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({ activeView: 'map' });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open group menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    const groupNameInput = await screen.findByLabelText('Group name');
    fireEvent.change(groupNameInput, {
      target: { value: 'Central cluster' },
    });
    fireEvent.blur(groupNameInput);

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.label).toBe('Central cluster');
    });

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open group menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add UATs to this group' }));
    fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));
    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.label).toBe('Central cluster');
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
    });

    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Open UAT menu' })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove from group' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['2002']);
    });

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open group menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete group' }));
    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups).toHaveLength(0);
    });
  });

  it('keeps groups that were already empty when map clicks move UATs into another group', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(createWorkspaceWithEmptyGroups());

    await startAddingUatsToGroupByIndex(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Map click second UAT' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.label)).toEqual([
        'Alpha cluster',
        'Beta cluster',
        'Gamma cluster',
      ]);
    });
    expect(getState().groupWorkspaces[0]?.groups[1]).toMatchObject({
      id: 'grp_beta',
      label: 'Beta cluster',
      memberSirutaCodes: [],
    });
    expect(getState().groupWorkspaces[0]?.groups[2]?.memberSirutaCodes).toEqual(['2002']);

    fireEvent.click(screen.getByRole('button', { name: 'Map click with CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.label)).toEqual([
        'Beta cluster',
        'Gamma cluster',
      ]);
    });
    expect(getState().groupWorkspaces[0]?.groups[0]).toMatchObject({
      id: 'grp_beta',
      label: 'Beta cluster',
      memberSirutaCodes: [],
    });
    expect(getState().groupWorkspaces[0]?.groups[1]?.memberSirutaCodes).toEqual(['2002', '1001']);
    expect(AdvancedMapAnalyticsUrlStateSchema.safeParse(getState()).success).toBe(true);
  });

  it('keeps groups that were already empty when a box selection moves UATs into another group', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(createWorkspaceWithEmptyGroups());

    await startAddingUatsToGroupByIndex(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Map command drag select UATs' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.label)).toEqual([
        'Beta cluster',
        'Gamma cluster',
      ]);
    });
    expect(getState().groupWorkspaces[0]?.groups[0]).toMatchObject({
      id: 'grp_beta',
      label: 'Beta cluster',
      memberSirutaCodes: [],
    });
    expect(getState().groupWorkspaces[0]?.groups[1]?.memberSirutaCodes).toEqual(['1001', '2002']);
    expect(AdvancedMapAnalyticsUrlStateSchema.safeParse(getState()).success).toBe(true);
  });

  it('activates the existing group instead of duplicating it when its only UAT is picked again', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));
    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001']);
    });
    const existingGroup = getState().groupWorkspaces[0]?.groups[0];

    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups).toEqual([existingGroup]);
    });
    expect(AdvancedMapAnalyticsUrlStateSchema.safeParse(getState()).success).toBe(true);
    expect(toastSuccessMock).toHaveBeenLastCalledWith('Selected UATs are already in group.');

    fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups).toHaveLength(1);
      expect(getState().groupWorkspaces[0]?.groups[0]?.label).toBe(existingGroup?.label);
      expect(getState().groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
    });
  });

  it('activates the existing group instead of duplicating it when a box selection matches its UATs', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map command drag select UATs' }));
    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
    });
    const existingGroup = getState().groupWorkspaces[0]?.groups[0];

    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map command drag select UATs' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups).toEqual([existingGroup]);
    });
    expect(AdvancedMapAnalyticsUrlStateSchema.safeParse(getState()).success).toBe(true);
    expect(toastSuccessMock).toHaveBeenLastCalledWith('Selected UATs are already in group.');
  });

  it('keeps a cleared group name empty while typing and restores it when left empty', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(
      createMapState({
        activeView: 'map',
        groupWorkspaces: [
          {
            id: 'manual-map-groups',
            key: 'manual',
            label: 'Manual groups',
            groups: [{ id: 'grp_alpha', label: 'Alpha cluster', memberSirutaCodes: ['1001'] }],
          },
        ],
      })
    );
    const getGroupLabel = () => getState().groupWorkspaces[0]?.groups[0]?.label;
    const startRename = async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Open group menu' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
      return screen.getByLabelText('Group name');
    };

    await openFirstGroupWorkspaceConfig();

    let groupNameInput = await startRename();
    fireEvent.change(groupNameInput, { target: { value: 'Central' } });
    fireEvent.change(groupNameInput, { target: { value: '' } });
    expect(groupNameInput).toHaveValue('');
    expect(getGroupLabel()).toBe('Alpha cluster');
    fireEvent.blur(groupNameInput);
    expect(groupNameInput).toHaveValue('Alpha cluster');
    expect(getGroupLabel()).toBe('Alpha cluster');

    groupNameInput = await startRename();
    fireEvent.change(groupNameInput, { target: { value: '   ' } });
    fireEvent.blur(groupNameInput);
    expect(groupNameInput).toHaveValue('Alpha cluster');
    expect(getGroupLabel()).toBe('Alpha cluster');

    groupNameInput = await startRename();
    fireEvent.change(groupNameInput, { target: { value: '' } });
    fireEvent.change(groupNameInput, { target: { value: 'Central cluster' } });
    act(() => {
      groupNameInput.focus();
    });
    fireEvent.keyDown(groupNameInput, { key: 'Enter' });

    await waitFor(() => {
      expect(getGroupLabel()).toBe('Central cluster');
    });
    expect(groupNameInput).toHaveValue('Central cluster');
    expect(getGroupLabel()).not.toBe('grp_alpha');
  });

  it('activates an imported group instead of replacing it when its only UAT is picked again', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(
      createMapState({
        activeView: 'map',
        groupWorkspaces: [
          {
            id: 'manual-map-groups',
            key: 'manual',
            label: 'Manual groups',
            groups: [
              {
                id: 'grp_0a1b2c3d',
                label: 'North',
                memberSirutaCodes: ['1001'],
                memberOrder: ['1001'],
                primarySirutaCode: '1001',
              },
            ],
          },
        ],
      })
    );
    const importedGroup = getState().groupWorkspaces[0]?.groups[0];

    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups).toEqual([importedGroup]);
    });
    expect(toastSuccessMock).toHaveBeenLastCalledWith('Selected UATs are already in group.');

    fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups).toHaveLength(1);
      expect(getState().groupWorkspaces[0]?.groups[0]?.label).toBe('North');
      expect(getState().groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
    });
  });

  it('activates an imported group when a box selection matches its UATs in another order', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(
      createMapState({
        activeView: 'map',
        groupWorkspaces: [
          {
            id: 'manual-map-groups',
            key: 'manual',
            label: 'Manual groups',
            groups: [{ id: 'cluster_north', label: 'North', memberSirutaCodes: ['2002', '1001'] }],
          },
        ],
      })
    );
    const importedGroup = getState().groupWorkspaces[0]?.groups[0];

    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map command drag select UATs' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups).toEqual([importedGroup]);
    });
    expect(toastSuccessMock).toHaveBeenLastCalledWith('Selected UATs are already in group.');
  });

  it('shows an empty group name field with a placeholder for a group without a stored name', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };
    const { getState } = await renderEditableWorkspace(
      createMapState({
        activeView: 'map',
        groupWorkspaces: [
          {
            id: 'manual-map-groups',
            key: 'manual',
            label: 'Manual groups',
            groups: [{ id: 'grp_0a1b2c3d', memberSirutaCodes: ['1001'] }],
          },
        ],
      })
    );
    const getGroupLabel = () => getState().groupWorkspaces[0]?.groups[0]?.label;
    const startRename = async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Open group menu' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
      return screen.getByLabelText('Group name');
    };

    await openFirstGroupWorkspaceConfig();
    expect(screen.getByLabelText('Group name')).toHaveValue('');
    expect(screen.getByLabelText('Group name')).toHaveAttribute('placeholder', 'Group name');

    let groupNameInput = await startRename();
    expect(groupNameInput).toHaveValue('');
    fireEvent.change(groupNameInput, { target: { value: 'North' } });
    fireEvent.change(groupNameInput, { target: { value: ' ' } });
    fireEvent.blur(groupNameInput);
    expect(groupNameInput).toHaveValue('');
    expect(getGroupLabel()).toBeUndefined();

    groupNameInput = await startRename();
    fireEvent.change(groupNameInput, { target: { value: 'North' } });
    act(() => {
      groupNameInput.focus();
    });
    fireEvent.keyDown(groupNameInput, { key: 'Enter' });

    await waitFor(() => {
      expect(getGroupLabel()).toBe('North');
    });
    expect(groupNameInput).toHaveValue('North');
  });

  it('filters group items by group name, UAT name, CUI, and SIRUTA', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Teiuș',
              county: 'Test county',
              cui: '12345678',
            },
            geometry: null,
          },
          {
            type: 'Feature',
            properties: {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
              cui: '87654321',
            },
            geometry: null,
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({
      activeView: 'map',
      groupWorkspaces: [
        {
          id: 'manual-map-groups',
          key: 'manual',
          label: 'Manual groups',
          groups: [
            {
              id: 'grp_alpha',
              label: 'Alpha cluster',
              memberSirutaCodes: ['1001'],
            },
            {
              id: 'grp_beta',
              label: 'Beta cluster',
              memberSirutaCodes: ['2002'],
            },
          ],
        },
      ],
    });

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await openFirstGroupWorkspaceConfig();
    const searchInput = screen.getByRole('searchbox', { name: 'Search groups' });

    fireEvent.change(searchInput, { target: { value: '87654321' } });
    expect(screen.queryByDisplayValue('Alpha cluster')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Beta cluster')).toBeInTheDocument();
    expect(screen.getByText('Second UAT')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '1001' } });
    expect(screen.getByDisplayValue('Alpha cluster')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Beta cluster')).not.toBeInTheDocument();
    expect(screen.getByText('Teiuș')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'teius' } });
    expect(screen.getByDisplayValue('Alpha cluster')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Beta cluster')).not.toBeInTheDocument();
    expect(screen.getByText('Teiuș')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'beta' } });
    expect(screen.queryByDisplayValue('Alpha cluster')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Beta cluster')).toBeInTheDocument();
  });

  it('focuses the matching group item from map UAT clicks while workspace config is open', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
              cui: '12345678',
            },
            geometry: null,
          },
          {
            type: 'Feature',
            properties: {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
              cui: '87654321',
            },
            geometry: null,
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const scrollIntoViewMock = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoViewMock,
    });

    try {
      const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
      const initialState = createMapState({
        activeView: 'map',
        groupWorkspaces: [
          {
            id: 'manual-map-groups',
            key: 'manual',
            label: 'Manual groups',
            groups: [
              {
                id: 'grp_alpha',
                label: 'Alpha cluster',
                memberSirutaCodes: ['1001'],
              },
              {
                id: 'grp_beta',
                label: 'Beta cluster',
                memberSirutaCodes: ['2002'],
              },
            ],
          },
        ],
      });
      let latestState = initialState;

      function Harness() {
        const [state, setState] = useState(initialState);
        latestState = state;
        return (
          <MapAnalyticsWorkspace
            mode="owner"
            mapState={state}
            setMapState={(updater) => {
              setState((previousState) => {
                const nextState =
                  typeof updater === 'function' ? updater(previousState) : updater;
                latestState = nextState;
                return nextState;
              });
            }}
            capabilities={{ readOnly: false }}
            mobileControlsDefaultCollapsed={true}
          />
        );
      }

      render(<Harness />);

      await openFirstGroupWorkspaceConfig();
      const searchInput = screen.getByRole('searchbox', { name: 'Search groups' });
      fireEvent.change(searchInput, { target: { value: 'alpha' } });
      expect(screen.queryByDisplayValue('Beta cluster')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));

      await waitFor(() => {
        expect(screen.getByRole('searchbox', { name: 'Search groups' })).toHaveValue('');
      });

      const betaGroupInput = screen.getByDisplayValue('Beta cluster');
      const betaGroupCard = betaGroupInput.closest('[role="button"]') as HTMLElement;
      await waitFor(() => {
        expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups');
        expect(betaGroupCard).toHaveAttribute('aria-pressed', 'true');
        expect(scrollIntoViewMock).toHaveBeenCalled();
      });

      scrollIntoViewMock.mockClear();
      fireEvent.change(screen.getByRole('searchbox', { name: 'Search groups' }), {
        target: { value: 'alpha' },
      });

      expect(screen.getByDisplayValue('Alpha cluster')).toBeInTheDocument();
      expect(screen.queryByDisplayValue('Beta cluster')).not.toBeInTheDocument();
      expect(scrollIntoViewMock).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        writable: true,
        value: originalScrollIntoView,
      });
    }
  });

  it('keeps map UAT focus requests until virtualized group cards mount', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
              cui: '12345678',
            },
            geometry: null,
          },
          {
            type: 'Feature',
            properties: {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
              cui: '87654321',
            },
            geometry: null,
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    virtualizerMockState.visibleIndexes = new Set([0]);
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const scrollIntoViewMock = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoViewMock,
    });

    try {
      const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
      const initialState = createMapState({
        activeView: 'map',
        groupWorkspaces: [
          {
            id: 'manual-map-groups',
            key: 'manual',
            label: 'Manual groups',
            groups: [
              {
                id: 'grp_alpha',
                label: 'Alpha cluster',
                memberSirutaCodes: ['1001'],
              },
              {
                id: 'grp_beta',
                label: 'Beta cluster',
                memberSirutaCodes: ['2002'],
              },
            ],
          },
        ],
      });
      let latestState = initialState;

      function Harness() {
        const [state, setState] = useState(initialState);
        latestState = state;
        return (
          <MapAnalyticsWorkspace
            mode="owner"
            mapState={state}
            setMapState={(updater) => {
              setState((previousState) => {
                const nextState =
                  typeof updater === 'function' ? updater(previousState) : updater;
                latestState = nextState;
                return nextState;
              });
            }}
            capabilities={{ readOnly: false }}
            mobileControlsDefaultCollapsed={true}
          />
        );
      }

      const view = render(<Harness />);

      await openFirstGroupWorkspaceConfig();
      expect(screen.getByDisplayValue('Alpha cluster')).toBeInTheDocument();
      expect(screen.queryByDisplayValue('Beta cluster')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));

      await waitFor(() => {
        expect(virtualizerMockState.scrollToIndex).toHaveBeenCalledWith(1, { align: 'center' });
        expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups');
      });
      expect(scrollIntoViewMock).not.toHaveBeenCalled();

      await act(async () => {
        await new Promise((resolve) => window.setTimeout(resolve, 80));
      });
      expect(scrollIntoViewMock).not.toHaveBeenCalled();

      virtualizerMockState.visibleIndexes = new Set([1]);
      view.rerender(<Harness />);

      const betaGroupInput = await screen.findByDisplayValue('Beta cluster');
      const betaGroupCard = betaGroupInput.closest('[role="button"]') as HTMLElement;
      await waitFor(() => {
        expect(betaGroupCard).toHaveAttribute('aria-pressed', 'true');
        expect(scrollIntoViewMock).toHaveBeenCalled();
      });
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        writable: true,
        value: originalScrollIntoView,
      });
    }
  });

  it('centers the map when selecting a group item from the workspace panel', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
              cui: '12345678',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [24, 46],
                  [25, 46],
                  [25, 47],
                  [24, 47],
                  [24, 46],
                ],
              ],
            },
          },
          {
            type: 'Feature',
            properties: {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
              cui: '87654321',
            },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [26, 48],
                  [27, 48],
                  [27, 49],
                  [26, 49],
                  [26, 48],
                ],
              ],
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const onMapViewportChange = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({
      activeView: 'map',
      mapZoom: 7.7,
      groupWorkspaces: [
        {
          id: 'manual-map-groups',
          key: 'manual',
          label: 'Manual groups',
          groups: [
            {
              id: 'grp_alpha',
              label: 'Alpha cluster',
              memberSirutaCodes: ['1001', '2002'],
            },
          ],
        },
      ],
    });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
          onMapViewportChange={onMapViewportChange}
        />
      );
    }

    render(<Harness />);
    await openFirstGroupWorkspaceConfig();

    fireEvent.click(screen.getByDisplayValue('Alpha cluster').closest('[role="button"]') as HTMLElement);

    await waitFor(() => {
      expect(onMapViewportChange).toHaveBeenCalledWith({
        mapCenter: [47.5, 25.5],
        mapZoom: 10,
      });
      expect(latestInteractiveMapProps?.center).toEqual([47.5, 25.5]);
      expect(latestInteractiveMapProps?.zoom).toBe(10);
    });

    const handleViewChange = latestInteractiveMapProps?.onViewChange as
      | ((center: [number, number], zoom: number) => void)
      | undefined;
    handleViewChange?.([40, 20], 8);
    onMapViewportChange.mockClear();

    fireEvent.click(screen.getByDisplayValue('Alpha cluster').closest('[role="button"]') as HTMLElement);

    await waitFor(() => {
      expect(onMapViewportChange).toHaveBeenCalledWith({
        mapCenter: [47.5, 25.5],
        mapZoom: 10,
      });
      expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups');
    });
  });

  it('updates manual group member order and primary member', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({ activeView: 'map' });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberOrder).toEqual(['1001', '2002']);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.primarySirutaCode).toBe('1001');
    });

    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Open UAT menu' })[1]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move earlier' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberSirutaCodes).toEqual(['1001', '2002']);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.memberOrder).toEqual(['2002', '1001']);
      expect(latestState.groupWorkspaces[0]?.groups[0]?.primarySirutaCode).toBe('1001');
    });

    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Open UAT menu' })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Set primary' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces[0]?.groups[0]?.primarySirutaCode).toBe('2002');
    });
  });

  it('shows a workspace’s groups from its round mark and opens the workspace from its name', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({
      activeView: 'map',
      activeGroupWorkspaceId: undefined,
      groupWorkspaces: [
        {
          id: 'manual-map-groups',
          key: 'manual',
          label: 'Manual groups',
          groups: [
            {
              id: 'grp_manual',
              memberSirutaCodes: ['1001'],
            },
          ],
        },
        {
          id: 'manual-map-groups-2',
          key: 'manual-copy',
          label: 'Manual groups 2',
          groups: [],
        },
      ],
    });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    // The round mark shows a workspace's groups on the map, or hides them; the name opens the workspace.
    fireEvent.click(screen.getByRole('button', { name: 'Show the groups “Manual groups” on the map' }));

    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups');
    });
    expect(screen.getByRole('button', { name: 'Hide the groups “Manual groups”' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Open workspace menu' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide the groups “Manual groups”' }));

    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBeUndefined();
    });
    expect(screen.queryByRole('button', { name: 'Open workspace menu' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Manual groups', { selector: 'span' }).closest('button') as HTMLElement);
    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups');
    });
    expect(screen.getByRole('button', { name: 'Open workspace menu' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'Show the groups “Manual groups 2” on the map' }));

    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups-2');
    });
    expect(screen.queryByRole('button', { name: 'Open workspace menu' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide the groups “Manual groups 2”' }));

    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBeUndefined();
    });

    fireEvent.click(screen.getByText('Manual groups 2', { selector: 'span' }).closest('button') as HTMLElement);
    await waitFor(() => {
      expect(latestState.activeGroupWorkspaceId).toBe('manual-map-groups-2');
    });
    expect(screen.getByRole('button', { name: 'Open workspace menu' })).toBeInTheDocument();
  });

  it('imports a group workspace from CSV and makes it active', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
              cui: '12345678',
            },
          },
          {
            type: 'Feature',
            properties: {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
              cui: '87654321',
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    sourceSeries.id = 'source_series';
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({
      activeView: 'map',
      series: [sourceSeries],
      activeSeriesId: sourceSeries.id,
    });
    let latestState = initialState;

    function Harness() {
      const [state, setState] = useState(initialState);
      latestState = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => {
            setState((previousState) => {
              const nextState =
                typeof updater === 'function' ? updater(previousState) : updater;
              latestState = nextState;
              return nextState;
            });
          }}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
        />
      );
    }

    render(<Harness />);

    clickEmptyGroupWorkspaceAddButton();
    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Import workspace from CSV' }));
    fireEvent.change(screen.getByLabelText('Workspace name'), {
      target: { value: 'Imported workspace' },
    });
    fireEvent.change(screen.getByPlaceholderText(/siruta_code,group/), {
      target: {
        value: ['siruta_code,group,group_label,primary,order', '1001,g1,Group 1,true,1', '2002,g1,Group 1,false,2'].join('\n'),
      },
    });

    expect(await screen.findByText('1 group')).toBeInTheDocument();
    expect(screen.getByText('2 UATs assigned')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import workspace' }));

    await waitFor(() => {
      expect(latestState.groupWorkspaces).toHaveLength(2);
      expect(latestState.activeGroupWorkspaceId).toBe(latestState.groupWorkspaces[1]?.id);
      expect(latestState.series).toEqual([sourceSeries]);
    });
    expect(latestState.groupWorkspaces[1]).toMatchObject({
      label: 'Imported workspace',
      granularity: 'uat',
      groups: [
        {
          label: 'Group 1',
          primarySirutaCode: '1001',
          memberSirutaCodes: ['1001', '2002'],
          memberOrder: ['1001', '2002'],
        },
      ],
    });
    expect(screen.getByRole('button', { name: 'Open workspace menu' })).toBeInTheDocument();
  });

  it('blocks importing invalid group workspace CSV', async () => {
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const initialState = createMapState({
      activeView: 'map',
      groupWorkspaces: [
        {
          id: 'manual-map-groups',
          key: 'manual',
          label: 'Manual groups',
          groups: [],
        },
      ],
    });

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Import workspace from CSV' }));
    fireEvent.change(screen.getByPlaceholderText(/siruta_code,group/), {
      target: { value: ['siruta_code,group', '9999,Missing group'].join('\n') },
    });

    expect(await screen.findByText(/Unknown SIRUTA code 9999/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import workspace' })).toBeDisabled();
    expect(setMapState).not.toHaveBeenCalled();
  });

  it('loads a dropped CSV file anywhere over the import dialog', async () => {
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {
              natcode: '1001',
              name: 'Mapped UAT',
              county: 'Test county',
            },
          },
          {
            type: 'Feature',
            properties: {
              natcode: '2002',
              name: 'Second UAT',
              county: 'Alt county',
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({
          activeView: 'map',
          groupWorkspaces: [
            {
              id: 'manual-map-groups',
              key: 'manual',
              label: 'Manual groups',
              groups: [],
            },
          ],
        })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Import workspace from CSV' }));

    const file = new File(
      [
        [
          'siruta_code,group,group_label,primary,order',
          '1001,g1,Group 1,true,1',
          '2002,g1,Group 1,false,2',
        ].join('\n'),
      ],
      'balanced-hybrid.csv',
      { type: 'text/csv' }
    );
    const dataTransfer = {
      types: ['Files'],
      files: [file],
      dropEffect: 'none',
    };
    const dialog = screen.getByRole('dialog');

    fireEvent.dragEnter(dialog, { dataTransfer });
    expect(screen.getByText('Drop CSV file to import')).toBeInTheDocument();
    fireEvent.drop(dialog, { dataTransfer });

    expect(await screen.findByDisplayValue('Balanced Hybrid')).toBeInTheDocument();
    expect(await screen.findByText('1 group')).toBeInTheDocument();
    expect(screen.getByText('2 UATs assigned')).toBeInTheDocument();
  });

  it('does not expose group workspace import in read-only mode', async () => {
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    // Read-only: Places has no „+”.
    expect(screen.getByRole('button', { name: /^Places/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add UAT groups' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Import workspace from CSV' })).not.toBeInTheDocument();
  });

  it('shows GeoJSON source link at the bottom of the sidebar', async () => {
    mockIsMobile.mockReturnValue(true);
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState()}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    const sourceLink = screen.getByTestId('map-geojson-source-link');
    expect(sourceLink).toHaveAttribute(
      'href',
      'https://geo-spatial.org?utm_source=transparenta.eu'
    );
    expect(sourceLink).toHaveTextContent('geo-spatial.org');
  });

  it('opens a clicked place’s page in a new tab, in the reader’s language, where a map has no details panel (M-row)', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    render(<MapAnalyticsWorkspace mode="public" layout="preview" mapState={createMapState({ activeView: 'map' })} setMapState={vi.fn()} capabilities={{ readOnly: true }} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    expect(open).toHaveBeenCalledWith('/entities/12345678?lang=en', '_blank', 'noopener');
    expect(navigateMock).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('opens the public UAT details panel on map click instead of navigating away', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    mockEntityProfileResult = {
      data: {
        leader_name: 'Jane Mayor',
        leader_title: 'Primar',
        address_raw: 'Piața Unirii 1',
        address_locality: 'Mapped UAT',
        official_email: 'contact@example.ro',
        phone_primary: '+40 123 456 789',
        website_url: 'https://example.ro',
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    expect(screen.getByTestId('map-analytics-quick-actions')).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
    const detailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(detailsPanel).toBeInTheDocument();
    expect(within(detailsPanel).getByRole('heading', { name: /^Mapped UAT/ })).toBeInTheDocument();
    expect(within(detailsPanel).getByText(/Jane Mayor/)).toBeInTheDocument();
    // The tests read in English: the UAT page keeps the language.
    expect(within(detailsPanel).getByRole('link', { name: /^Open the UAT page/ })).toHaveAttribute(
      'href',
      '/entities/12345678?lang=en'
    );
  });

  it('renders uploaded dataset payloads in the selected UAT details panel', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const textSeries = createUploadedMapDatasetSeries(
      { title: 'Notes', description: null, unit: 'RON' },
      {
        source: 'owner',
        datasetId: '11111111-1111-4111-8111-111111111111',
      },
      { id: 'series_text', label: 'Notes' }
    );
    const linkSeries = createUploadedMapDatasetSeries(
      { title: 'Documents', description: null, unit: 'RON' },
      {
        source: 'public',
        datasetPublicId: '22222222-2222-4222-8222-222222222222',
      },
      { id: 'series_link', label: 'Documents' }
    );
    const markdownSeries = createUploadedMapDatasetSeries(
      { title: 'Summary', description: null, unit: 'RON' },
      {
        source: 'owner',
        datasetId: '33333333-3333-4333-8333-333333333333',
      },
      { id: 'series_markdown', label: 'Summary' }
    );

    mockSeriesDataResult = {
      valuesBySeriesId: new Map<string, Map<string, string | undefined>>([
        [textSeries.id, new Map([['1001', '120']])],
        [linkSeries.id, new Map([['1001', '220']])],
        [markdownSeries.id, new Map([['1001', '320']])],
      ]),
      mapValuesBySeriesId: new Map<string, Map<string, string | undefined>>([
        [textSeries.id, new Map([['1001', '120']])],
        [linkSeries.id, new Map([['1001', '220']])],
        [markdownSeries.id, new Map([['1001', '320']])],
      ]),
      domainsBySeriesId: new Map([
        [textSeries.id, { type: 'uat' }],
        [linkSeries.id, { type: 'uat' }],
        [markdownSeries.id, { type: 'uat' }],
      ]),
      unitsBySeriesId: new Map<string, string | undefined>([
        [textSeries.id, 'RON'],
        [linkSeries.id, 'RON'],
        [markdownSeries.id, 'RON'],
      ]),
      warnings: [],
      activeSeriesId: textSeries.id,
      activeValues: new Map([['1001', '120']]),
      isLoading: false,
      error: null,
    };
    mockUploadedDatasetPayloadsResult = {
      payloadsBySeriesId: new Map<string, Map<string, AdvancedMapDatasetJsonItem>>([
        [
          textSeries.id,
          new Map([
            [
              '1001',
              {
                type: 'text',
                value: {
                  text: 'Local budget note',
                },
              },
            ],
          ]),
        ],
        [
          linkSeries.id,
          new Map([
            [
              '1001',
              {
                type: 'link',
                value: {
                  url: 'https://example.com/report',
                  label: 'Open report',
                },
              },
            ],
          ]),
        ],
        [
          markdownSeries.id,
          new Map([
            [
              '1001',
              {
                type: 'markdown',
                value: {
                  markdown: '**Summary**\n\n- bullet item',
                },
              },
            ],
          ]),
        ],
      ]),
      isLoading: false,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'map',
          series: [textSeries, linkSeries, markdownSeries],
          activeSeriesId: textSeries.id,
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    const detailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(within(detailsPanel).getByText('Local budget note')).toBeInTheDocument();
    expect(within(detailsPanel).getByRole('link', { name: /Open report/i })).toHaveAttribute(
      'href',
      'https://example.com/report'
    );
    // The Markdown renderer loads with the first Markdown payload.
    expect(await within(detailsPanel).findByText('bullet item')).toBeInTheDocument();
    expect(within(detailsPanel).getAllByText('Summary').length).toBeGreaterThan(0);
  });

  it('closes the desktop details container when clicking outside it', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));
    expect(screen.getByTestId('map-entity-details-panel')).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    fireEvent.mouseUp(document.body);
    fireEvent.click(document.body);

    await waitFor(() => {
      expect(screen.queryByTestId('map-entity-details-panel')).not.toBeInTheDocument();
    });
  });

  it('updates the open details panel when a different UAT is selected', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));
    const initialDetailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(
      within(initialDetailsPanel).getByRole('heading', {
        name: /^Mapped UAT/,
      })
    ).toBeInTheDocument();

    const secondUatTrigger = screen.getByRole('button', { name: 'Map click second UAT' });
    fireEvent.pointerDown(secondUatTrigger);
    fireEvent.mouseUp(secondUatTrigger);
    fireEvent.click(secondUatTrigger);

    const detailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(detailsPanel).toBe(initialDetailsPanel);
    expect(within(detailsPanel).getByRole('heading', { name: /^Second UAT/ })).toBeInTheDocument();
    expect(within(detailsPanel).queryByRole('heading', { name: /^Mapped UAT/ })).not.toBeInTheDocument();
  });

  it('opens a fallback details panel when the clicked UAT has no mapped CUI', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click without CUI' }));

    expect(navigateMock).not.toHaveBeenCalled();
    const detailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(detailsPanel).toBeInTheDocument();
    expect(within(detailsPanel).getByRole('heading', { name: 'Missing UAT' })).toBeInTheDocument();
    expect(within(detailsPanel).queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders the entity CTA as a new-tab link', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    const entityLink = screen.getByRole('link', { name: /^Open the UAT page/ });
    expect(entityLink).toHaveAttribute('href', '/entities/12345678?lang=en');
    expect(entityLink).toHaveAttribute('target', '_blank');
    expect(entityLink).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(navigateMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    await waitFor(() => {
      expect(screen.queryByTestId('map-entity-details-panel')).not.toBeInTheDocument();
    });
  });

  it('renders the same details panel on phones, as a sheet without the quick actions under it', async () => {
    mockIsMobile.mockReturnValue(true);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    const detailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(detailsPanel).toHaveClass('fixed', 'max-h-[70dvh]');
    expect(within(detailsPanel).getByRole('heading', { name: /^Mapped UAT/ })).toBeInTheDocument();
    expect(screen.getByTestId('map-analytics-quick-actions')).toHaveAttribute('data-hidden-on-mobile', 'true');
  });

  it('passes the mobile pan lock mode to the public full map', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
      />
    );

    await screen.findByTestId('interactive-map');

    expect(latestInteractiveMapProps?.mobilePanMode).toBe(
      'pinch-zoom-until-unlocked'
    );
  });

  it('opens the same details panel on owner map click without navigating away', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    expect(screen.getByTestId('map-analytics-quick-actions')).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
    const detailsPanel = screen.getByTestId('map-entity-details-panel');
    expect(detailsPanel).toBeInTheDocument();
    expect(within(detailsPanel).getByRole('heading', { name: /^Mapped UAT/ })).toBeInTheDocument();
  });

  it('says only its own sentence when the profile fails, never the API’s message', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    mockEntityProfileResult = { data: null, isLoading: false, error: new Error('GraphQL error: upstream 502 at entities.profile') };
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    const panel = screen.getByTestId('map-entity-details-panel');
    expect(within(panel).getByText('Failed to load UAT profile details.')).toBeInTheDocument();
    expect(within(panel).queryByText(/GraphQL|upstream/)).not.toBeInTheDocument();
  });

  it('closes the details on a map click with no UAT under it, and keeps them for a click on another UAT', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));
    const second = screen.getByRole('button', { name: 'Map click second UAT' });
    // A pointer-down on the map is not „outside”: the map's own click decides.
    fireEvent.pointerDown(second);
    fireEvent.click(second);
    const panel = screen.getByTestId('map-entity-details-panel');
    expect(within(panel).getByRole('heading', { name: /^Second UAT/ })).toBeInTheDocument();

    const background = screen.getByRole('button', { name: 'Map click with no UAT' });
    fireEvent.pointerDown(background);
    expect(screen.getByTestId('map-entity-details-panel')).toBe(panel);
    fireEvent.click(background);
    await waitFor(() => expect(screen.queryByTestId('map-entity-details-panel')).not.toBeInTheDocument());
  });

  it('moves the map’s quick actions left of the open details on wide screens, instead of hiding them', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    expect(screen.getByTestId('map-analytics-quick-actions')).not.toHaveClass('lg:right-[376px]');

    fireEvent.click(await screen.findByRole('button', { name: 'Map click with CUI' }));

    const quickActions = screen.getByTestId('map-analytics-quick-actions');
    expect(quickActions).not.toHaveAttribute('data-hidden');
    expect(quickActions).toHaveClass('lg:right-[376px]');
  });

  it('names a new group set in the author’s language: „Grupuri 1” in Romanian', async () => {
    const { getState } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add UAT groups' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'New groups' }));
    // The tests' Lingui stand-in gives the source message; the catalogues give each language's.
    await waitFor(() => expect(getState().groupWorkspaces.map((workspace) => workspace.label)).toEqual(['Groups 1']));
    expect(catalogueText('ro', 'Groups {n}')?.replace('{n}', '1')).toBe('Grupuri 1');
    expect(catalogueText('en', 'Groups {n}')?.replace('{n}', '1')).toBe('Groups 1');
  });

  it('passes county boundary geojson data to map when boundaries are enabled', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    mockCountyGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: { id: 1 }, geometry: null }],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map', mapLayers: { countyBoundaries: true } })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps?.countyBoundaryGeoJsonData).toEqual(mockCountyGeoJsonData.data);
  });

  it.each(['groups', 'uploads'])('keeps geometry and configuration intact when %s prevent switching', async (kind) => {
    mockIsMobile.mockReturnValue(false);
    const state = createMapState(kind === 'groups' ? {
      groupWorkspaces: [{ id: 'manual', key: 'manual', groups: [{ id: 'g', memberSirutaCodes: ['1001'] }] }],
    } : { series: [{ id: 'uploaded', type: 'uploaded-map-dataset', datasetId: '11111111-1111-4111-8111-111111111111', label: 'Uploaded' }] });
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    render(<MapAnalyticsWorkspace mode="owner" mapState={state} setMapState={setMapState} capabilities={{ readOnly: false }} />);
    const boundaries = await screen.findByRole('group', { name: 'Show on' });
    setMapState.mockClear();
    fireEvent.click(within(boundaries).getByRole('button', { name: 'Counties' }));
    expect(setMapState).not.toHaveBeenCalled();
    expect(toastWarningMock).toHaveBeenCalledWith(expect.stringContaining('groups or uploaded'));
  });

  it('switches Places between UATs and counties; on counties the groups make way for one line and „+” is off', async () => {
    const { getState } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    const boundaries = screen.getByRole('group', { name: 'Show on' });
    expect(within(boundaries).getByRole('button', { name: 'UATs' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Add UAT groups' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Create groups' })).toBeInTheDocument();

    fireEvent.click(within(boundaries).getByRole('button', { name: 'Counties' }));

    await waitFor(() => expect(getState().mapViewType).toBe('County'));
    expect(within(boundaries).getByRole('button', { name: 'Counties' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Groups are made of UATs. Switch to UATs to see them.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create groups' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add UAT groups' })).toBeDisabled();
  });

  it('„Gata” in the create-mode line ends adding UATs', async () => {
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add UAT groups' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'New groups' }));
    expect(await screen.findByText(/Click UATs on the map to add them to/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All done' }));

    expect(screen.queryByText(/Click UATs on the map to add them to/)).not.toBeInTheDocument();
  });

  it('switching Places to counties ends adding UATs, so the map is never stuck in it', async () => {
    const { getState } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add UAT groups' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'New groups' }));
    expect(await screen.findByText(/Click UATs on the map to add them to/)).toBeInTheDocument();

    const boundaries = screen.getByRole('group', { name: 'Show on' });
    fireEvent.click(within(boundaries).getByRole('button', { name: 'Counties' }));
    await waitFor(() => expect(getState().mapViewType).toBe('County'));

    // Back on UATs, nothing is being added any more.
    fireEvent.click(within(boundaries).getByRole('button', { name: 'UATs' }));
    await waitFor(() => expect(getState().mapViewType).toBe('UAT'));
    expect(screen.queryByText(/Click UATs on the map to add them to/)).not.toBeInTheDocument();
  });

  it('switching Places to counties also lets go of a new empty group set, so the map’s series show again', async () => {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const { getState } = await renderEditableWorkspace(
      createMapState({ activeView: 'map', series: [series], activeSeriesId: series.id })
    );
    const shownSeriesIds = () => (latestSeriesPanelProps?.series as { id: string }[]).map((item) => item.id);
    expect(shownSeriesIds()).toEqual([series.id]);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add UAT groups' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'New groups' }));
    await waitFor(() => expect(getState().activeGroupWorkspaceId).toBeDefined());
    expect(shownSeriesIds()).toEqual([]);

    fireEvent.click(within(screen.getByRole('group', { name: 'Show on' })).getByRole('button', { name: 'Counties' }));

    await waitFor(() => expect(getState().mapViewType).toBe('County'));
    expect(getState().activeGroupWorkspaceId).toBeUndefined();
    expect(getState().activeSeriesId).toBe(series.id);
    expect(shownSeriesIds()).toEqual([series.id]);
  });

  it('lets the map, table or analysis column shrink beside the open panel, so the table scrolls inside it', async () => {
    await renderEditableWorkspace(createMapState({ activeView: 'table' }));

    expect(screen.getByRole('main')).toHaveClass('min-w-0');
  });

  it('keeps the floating quick actions on the map only, off the table’s and the analysis’ toolbars', async () => {
    const { updateFromOutside } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    expect(screen.getByTestId('map-analytics-quick-actions')).not.toHaveAttribute('data-hidden');

    updateFromOutside((previous) => ({ ...previous, activeView: 'table' }));
    expect(screen.getByTestId('map-analytics-quick-actions')).toHaveAttribute('data-hidden', 'true');

    updateFromOutside((previous) => ({ ...previous, activeView: 'analytics' }));
    expect(screen.getByTestId('map-analytics-quick-actions')).toHaveAttribute('data-hidden', 'true');
  });

  it('moves the focus with the fold: to „Panel” when folded, back to „Hide the panel” when reopened', async () => {
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));

    fireEvent.click(screen.getByRole('button', { name: 'Hide the panel' }));
    expect(within(screen.getByTestId('map-panel-folded-bar')).getByRole('button', { name: 'Panel' })).toHaveFocus();

    fireEvent.click(within(screen.getByTestId('map-panel-folded-bar')).getByRole('button', { name: 'Panel' }));
    expect(screen.getByRole('button', { name: 'Hide the panel' })).toHaveFocus();
  });

  it('does not take the focus when the page opens folded', async () => {
    window.localStorage.setItem('maps-editor-panel', 'folded');
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));

    expect(screen.getByTestId('map-panel-folded-bar')).toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });

  it('reads as the map’s recipe: the views, then Data series, Colours, Places and Filters, then one footer line', async () => {
    mockIsMobile.mockReturnValue(false);
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({ mapName: 'Budget map' })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
      />
    );

    const panel = screen.getByRole('complementary', { name: 'Map panel' });
    // The title, its pencil and the settings gear are in the editor's bar now.
    expect(within(panel).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Edit title and description' })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Map settings' })).not.toBeInTheDocument();
    expect(within(panel).queryByText(/configured/)).not.toBeInTheDocument();

    const inOrder = [
      within(panel).getByRole('group', { name: 'What the page shows' }),
      within(panel).getByText('Series Panel'),
      within(panel).getByText('Bins Panel'),
      within(panel).getByRole('button', { name: /^Places/ }),
      within(panel).getByText('Value Filters Panel'),
      within(panel).getByRole('button', { name: 'How we count the population' }),
    ];
    for (let index = 1; index < inOrder.length; index += 1) {
      expect(inOrder[index - 1].compareDocumentPosition(inOrder[index]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    const methodology = within(panel).getByRole('button', { name: 'How we count the population' });
    expect(methodology).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(methodology);
    expect(within(panel).getByRole('note')).toHaveTextContent(/Population methodology:/);
    expect(within(panel).getByTestId('map-geojson-source-link')).toHaveTextContent('geo-spatial.org');
  });

  it('folds the panel from 1024 px: „Panel” and the three views stay, and the browser remembers it', async () => {
    const { getState, unmount } = await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    const panel = screen.getByRole('complementary', { name: 'Map panel' });
    expect(panel).not.toHaveClass('lg:hidden');
    expect(screen.queryByTestId('map-panel-folded-bar')).not.toBeInTheDocument();

    const fold = screen.getByRole('button', { name: 'Hide the panel' });
    expect(fold).toHaveAttribute('aria-controls', panel.id);
    fireEvent.click(fold);

    expect(panel).toHaveClass('lg:hidden');
    const folded = screen.getByTestId('map-panel-folded-bar');
    const reopen = within(folded).getByRole('button', { name: 'Panel' });
    expect(reopen).toHaveAttribute('aria-expanded', 'false');
    expect(reopen).toHaveAttribute('aria-controls', panel.id);
    expect(window.localStorage.getItem('maps-editor-panel')).toBe('folded');

    fireEvent.click(within(folded).getByRole('button', { name: 'Table' }));
    await waitFor(() => expect(getState().activeView).toBe('table'));
    expect(within(screen.getByTestId('map-panel-folded-bar')).getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'true');

    unmount();
    await renderEditableWorkspace(createMapState({ activeView: 'map' }));
    expect(screen.getByRole('complementary', { name: 'Map panel' })).toHaveClass('lg:hidden');

    fireEvent.click(within(screen.getByTestId('map-panel-folded-bar')).getByRole('button', { name: 'Panel' }));
    expect(screen.getByRole('complementary', { name: 'Map panel' })).not.toHaveClass('lg:hidden');
    expect(screen.queryByTestId('map-panel-folded-bar')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('maps-editor-panel')).toBe('open');
  });

  it('gives the county outlines their toggle in the editor’s map layers', async () => {
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    const { getState } = await renderEditableWorkspace(createMapState({ activeView: 'map', mapLayers: { countyBoundaries: false } }));
    await screen.findByTestId('interactive-map');

    expect(latestInteractiveMapProps?.showCountyLines).toBe(false);
    const onShowCountyLinesChange = latestInteractiveMapProps?.onShowCountyLinesChange as (on: boolean) => void;
    act(() => onShowCountyLinesChange(true));
    expect(getState().mapLayers.countyBoundaries).toBe(true);
  });

  it('uses county geometry as the primary map when requested', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    mockCountyGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: { mnemonic: 'CJ', name: 'Cluj', countyCode: 127 }, geometry: null }],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map', mapViewType: 'County', mapLayers: { countyBoundaries: true } })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps?.mapViewType).toBe('County');
    expect(latestInteractiveMapProps?.geoJsonData).toMatchObject({ features: [{ properties: { mnemonic: 'CJ', natcode: 'CJ', name: 'Cluj', county: 'Cluj', countyCode: 127 } }] });
    expect(latestInteractiveMapProps?.countyBoundaryGeoJsonData).toBeNull();
  });

  it('passes null county boundary geojson data when boundaries are disabled', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    mockCountyGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: { id: 1 }, geometry: null }],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map', mapLayers: { countyBoundaries: false } })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps?.countyBoundaryGeoJsonData).toBeNull();
    // A read-only map has no county-outlines toggle.
    expect(latestInteractiveMapProps?.onShowCountyLinesChange).toBeUndefined();
  });

  it('keeps map view functional when county geojson request fails', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };
    mockCountyGeoJsonData = {
      data: null,
      isLoading: false,
      error: new Error('County boundary request failed'),
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({ activeView: 'map', mapLayers: { countyBoundaries: true } })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    expect(await screen.findByTestId('interactive-map')).toBeInTheDocument();
    expect(screen.queryByText('County boundary request failed')).not.toBeInTheDocument();
  });

  it('removes bins and group rows from tooltip HTML while keeping core content', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const activeSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    activeSeries.id = 'series_1';
    activeSeries.label = 'Data series 1';
    activeSeries.enabled = true;

    const activeValues = new Map<string, string | undefined>([['1001', '12345']]);
    const valuesBySeriesId = new Map<string, Map<string, string | undefined>>([
      [activeSeries.id, activeValues],
    ]);
    mockSeriesDataResult = {
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId: new Map([[activeSeries.id, { type: 'uat' }]]),
      unitsBySeriesId: new Map([[activeSeries.id, 'RON']]),
      warnings: [],
      activeSeriesId: activeSeries.id,
      activeValues,
      isLoading: false,
      error: null,
    };
    mockBinsResult = {
      ...mockBinsResult,
      binsCanApply: true,
      binsClassification: {
        groupsBySiruta: new Map([['1001', { label: 'Label 2', isNoData: false }]]),
        palette: [],
      },
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'map',
          series: [activeSeries],
          activeSeriesId: activeSeries.id,
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(capturedGetTooltipContent).toBeTypeOf('function');

    const tooltipHtml = capturedGetTooltipContent?.({
      properties: {
        natcode: '1001',
        name: 'Comuna Test',
        county: 'Harghita',
        natLevName: 'Comuna',
        cui: '12345678',
      },
      heatmapData: [],
      mapViewType: 'UAT',
      filters: {},
    });

    expect(tooltipHtml).toContain('CUI:');
    expect(tooltipHtml).toContain('Data series 1');
    expect(tooltipHtml).not.toContain('>Bins<');
    expect(tooltipHtml).not.toContain('>Group<');
  });

  it('uses group metadata as tooltip identity for grouped active series', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const groupedSeries = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
    if (groupedSeries.type !== 'map-grouped-value-series') {
      throw new Error('Unexpected series type in test setup');
    }
    groupedSeries.id = 'grouped_series';
    groupedSeries.label = 'Grouped value';
    groupedSeries.groupWorkspaceId = 'manual-map-groups';
    groupedSeries.sourceSeriesId = 'source_series';
    groupedSeries.enabled = true;

    const valuesBySeriesId = new Map<string, Map<string, string | undefined>>([
      [groupedSeries.id, new Map([['grp_1', "456"]])],
    ]);
    const mapValuesBySeriesId = new Map<string, Map<string, string | undefined>>([
      [groupedSeries.id, new Map([['1001', '456'], ['2002', '456']])],
    ]);
    mockSeriesDataResult = {
      valuesBySeriesId,
      mapValuesBySeriesId,
      domainsBySeriesId: new Map([[groupedSeries.id, { type: 'group', groupWorkspaceId: 'manual-map-groups' }]]),
      unitsBySeriesId: new Map([[groupedSeries.id, 'RON']]),
      warnings: [],
      activeSeriesId: groupedSeries.id,
      activeValues: mapValuesBySeriesId.get(groupedSeries.id),
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'map',
          series: [groupedSeries],
          activeSeriesId: groupedSeries.id,
          activeGroupWorkspaceId: 'manual-map-groups',
          groupWorkspaces: [
            {
              id: 'manual-map-groups',
              key: 'manual',
              label: 'Manual groups',
              groups: [
                {
                  id: 'grp_1',
                  label: 'Central cluster',
                  memberSirutaCodes: ['1001', '2002'],
                },
              ],
            },
          ],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(capturedGetTooltipContent).toBeTypeOf('function');

    const tooltipHtml = capturedGetTooltipContent?.({
      properties: {
        natcode: '1001',
        name: 'Comuna Test',
        county: 'Harghita',
        natLevName: 'Comuna',
        cui: '12345678',
      },
      heatmapData: [],
      mapViewType: 'UAT',
      filters: {},
    });

    expect(tooltipHtml).toContain('Central cluster');
    expect(tooltipHtml).toContain('Manual groups');
    expect(tooltipHtml).toContain('2 UATs');
    expect(tooltipHtml).toContain('Grouped value');
    expect(tooltipHtml).not.toContain('CUI:');
    expect(tooltipHtml).not.toContain('Harghita');
  });

  it('passes group render units and group-keyed heatmap data for an active group workspace', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { natcode: '1001', name: 'Mapped UAT' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
            },
          },
          {
            type: 'Feature',
            properties: { natcode: '2002', name: 'Second UAT' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]]],
            },
          },
          {
            type: 'Feature',
            properties: { natcode: '9999', name: 'Outside group' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[2, 0], [3, 0], [3, 1], [2, 1], [2, 0]]],
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };

    const activeSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    activeSeries.id = 'series_group_render';
    activeSeries.label = 'Source value';
    activeSeries.enabled = true;
    activeSeries.groupWorkspaceId = 'manual-map-groups';

    const activeValues = new Map<string, string | undefined>([
      ['1001', '10'],
      ['2002', '20'],
      ['9999', '5'],
    ]);
    const valuesBySeriesId = new Map([[activeSeries.id, activeValues]]);
    mockSeriesDataResult = {
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId: new Map([[activeSeries.id, { type: 'uat' }]]),
      unitsBySeriesId: new Map([[activeSeries.id, 'RON']]),
      warnings: [],
      activeSeriesId: activeSeries.id,
      activeValues,
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({
          activeView: 'map',
          series: [activeSeries],
          activeSeriesId: activeSeries.id,
          activeGroupWorkspaceId: 'manual-map-groups',
          groupWorkspaces: [
            {
              id: 'manual-map-groups',
              key: 'manual',
              label: 'Manual groups',
              groups: [
                {
                  id: 'grp_1',
                  label: 'Group 1',
                  memberSirutaCodes: ['1001', '2002'],
                },
              ],
            },
          ],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');

    const activeRenderUnits = latestInteractiveMapProps?.activeRenderUnits as
      | Array<{ id: string; label: string; value?: string; memberSirutaCodes: string[] }>
      | undefined;
    expect(activeRenderUnits).toEqual([
      {
        id: 'grp_1',
        label: 'Group 1',
        memberSirutaCodes: ['1001', '2002'],
        value: '30',
        unit: 'RON',
        membersWithValue: 2,
        memberCount: 2,
      },
    ]);

    const heatmapData = latestInteractiveMapProps?.heatmapData as
      | Array<{ siruta_code: string; amount: number }>
      | undefined;
    expect(heatmapData).toEqual([
      expect.objectContaining({
        siruta_code: 'grp_1',
        amount: 30,
      }),
    ]);

    const projectedValues = latestInteractiveMapProps?.activeSeriesValuesBySirutaCode as
      | Map<string, string | undefined>
      | undefined;
    expect(projectedValues?.get('1001')).toBe('30');
    expect(projectedValues?.get('2002')).toBe('30');
    expect(projectedValues?.get('9999')).toBeUndefined();

    const getFeatureStyle = latestInteractiveMapProps?.getFeatureStyle;
    if (typeof getFeatureStyle !== 'function') {
      throw new Error('InteractiveMap did not receive getFeatureStyle');
    }

    const heatmapDataMap = new Map([
      [
        'grp_1',
        {
          amount: 30,
          total_amount: 30,
          per_capita_amount: 30,
        },
      ],
    ]);
    const firstMemberStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '1001' }, geometry: null },
      heatmapDataMap
    );
    const secondMemberStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '2002' }, geometry: null },
      heatmapDataMap
    );
    const ungroupedStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '9999' }, geometry: null },
      heatmapDataMap
    );

    expect(firstMemberStyle.fillColor).toBe(secondMemberStyle.fillColor);
    expect(firstMemberStyle.fillOpacity).toBe(0.7);
    expect(firstMemberStyle.color).toBe('#0f172a');
    expect(firstMemberStyle.weight).toBe(0.2);
    expect(firstMemberStyle.opacity).toBe(1);
    expect(ungroupedStyle.fillColor).toBe('#e5e7eb');
    expect(ungroupedStyle.fillOpacity).toBe(0.14);

    const tooltipHtml = capturedGetTooltipContent?.({
      properties: {
        natcode: '1001',
        name: 'Mapped UAT',
        county: 'Test county',
        natLevName: 'Comuna',
        cui: '12345678',
      },
      heatmapData: [],
      mapViewType: 'UAT',
      filters: {},
    });

    expect(tooltipHtml).toContain('Group 1');
    expect(tooltipHtml).toContain('Manual groups');
    expect(tooltipHtml).toContain('Source value');
    expect(tooltipHtml).not.toContain('CUI:');
  });

  describe('outlineGroupWorkspaceId (the group page outline)', () => {
    async function renderOutlineCase(outlineGroupWorkspaceId: string | undefined) {
      mockIsMobile.mockReturnValue(false);
      mockGeoJsonData = {
        data: {
          type: 'FeatureCollection',
          features: [
            { type: 'Feature', properties: { natcode: '1001', name: 'Mapped UAT' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } },
            { type: 'Feature', properties: { natcode: '2002', name: 'Second UAT' }, geometry: { type: 'Polygon', coordinates: [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0]]] } },
            { type: 'Feature', properties: { natcode: '9999', name: 'Outside group' }, geometry: { type: 'Polygon', coordinates: [[[2, 0], [3, 0], [3, 1], [2, 1], [2, 0]]] } },
          ],
        },
        isLoading: false,
        error: null,
      };

      // A series of the whole map (no workspace), and an inactive workspace holding the group.
      const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
      series.id = 'series_outline';
      series.label = 'Source value';
      series.enabled = true;
      const activeValues = new Map<string, string | undefined>([
        ['1001', '10'],
        ['2002', '20'],
        ['9999', '5'],
      ]);
      const valuesBySeriesId = new Map([[series.id, activeValues]]);
      mockSeriesDataResult = {
        valuesBySeriesId,
        mapValuesBySeriesId: valuesBySeriesId,
        domainsBySeriesId: new Map([[series.id, { type: 'uat' }]]),
        unitsBySeriesId: new Map([[series.id, 'RON']]),
        warnings: [],
        activeSeriesId: series.id,
        activeValues,
        isLoading: false,
        error: null,
      };

      const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
      render(
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={createMapState({
            activeView: 'map',
            series: [series],
            activeSeriesId: series.id,
            groupWorkspaces: [
              {
                id: 'entity-group',
                key: 'entity-group',
                label: 'Group',
                groups: [{ id: 'entity-group-members', label: 'Group', memberSirutaCodes: ['1001', '2002'] }],
              },
            ],
          })}
          setMapState={vi.fn()}
          capabilities={{ readOnly: false }}
          mobileControlsDefaultCollapsed={true}
          outlineGroupWorkspaceId={outlineGroupWorkspaceId}
        />
      );

      await screen.findByTestId('interactive-map');
      return { series };
    }

    it('outlines the named workspace while it is not active, and keeps the series list and values per locality', async () => {
      const { series } = await renderOutlineCase('entity-group');

      await waitFor(() => {
        const boundary = latestInteractiveMapProps?.groupingBoundaryGeoJsonData as
          | { type?: string; features?: unknown[] }
          | null
          | undefined;
        expect(boundary?.type).toBe('FeatureCollection');
        expect(boundary?.features?.length).toBeGreaterThan(0);
      });

      const panelSeries = latestSeriesPanelProps?.series as Array<{ id: string }> | undefined;
      expect(panelSeries?.map((item) => item.id)).toEqual([series.id]);
      const heatmapData = latestInteractiveMapProps?.heatmapData as Array<{ siruta_code: string; amount: number }> | undefined;
      expect(heatmapData?.map((item) => item.siruta_code).sort()).toEqual(['1001', '2002', '9999']);
      expect(latestInteractiveMapProps?.activeRenderUnits ?? []).toEqual([]);
    });

    it('draws no outline for an inactive workspace without the prop', async () => {
      await renderOutlineCase(undefined);

      expect(latestInteractiveMapProps?.groupingBoundaryGeoJsonData).toBeNull();
    });
  });

  it('activates matching group ids in another workspace instead of toggling them off', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { natcode: '1001', name: 'Mapped UAT' },
            geometry: {
              type: 'Polygon',
              coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]],
            },
          },
        ],
      },
      isLoading: false,
      error: null,
    };

    const initialState = createMapState({
      activeView: 'map',
      activeGroupWorkspaceId: 'workspace_1',
      groupWorkspaces: [
        {
          id: 'workspace_1',
          key: 'manual',
          label: 'Workspace 1',
          groups: [
            {
              id: 'grp_same',
              label: 'Shared group',
              memberSirutaCodes: ['1001'],
            },
          ],
        },
        {
          id: 'workspace_2',
          key: 'manual-copy',
          label: 'Workspace 2',
          groups: [
            {
              id: 'grp_same',
              label: 'Shared group',
              memberSirutaCodes: ['1001'],
            },
          ],
        },
      ],
    });

    const setMapState = vi.fn();
    const onMapViewportChange = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
        onMapViewportChange={onMapViewportChange}
      />
    );

    await openGroupWorkspaceConfigByIndex(0);
    fireEvent.click(screen.getByDisplayValue('Shared group').closest('[role="button"]') as HTMLElement);
    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await openGroupWorkspaceConfigByIndex(1);
    fireEvent.click(screen.getByDisplayValue('Shared group').closest('[role="button"]') as HTMLElement);

    const updateCall = setMapState.mock.calls[1]?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    expect(nextState?.activeGroupWorkspaceId).toBe('workspace_2');
    expect(nextState?.mapCenter).toBeUndefined();
    expect(nextState?.mapZoom).toBeUndefined();
    expect(onMapViewportChange).toHaveBeenLastCalledWith({
      mapCenter: [0.5, 0.5],
      mapZoom: 10,
    });
  });

  it('classifies grouped map colors by render unit id for bins', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const activeSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    activeSeries.id = 'series_group_bins';
    activeSeries.enabled = true;
    activeSeries.groupWorkspaceId = 'manual-map-groups';
    const activeValues = new Map<string, string | undefined>([
      ['1001', '10'],
      ['2002', '20'],
    ]);
    const valuesBySeriesId = new Map([[activeSeries.id, activeValues]]);
    mockSeriesDataResult = {
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId: new Map([[activeSeries.id, { type: 'uat' }]]),
      unitsBySeriesId: new Map([[activeSeries.id, undefined]]),
      warnings: [],
      activeSeriesId: activeSeries.id,
      activeValues,
      isLoading: false,
      error: null,
    };
    mockBinsResult = {
      ...mockBinsResult,
      binsCanApply: true,
      binsClassification: {
        groupsBySiruta: new Map([
          ['grp_1', { groupId: 'bin_1', label: 'Bin 1', color: '#123456', isNoData: false }],
        ]),
        palette: [],
      },
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({
          activeView: 'map',
          series: [activeSeries],
          activeSeriesId: activeSeries.id,
          activeGroupWorkspaceId: 'manual-map-groups',
          groupWorkspaces: [
            {
              id: 'manual-map-groups',
              key: 'manual',
              label: 'Manual groups',
              groups: [
                {
                  id: 'grp_1',
                  label: 'Group 1',
                  memberSirutaCodes: ['1001', '2002'],
                },
              ],
            },
          ],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');

    const getFeatureStyle = latestInteractiveMapProps?.getFeatureStyle;
    if (typeof getFeatureStyle !== 'function') {
      throw new Error('InteractiveMap did not receive getFeatureStyle');
    }

    const firstMemberStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '1001' }, geometry: null },
      new Map()
    );
    const secondMemberStyle = getFeatureStyle(
      { type: 'Feature', properties: { natcode: '2002' }, geometry: null },
      new Map()
    );

    expect(firstMemberStyle.fillColor).toBe('#123456');
    expect(secondMemberStyle.fillColor).toBe('#123456');
    expect(firstMemberStyle.color).toBe('#0f172a');
    expect(firstMemberStyle.weight).toBe(0.2);
    expect(firstMemberStyle.opacity).toBe(1);
  });

  it('gives the colour-class dialog the same grouped values the map classifies', async () => {
    mockGeoJsonData = {
      data: { type: 'FeatureCollection', features: [] },
      isLoading: false,
      error: null,
    };

    const activeSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    activeSeries.id = 'series_group_bins';
    activeSeries.enabled = true;
    activeSeries.groupWorkspaceId = 'manual-map-groups';
    const activeValues = new Map<string, string | undefined>([
      ['1001', '10'],
      ['2002', '20'],
    ]);
    const valuesBySeriesId = new Map([[activeSeries.id, activeValues]]);
    mockSeriesDataResult = {
      valuesBySeriesId,
      mapValuesBySeriesId: valuesBySeriesId,
      domainsBySeriesId: new Map([[activeSeries.id, { type: 'uat' }]]),
      unitsBySeriesId: new Map([[activeSeries.id, undefined]]),
      warnings: [],
      activeSeriesId: activeSeries.id,
      activeValues,
      isLoading: false,
      error: null,
    };

    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({
          activeView: 'map',
          series: [activeSeries],
          activeSeriesId: activeSeries.id,
          activeGroupWorkspaceId: 'manual-map-groups',
          groupWorkspaces: [
            {
              id: 'manual-map-groups',
              key: 'manual',
              label: 'Manual groups',
              groups: [{ id: 'grp_1', label: 'Group 1', memberSirutaCodes: ['1001', '2002'] }],
            },
          ],
        })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');

    const classifiedValues = latestBinsHookArgs?.activeValues as Map<string, unknown> | undefined;
    expect(classifiedValues?.has('grp_1')).toBe(true);
    expect(latestBinsModalProps?.activeSeriesValues).toEqual(classifiedValues);
  });

  it('shows absolute min and max values in the default range legend', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const activeSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    activeSeries.id = 'series_legend';
    activeSeries.label = 'Legend Series';
    activeSeries.enabled = true;

    const activeValues = new Map<string, string | undefined>([
      ['1001', '0'],
      ['1002', "50"],
      ['1003', "100"],
    ]);

    mockSeriesDataResult = {
      valuesBySeriesId: new Map([[activeSeries.id, activeValues]]),
      mapValuesBySeriesId: new Map([[activeSeries.id, activeValues]]),
      domainsBySeriesId: new Map([[activeSeries.id, { type: 'uat' }]]),
      unitsBySeriesId: new Map([[activeSeries.id, undefined]]),
      warnings: [],
      activeSeriesId: activeSeries.id,
      activeValues,
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'map',
          series: [activeSeries],
          activeSeriesId: activeSeries.id,
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
        mobileControlsDefaultCollapsed={true}
      />
    );

    await screen.findByTestId('interactive-map');

    expect(screen.getByTestId('map-legend-container')).toHaveClass('left-4');
    expect(screen.getByTestId('map-legend-container')).not.toHaveClass('right-4');

    const legendCard = screen.getByText('Legend Series').closest('div');
    expect(legendCard).not.toBeNull();
    expect(legendCard).toHaveTextContent('0');
    expect(legendCard).toHaveTextContent('100');
  });

  it('dispatches copy, duplicate, and paste keyboard shortcuts in owner mode', async () => {
    const selectedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    selectedSeries.id = 'series_1';
    selectedSeries.label = 'Selected series';

    const pastedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    pastedSeries.id = 'clipboard-series';
    pastedSeries.label = 'Clipboard series';

    clipboardReadTextMock.mockResolvedValue(
      JSON.stringify({
        type: 'advanced-map-series-copy',
        payload: [pastedSeries],
      })
    );

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({
          activeView: 'map',
          series: [selectedSeries],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const onSelectSeries = latestSeriesPanelProps?.onSelectSeries as ((seriesId: string) => void) | undefined;
    expect(onSelectSeries).toBeTypeOf('function');
    act(() => {
      onSelectSeries?.(selectedSeries.id);
    });

    const latestCopyHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+c').slice(-1)[0];
    const latestPasteHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+v').slice(-1)[0];
    const latestDuplicateHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+d').slice(-1)[0];
    const copyHandler = latestCopyHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;
    const pasteHandler = latestPasteHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;
    const duplicateHandler = latestDuplicateHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;

    expect(copyHandler).toBeTypeOf('function');
    expect(pasteHandler).toBeTypeOf('function');
    expect(duplicateHandler).toBeTypeOf('function');

    await act(async () => {
      copyHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });
    expect(clipboardWriteTextMock).toHaveBeenCalledTimes(1);

    const setMapStateCallsBeforeDuplicate = setMapState.mock.calls.length;
    act(() => {
      duplicateHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });
    expect(setMapState.mock.calls.length).toBeGreaterThan(setMapStateCallsBeforeDuplicate);

    const setMapStateCallsBeforePaste = setMapState.mock.calls.length;
    await act(async () => {
      pasteHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });
    expect(clipboardReadTextMock).toHaveBeenCalledTimes(1);
    expect(setMapState.mock.calls.length).toBeGreaterThan(setMapStateCallsBeforePaste);
  });

  it('pastes copied series into the active group workspace', async () => {
    const existingSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    existingSeries.id = 'existing_series';
    existingSeries.label = 'Existing series';
    existingSeries.groupWorkspaceId = 'target_workspace';

    const pastedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    pastedSeries.id = 'clipboard-series';
    pastedSeries.label = 'Clipboard series';
    pastedSeries.groupWorkspaceId = 'source_workspace';

    clipboardReadTextMock.mockResolvedValue(
      JSON.stringify({
        type: 'advanced-map-series-copy',
        payload: [pastedSeries],
      })
    );

    const initialState = createMapState({
      activeView: 'map',
      activeGroupWorkspaceId: 'target_workspace',
      series: [existingSeries],
      groupWorkspaces: [
        {
          id: 'target_workspace',
          key: 'target',
          label: 'Target workspace',
          groups: [],
        },
      ],
    });

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const latestPasteHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+v').slice(-1)[0];
    const pasteHandler = latestPasteHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;

    await act(async () => {
      pasteHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });

    const updateCall = setMapState.mock.calls[0]?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    const insertedSeries = nextState?.series.find((series) => series.label === 'Clipboard series');
    expect(insertedSeries?.id).not.toBe('clipboard-series');
    expect(insertedSeries?.groupWorkspaceId).toBe('target_workspace');
  });

  it('copies and pastes map configuration when no series is selected', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    baseSeries.id = 'series_1';
    baseSeries.label = 'Base series';

    const onApplyImportedConfig = vi.fn().mockResolvedValue(undefined);
    clipboardReadTextMock.mockResolvedValue(
      JSON.stringify({
        type: 'advanced-map-analytics-config',
        version: 1,
        mapState: {
          mapName: 'Imported map',
          activeView: 'table',
        },
        mapDescription: 'Imported description',
      })
    );

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({
          activeView: 'map',
          mapName: 'Current map',
          series: [baseSeries],
        })}
        mapDescription="Current description"
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
        onApplyImportedConfig={onApplyImportedConfig}
      />
    );

    const latestCopyHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+c').slice(-1)[0];
    const latestPasteHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+v').slice(-1)[0];
    const copyHandler = latestCopyHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;
    const pasteHandler = latestPasteHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;

    await act(async () => {
      copyHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });

    expect(clipboardWriteTextMock).toHaveBeenCalledTimes(1);
    const copiedPayload = JSON.parse(String(clipboardWriteTextMock.mock.calls[0]?.[0]));
    expect(copiedPayload).toMatchObject({
      type: 'advanced-map-analytics-config',
      mapDescription: 'Current description',
      mapState: {
        mapName: 'Current map',
      },
    });

    await act(async () => {
      pasteHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });

    expect(onApplyImportedConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        mapDescription: 'Imported description',
        mapState: expect.objectContaining({
          mapName: 'Imported map',
          activeView: 'table',
        }),
      })
    );
    expect(setMapState).not.toHaveBeenCalled();
  });

  it('pastes bare map layer configuration when no series is selected', async () => {
    const onApplyImportedConfig = vi.fn().mockResolvedValue(undefined);
    clipboardReadTextMock.mockResolvedValue(
      JSON.stringify({
        mapLayers: {
          countyBoundaries: false,
          roads: true,
          populationGrid: true,
        },
      })
    );

    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
        onApplyImportedConfig={onApplyImportedConfig}
      />
    );

    const latestPasteHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+v').slice(-1)[0];
    const pasteHandler = latestPasteHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;

    await act(async () => {
      pasteHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });

    expect(onApplyImportedConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        mapState: expect.objectContaining({
          mapLayers: {
            countyBoundaries: false,
            roads: true,
            populationGrid: true,
          },
        }),
      })
    );
  });

  it('duplicates first available series on mod+d when no series is selected', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    baseSeries.id = 'series_1';
    baseSeries.label = 'Base series';

    const initialState = createMapState({
      activeView: 'map',
      series: [baseSeries],
    });

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const latestDuplicateHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+d').slice(-1)[0];
    const duplicateHandler = latestDuplicateHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;

    expect(duplicateHandler).toBeTypeOf('function');

    act(() => {
      duplicateHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });

    const updateCall = setMapState.mock.calls[0]?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    expect(nextState?.series).toHaveLength(2);
    expect(nextState?.series[1]?.label).toContain('(copy)');
    expect(nextState?.series[1]?.id).not.toBe(baseSeries.id);
  });

  it('Astra A8: the map’s own shortcuts do nothing from inside a dialog (Versiuni restoring a version, Detalii)', async () => {
    const baseSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    baseSeries.id = 'series_1';
    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({ activeView: 'map', series: [baseSeries] })}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const button = document.createElement('button');
    dialog.appendChild(button);
    document.body.appendChild(dialog);
    const handlerOf = (keys: string) =>
      useHotkeysMock.mock.calls.filter((call) => call[0] === keys).slice(-1)[0]?.[1] as
        | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
        | undefined;

    try {
      await act(async () => {
        for (const keys of ['mod+c', 'mod+v', 'mod+d']) handlerOf(keys)?.({ preventDefault: vi.fn(), target: button });
      });

      expect(setMapState).not.toHaveBeenCalled();
      expect(clipboardReadTextMock).not.toHaveBeenCalled();
      expect(clipboardWriteTextMock).not.toHaveBeenCalled();
    } finally {
      dialog.remove();
    }
  });

  it('makes a new series active when every series of the workspace is switched off', async () => {
    const disabledSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    disabledSeries.id = 'series_1';
    disabledSeries.enabled = false;

    const initialState = createMapState({
      activeView: 'map',
      series: [disabledSeries],
      activeSeriesId: undefined,
    });

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const onAddSeries = latestSeriesPanelProps?.onAddSeries as (() => void) | undefined;
    expect(onAddSeries).toBeTypeOf('function');

    act(() => {
      onAddSeries?.();
    });

    const updateCall = setMapState.mock.lastCall?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    const addedSeries = nextState?.series[1];
    expect(addedSeries?.enabled).toBe(true);
    expect(nextState?.activeSeriesId).toBe(addedSeries?.id);
  });

  it('does not make a switched-off series active when a dataset is assigned to it', async () => {
    const disabledSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    disabledSeries.id = 'series_1';
    disabledSeries.enabled = false;

    const initialState = createMapState({
      activeView: 'map',
      series: [disabledSeries],
      activeSeriesId: undefined,
    });

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const onAssignUploadedDatasetSeries = latestSeriesEditorModalProps?.onAssignUploadedDatasetSeries as
      | ((
          seriesId: string,
          selection: { source: 'owner'; datasetId: string },
          dataset: { title: string; description: null; unit: string }
        ) => void)
      | undefined;
    expect(onAssignUploadedDatasetSeries).toBeTypeOf('function');

    act(() => {
      onAssignUploadedDatasetSeries?.(
        disabledSeries.id,
        { source: 'owner', datasetId: '11111111-1111-4111-8111-111111111111' },
        { title: 'Population', description: null, unit: 'people' }
      );
    });

    const updateCall = setMapState.mock.lastCall?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    expect(nextState?.series[0]).toMatchObject({
      id: disabledSeries.id,
      type: 'uploaded-map-dataset',
      enabled: false,
      label: 'Population',
    });
    expect(nextState?.activeSeriesId).toBeUndefined();
  });

  it('tells the colour-class dialog whether the preset is new', async () => {
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    const mapState = createMapState({ activeView: 'map' });

    mockBinsResult = { ...mockBinsResult, binsEditorState: { mode: 'add', presetId: 'preset_new' } };
    const { rerender } = render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={mapState}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
      />
    );
    expect(latestBinsModalProps?.isNewPreset).toBe(true);

    mockBinsResult = { ...mockBinsResult, binsEditorState: { mode: 'edit', presetId: 'preset_new' } };
    rerender(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={mapState}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
      />
    );
    expect(latestBinsModalProps?.isNewPreset).toBe(false);
  });

  it('promotes first enabled series when deleting the active one', async () => {
    const firstSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    firstSeries.id = 'series_1';
    firstSeries.label = 'First series';

    const secondSeries = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    secondSeries.id = 'series_2';
    secondSeries.label = 'Second series';

    const initialState = createMapState({
      activeView: 'map',
      series: [firstSeries, secondSeries],
      activeSeriesId: firstSeries.id,
    });

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    const onDeleteSeries = latestSeriesPanelProps?.onDelete as ((seriesId: string) => void) | undefined;
    expect(onDeleteSeries).toBeTypeOf('function');

    act(() => {
      onDeleteSeries?.(firstSeries.id);
    });

    const updateCall = setMapState.mock.calls[0]?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    expect(nextState?.series.map((series) => series.id)).toEqual([secondSeries.id]);
    expect(nextState?.activeSeriesId).toBe(secondSeries.id);
  });

  it('deletes grouped value series when deleting their group workspace', async () => {
    const sourceSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    sourceSeries.id = 'source_series';
    sourceSeries.groupWorkspaceId = 'manual-map-groups';

    const groupedSeries = createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series');
    if (groupedSeries.type !== 'map-grouped-value-series') {
      throw new Error('Expected grouped series in test setup.');
    }
    groupedSeries.id = 'grouped_series';
    groupedSeries.sourceSeriesId = sourceSeries.id;
    groupedSeries.groupWorkspaceId = 'manual-map-groups';

    const initialState = createMapState({
      activeView: 'map',
      series: [sourceSeries, groupedSeries],
      activeSeriesId: groupedSeries.id,
      activeGroupWorkspaceId: 'manual-map-groups',
      groupWorkspaces: [
        {
          id: 'manual-map-groups',
          key: 'manual',
          label: 'Manual groups',
          groups: [
            {
              id: 'grp_1',
              memberSirutaCodes: ['1001'],
            },
          ],
        },
      ],
    });

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={initialState}
        setMapState={setMapState}
        capabilities={{ readOnly: false }}
      />
    );

    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete workspace' }));
    const confirmDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });
    expect(confirmDialog).toHaveTextContent(
      '1 group and 1 grouped series will be deleted. 1 other series will no longer be tied to a workspace.'
    );
    expect(setMapState).not.toHaveBeenCalled();
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete workspace' }));

    const updateCall = setMapState.mock.calls[0]?.[0] as
      | ((previousState: ReturnType<typeof createMapState>) => ReturnType<typeof createMapState>)
      | undefined;
    expect(typeof updateCall).toBe('function');

    const nextState = updateCall?.(initialState);
    expect(nextState?.groupWorkspaces).toEqual([]);
    expect(nextState?.series.map((series) => series.id)).toEqual([sourceSeries.id]);
    expect(nextState?.series[0]?.groupWorkspaceId).toBeUndefined();
    expect(nextState?.activeGroupWorkspaceId).toBeUndefined();
    expect(nextState?.activeSeriesId).toBe(sourceSeries.id);
  });

  it('does not run series shortcuts in read-only mode', async () => {
    const selectedSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    selectedSeries.id = 'series_1';

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        mapState={createMapState({
          activeView: 'map',
          series: [selectedSeries],
        })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
      />
    );

    const latestCopyHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+c').slice(-1)[0];
    const latestPasteHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+v').slice(-1)[0];
    const latestDuplicateHotkeyCall = useHotkeysMock.mock.calls.filter((call) => call[0] === 'mod+d').slice(-1)[0];
    const copyHandler = latestCopyHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;
    const pasteHandler = latestPasteHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;
    const duplicateHandler = latestDuplicateHotkeyCall?.[1] as
      | ((event: { preventDefault: () => void; target: EventTarget | null }) => void)
      | undefined;

    act(() => {
      copyHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
      duplicateHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
      pasteHandler?.({
        preventDefault: vi.fn(),
        target: document.body,
      });
    });

    expect(clipboardWriteTextMock).not.toHaveBeenCalled();
    expect(clipboardReadTextMock).not.toHaveBeenCalled();
    expect(setMapState).not.toHaveBeenCalled();
  });

  it("has no save pill and no local snapshots button: the editor's bar saves, „Versiuni” lists them", async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="owner"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: false }}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(screen.queryByRole('button', { name: 'Save snapshot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Local snapshots/ })).not.toBeInTheDocument();
  });

  it('sizes the preview layout map to the preview container height', async () => {
    mockIsMobile.mockReturnValue(false);
    mockGeoJsonData = {
      data: {
        type: 'FeatureCollection',
        features: [],
      },
      isLoading: false,
      error: null,
    };

    const setMapState = vi.fn();
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        layout="preview"
        mapState={createMapState({ activeView: 'map' })}
        setMapState={setMapState}
        capabilities={{ readOnly: true }}
      />
    );

    await screen.findByTestId('interactive-map');

    expect(latestInteractiveMapProps?.mapHeight).toBe('100%');
    expect(latestInteractiveMapProps?.mobilePanMode).toBe(
      'pinch-zoom-until-unlocked'
    );
    expect(latestInteractiveMapProps?.scrollWheelZoom).toBe(false);
    expect(latestInteractiveMapProps?.defaultScrollWheelZoomEnabled).toBe(false);
    expect(latestInteractiveMapProps?.preferCanvasRenderer).toBe(false);
  });

  it.each(['preview', 'full'] as const)('lets the %s layout map zoom out to minimum zoom 4.5', async (layout) => {
    mockIsMobile.mockReturnValue(true);
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');

    render(
      <MapAnalyticsWorkspace
        mode="public"
        layout={layout}
        mapState={createMapState({ activeView: 'map' })}
        setMapState={vi.fn()}
        capabilities={{ readOnly: true }}
      />
    );

    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps?.minZoom).toBe(4.5);
  });

  async function openGroupItemMenuItem(menuName: 'Open group menu' | 'Open UAT menu', itemName: string) {
    await openFirstGroupWorkspaceConfig();
    fireEvent.pointerDown(screen.getAllByRole('button', { name: menuName })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: itemName }));
  }

  it.each([
    {
      deleted: 'a series',
      message: 'Series deleted',
      run: async () => callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second'),
    },
    {
      deleted: 'a colour-class preset',
      message: 'Preset deleted',
      run: async () => callPanelProp(latestBinsPanelProps, 'onDeletePreset', 'preset_quartiles'),
    },
    {
      deleted: 'a filter rule',
      message: 'Filter rule deleted',
      run: async () => callPanelProp(latestValueFiltersPanelProps, 'onDeleteRule', 'rule_low'),
    },
    {
      deleted: 'a group',
      message: 'Group deleted',
      run: () => openGroupItemMenuItem('Open group menu', 'Delete group'),
    },
    {
      deleted: 'a UAT from a group',
      message: 'UAT removed from the group',
      run: () => openGroupItemMenuItem('Open UAT menu', 'Remove from group'),
    },
    {
      deleted: 'a workspace with groups and series',
      message: 'Workspace deleted',
      run: async () => {
        await openWorkspacePanelMenuItem('Delete workspace');
        const confirmDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });
        fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete workspace' }));
      },
    },
    {
      deleted: 'an empty workspace',
      message: 'Workspace deleted',
      run: async () => {
        fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[1]);
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      },
    },
  ])('offers to undo deleting $deleted and restores the exact state before', async ({ message, run }) => {
    const { getState } = await renderDeleteUndoWorkspace();
    const stateBefore = getState();

    await run();

    await waitFor(() => {
      expect(getLastToast().message).toBe(message);
    });
    expect(getLastToast().options?.duration).toBe(8000);
    expect(getState()).not.toEqual(stateBefore);

    clickUndoOnLastToast();

    await waitFor(() => {
      expect(getState()).toEqual(stateBefore);
    });
  });

  it('drops the undo at the next edit and keeps that edit', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');
    const deleteToast = getLastToast();
    expect(deleteToast.message).toBe('Series deleted');

    callPanelProp(latestValueFiltersPanelProps, 'onRuleEnabledChange', 'rule_high', false);

    expect(toastDismissMock).toHaveBeenCalledWith(deleteToast.id);
    const stateAfterEdit = getState();
    expect(stateAfterEdit.valueFilters.rules.find((rule) => rule.id === 'rule_high')?.enabled).toBe(false);

    act(() => {
      deleteToast.options?.action?.onClick();
    });

    expect(getState()).toEqual(stateAfterEdit);
    expect(getState().series.map((series) => series.id)).not.toContain('series_second');
  });

  it('keeps the undo through camera moves and folded panels, and keeps them on undo', async () => {
    const { getState, updateFromOutside } = await renderDeleteUndoWorkspace();
    const stateBefore = getState();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');

    updateFromOutside((state) => ({ ...state, mapCenter: [44.43, 26.1], mapZoom: 11 }));
    callPanelProp(latestSeriesPanelProps, 'onToggleCollapsed', true);

    expect(toastDismissMock).not.toHaveBeenCalled();
    clickUndoOnLastToast();

    await waitFor(() => {
      expect(getState()).toEqual({
        ...stateBefore,
        mapCenter: [44.43, 26.1],
        mapZoom: 11,
        seriesPanelCollapsed: true,
      });
    });
  });

  it('replaces the undo of an earlier delete with the latest one', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');
    const firstToast = getLastToast();
    const stateBeforeSecondDelete = getState();

    callPanelProp(latestValueFiltersPanelProps, 'onDeleteRule', 'rule_low');

    expect(toastDismissMock).toHaveBeenCalledWith(firstToast.id);
    expect(getLastToast().message).toBe('Filter rule deleted');
    expect(getLastToast().id).not.toBe(firstToast.id);

    act(() => {
      firstToast.options?.action?.onClick();
    });
    expect(getState().valueFilters.rules.map((rule) => rule.id)).toEqual(['rule_high']);

    clickUndoOnLastToast();
    await waitFor(() => {
      expect(getState()).toEqual(stateBeforeSecondDelete);
    });
  });

  it('gives the group back its place as the group being edited when a member removal is undone', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    await startAddingUatsToGroupByIndex(0);
    await openGroupItemMenuItem('Open UAT menu', 'Remove from group');
    await waitFor(() => {
      expect(getLastToast().message).toBe('UAT removed from the group');
    });

    clickUndoOnLastToast();
    fireEvent.click(screen.getByRole('button', { name: 'Map click without CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.memberSirutaCodes)).toEqual([
        ['1001', '2002', '9999'],
        ['3003'],
      ]);
    });
  });

  it('keeps a group picked after an unrelated delete when that delete is undone', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');
    await startAddingUatsToGroupByIndex(1);

    clickUndoOnLastToast();
    expect(getState().series.map((series) => series.id)).toContain('series_second');
    fireEvent.click(screen.getByRole('button', { name: 'Map click without CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.memberSirutaCodes)).toEqual([
        ['1001', '2002'],
        ['3003', '9999'],
      ]);
    });
  });

  it('counts the workspace delete from the live draft and blocks editor shortcuts while it asks', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    await openWorkspacePanelMenuItem('Delete workspace');
    const confirmDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });
    const seriesCountBefore = getState().series.length;

    pressDuplicateShortcut();
    expect(getState().series).toHaveLength(seriesCountBefore);

    callPanelProp(latestSeriesPanelProps, 'onDuplicate', 'series_grouped');
    expect(confirmDialog).toHaveTextContent(
      '2 groups and 2 grouped series will be deleted. 1 other series will no longer be tied to a workspace.'
    );

    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete workspace' }));
    await waitFor(() => {
      expect(getState().series.map((series) => series.id)).toEqual(['series_first', 'series_second', 'series_bound']);
    });
  });

  it('drops the undo when the committed map description changes', async () => {
    const { getState, commitDescriptionFromOutside } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');
    const deleteToast = getLastToast();

    commitDescriptionFromOutside('A description written after the delete');

    expect(toastDismissMock).toHaveBeenCalledWith(deleteToast.id);
    act(() => {
      deleteToast.options?.action?.onClick();
    });
    expect(getState().series.map((series) => series.id)).not.toContain('series_second');
  });

  it('gives back the group being edited in the active workspace when another workspace has a group with the same id', async () => {
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    const { getState } = await renderEditableWorkspace(
      createMapState({
        activeView: 'map',
        groupWorkspaces: [{ id: 'manual-map-groups', key: 'manual', label: 'Manual groups', groups: [] }],
      }),
      { parseLikeStore: true }
    );
    await startAddingUatsToFirstGroupWorkspace();
    fireEvent.click(screen.getByRole('button', { name: 'Map click with CUI' }));
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
    await waitFor(() => {
      expect(getState().groupWorkspaces).toHaveLength(2);
    });
    expect(getState().groupWorkspaces.map((workspace) => workspace.label)).toEqual(['Manual groups', 'Manual groups (copy)']);

    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Open group menu' })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add UATs to this group' }));
    fireEvent.click(screen.getByRole('button', { name: 'Map click second UAT' }));
    await openGroupWorkspaceConfigByIndex(1);
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Open UAT menu' })[1]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove from group' }));
    await waitFor(() => {
      expect(getLastToast().message).toBe('UAT removed from the group');
    });

    clickUndoOnLastToast();
    fireEvent.click(screen.getByRole('button', { name: 'Map click without CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[1]?.groups.map((group) => group.memberSirutaCodes)).toEqual([
        ['1001', '2002', '9999'],
      ]);
    });
    expect(getState().groupWorkspaces[0]?.groups.map((group) => group.memberSirutaCodes)).toEqual([['1001']]);
  });

  it('selects the deleted series row again after undo', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onSelectSeries', 'series_bound');
    expect(latestSeriesPanelProps?.selectedSeriesId).toBe('series_bound');
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_bound');
    expect(latestSeriesPanelProps?.selectedSeriesId).toBeUndefined();

    clickUndoOnLastToast();

    await waitFor(() => {
      expect(latestSeriesPanelProps?.selectedSeriesId).toBe('series_bound');
    });
    pressDuplicateShortcut();
    await waitFor(() => {
      expect(getState().series.map((series) => series.label)).toEqual([
        'First series',
        'Second series',
        'Bound series',
        'Bound series (copy)',
        'Grouped series',
      ]);
    });
  });

  it('switches adding UATs to the group back on when a workspace delete is undone', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    await startAddingUatsToGroupByIndex(0);
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const confirmDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete workspace' }));
    await waitFor(() => {
      expect(getLastToast().message).toBe('Workspace deleted');
    });

    clickUndoOnLastToast();
    fireEvent.click(screen.getByRole('button', { name: 'Map click without CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.memberSirutaCodes)).toEqual([
        ['1001', '2002', '9999'],
        ['3003'],
      ]);
    });
  });

  it('leaves a group-editing choice made after the delete alone when the delete is undone', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    await startAddingUatsToGroupByIndex(0);
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[1]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => {
      expect(getLastToast().message).toBe('Workspace deleted');
    });
    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add UATs here' }));

    clickUndoOnLastToast();
    expect(getState().groupWorkspaces.map((workspace) => workspace.id)).toEqual(['manual-map-groups', 'empty-workspace']);
    fireEvent.click(screen.getByRole('button', { name: 'Map click without CUI' }));

    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.groups.map((group) => group.memberSirutaCodes)).toEqual([
        ['1001', '2002'],
        ['3003'],
        ['9999'],
      ]);
    });
  });

  it('ignores an expired or dismissed notice and one left over after the editor closed', async () => {
    const { getState, unmount } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');
    const expiredToast = getLastToast();
    act(() => {
      (expiredToast.options as { onAutoClose?: () => void } | undefined)?.onAutoClose?.();
      expiredToast.options?.action?.onClick();
    });
    expect(getState().series.map((series) => series.id)).not.toContain('series_second');

    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_first');
    const dismissedToast = getLastToast();
    act(() => {
      (dismissedToast.options as { onDismiss?: () => void } | undefined)?.onDismiss?.();
      dismissedToast.options?.action?.onClick();
    });
    expect(getState().series.map((series) => series.id)).not.toContain('series_first');

    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_bound');
    const leftOverToast = getLastToast();
    const stateBeforeUnmount = getState();
    unmount();
    expect(() => leftOverToast.options?.action?.onClick()).not.toThrow();
    expect(getState()).toBe(stateBeforeUnmount);
  });

  it('dismisses the undo notice when the editor closes', async () => {
    const { unmount } = await renderDeleteUndoWorkspace();
    callPanelProp(latestSeriesPanelProps, 'onDelete', 'series_second');
    const deleteToast = getLastToast();

    unmount();

    expect(toastDismissMock).toHaveBeenCalledWith(deleteToast.id);
  });

  it('asks before deleting a workspace that holds groups or series, from the panel and the row menu', async () => {
    const { getState } = await renderDeleteUndoWorkspace();
    const stateBefore = getState();

    await openWorkspacePanelMenuItem('Delete workspace');
    const cancelDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });
    expect(cancelDialog).toHaveTextContent(
      '2 groups and 1 grouped series will be deleted. 1 other series will no longer be tied to a workspace.'
    );
    fireEvent.click(within(cancelDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(getState()).toEqual(stateBefore);
    expect(toastMock).not.toHaveBeenCalled();

    fireEvent.pointerDown(screen.getAllByRole('button', { name: /^Actions for “/ })[0]);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const confirmDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete workspace' }));

    await waitFor(() => {
      expect(getLastToast().message).toBe('Workspace deleted');
    });
    const stateAfter = getState();
    expect(stateAfter.groupWorkspaces.map((workspace) => workspace.id)).toEqual(['empty-workspace']);
    expect(stateAfter.series.map((series) => series.id)).toEqual(['series_first', 'series_second', 'series_bound']);
    expect(stateAfter.series.find((series) => series.id === 'series_bound')?.groupWorkspaceId).toBeUndefined();
    expect(stateAfter.activeGroupWorkspaceId).toBeUndefined();

    clickUndoOnLastToast();
    await waitFor(() => {
      expect(getState()).toEqual(stateBefore);
    });
    expect(getState().series.find((series) => series.id === 'series_bound')?.groupWorkspaceId).toBe('manual-map-groups');
  });

  it('names only the parts of a workspace delete that are not zero', async () => {
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    await renderEditableWorkspace(createWorkspaceWithEmptyGroups());

    await openWorkspacePanelMenuItem('Delete workspace');
    const confirmDialog = await screen.findByRole('alertdialog', { name: 'Delete this workspace?' });

    expect(within(confirmDialog).getByText('3 groups will be deleted.')).toBeInTheDocument();
    expect(confirmDialog).not.toHaveTextContent('series');
  });

  it('renames the workspace from its panel menu: Enter saves, Escape and a blank name keep the old name', async () => {
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: [] }, isLoading: false, error: null };
    const { getState } = await renderEditableWorkspace(createWorkspaceWithEmptyGroups());
    const startRename = async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Open workspace menu' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
      const nameInput = await screen.findByRole('textbox', { name: 'Workspace name' });
      await waitFor(() => {
        expect(nameInput).toHaveFocus();
      });
      return nameInput;
    };

    await openFirstGroupWorkspaceConfig();
    let nameInput = await startRename();
    expect(nameInput).toHaveValue('Manual groups');
    fireEvent.change(nameInput, { target: { value: 'North region' } });
    fireEvent.keyDown(nameInput, { key: 'Enter' });
    await waitFor(() => {
      expect(getState().groupWorkspaces[0]?.label).toBe('North region');
    });
    expect(screen.queryByRole('textbox', { name: 'Workspace name' })).not.toBeInTheDocument();

    nameInput = await startRename();
    fireEvent.change(nameInput, { target: { value: 'Discarded name' } });
    fireEvent.keyDown(nameInput, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'Workspace name' })).not.toBeInTheDocument();
    });
    expect(getState().groupWorkspaces[0]?.label).toBe('North region');

    nameInput = await startRename();
    fireEvent.change(nameInput, { target: { value: '   ' } });
    fireEvent.blur(nameInput);
    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'Workspace name' })).not.toBeInTheDocument();
    });
    expect(getState().groupWorkspaces[0]?.label).toBe('North region');
    expect(screen.getByRole('heading', { name: 'North region' })).toBeInTheDocument();
  });
});

describe('MapAnalyticsWorkspace Analiză report', () => {
  const square = (lng: number, lat: number) => ({
    type: 'Polygon' as const,
    coordinates: [[[lng, lat], [lng + 1, lat], [lng + 1, lat + 1], [lng, lat + 1], [lng, lat]]],
  });
  const FEATURES = [
    { type: 'Feature', properties: { natcode: '1001', name: 'Mapped UAT', county: 'Test county', cui: '12345678' }, geometry: square(23, 46) },
    { type: 'Feature', properties: { natcode: '2002', name: 'Second UAT', county: 'Alt county', cui: '87654321' }, geometry: square(25, 44) },
    { type: 'Feature', properties: { natcode: '3003', name: 'Third UAT', county: 'Alt county' }, geometry: square(27, 45) },
  ];

  /** The delete-undo map (two series of no set, a bound and a grouped series of the active set) on its Analiză view. */
  function analysisState() {
    const state = createDeleteUndoState();
    state.activeView = 'analytics';
    state.valueFilters.rules = [];
    return state;
  }

  function seriesData(activeSeriesId: string) {
    const values = (base: number) => new Map(['1001', '2002', '3003'].map((code, index) => [code, String(base + index)]));
    mockSeriesDataResult = {
      ...mockSeriesDataResult,
      valuesBySeriesId: new Map([
        ['series_first', values(10)],
        ['series_second', values(20)],
        ['series_bound', values(30)],
        ['series_grouped', new Map([['grp_north', '61'], ['grp_south', '32']])],
      ]),
      domainsBySeriesId: new Map<string, { type: 'uat' } | { type: 'group'; groupWorkspaceId: string }>([
        ['series_first', { type: 'uat' }],
        ['series_second', { type: 'uat' }],
        ['series_bound', { type: 'uat' }],
        ['series_grouped', { type: 'group', groupWorkspaceId: 'manual-map-groups' }],
      ]),
      unitsBySeriesId: new Map([
        ['series_first', 'RON'],
        ['series_second', 'RON'],
        ['series_bound', 'RON'],
        ['series_grouped', 'RON'],
      ]),
      activeSeriesId,
    };
  }

  beforeEach(() => {
    // The shared mocks start clean here too: a call or a search left by an earlier describe must not count.
    vi.clearAllMocks();
    navigateMock.mockReset();
    mockRouterSearch = {};
    latestReportProps = undefined;
    mockIsMobile.mockReturnValue(false);
    tableFilterState.passRows = false;
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: FEATURES }, isLoading: false, error: null };
    seriesData('series_grouped');
    mockSeriesDataResult = { ...mockSeriesDataResult, activeValues: undefined };
  });

  const hashOf = (state: TestMapState) => createComparableMapEditorHash(state, '');

  it('opens a table row’s place in a new tab, in the reader’s language: the unsaved map stays open (M-row)', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    seriesData('series_first');
    mockSeriesDataResult = { ...mockSeriesDataResult, mapValuesBySeriesId: mockSeriesDataResult.valuesBySeriesId };
    tableFilterState.passRows = true;
    // The series of no set, one row per UAT.
    await renderEditableWorkspace(
      { ...analysisState(), activeView: 'table', activeGroupWorkspaceId: undefined, activeSeriesId: 'series_first' },
      { parseLikeStore: true }
    );

    const row = (await screen.findByText('Mapped UAT')).closest('tr');
    expect(row).not.toBeNull();
    fireEvent.click(row as HTMLElement);

    expect(open).toHaveBeenCalledWith('/entities/12345678?lang=en', '_blank', 'noopener');
    expect(navigateMock).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('offers the series readers get, with the editor’s unit overrides', async () => {
    await renderEditableWorkspace(analysisState(), {
      parseLikeStore: true,
      displayUnitOverridesBySeriesId: new Map([['series_first', 'mii lei']]),
    });
    expect(screen.getByTestId('map-analysis-report')).toBeInTheDocument();
    const series = latestReportProps?.input.series ?? [];
    expect(series.map((entry) => entry.id)).toEqual(['series_first', 'series_second', 'series_bound', 'series_grouped']);
    expect(series.find((entry) => entry.id === 'series_first')?.unit).toBe('mii lei');
    expect(series.find((entry) => entry.id === 'series_second')?.unit).toBe('RON');
    expect(latestReportProps?.input.uatMeta.get('1001')).toEqual({ name: 'Mapped UAT', county: 'Test county' });
    expect(latestReportProps?.input.groups?.rows.map((row) => row.id)).toEqual(['grp_north', 'grp_south']);
  });

  it('names the places in Analiză as the public page does, with their type (Task 7, 16)', async () => {
    const typed = FEATURES.map((feature, index) =>
      index === 0 ? { ...feature, properties: { ...feature.properties, natLevName: 'Municipiu resedinta de judet' } } : feature
    );
    mockGeoJsonData = { data: { type: 'FeatureCollection', features: typed }, isLoading: false, error: null };
    await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    expect(latestReportProps?.input.uatMeta.get('1001')).toEqual({ name: 'Municipiu Mapped UAT', county: 'Test county' });
    expect(latestReportProps?.input.uatMeta.get('2002')).toEqual({ name: 'Second UAT', county: 'Alt county' });
  });

  it('keeps the reader’s choices in the editor’s address, never in the map', async () => {
    const { getState, rerender } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    const before = getState();
    act(() => {
      latestReportProps?.onReaderChange({ seriesId: 'series_second' });
    });
    expect(navigateMock).toHaveBeenCalledTimes(1);
    const navigation = navigateMock.mock.calls[0]?.[0] as {
      to: string;
      replace: boolean;
      search: (previous: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(navigation).toMatchObject({ to: '.', replace: true });
    expect(navigation.search({ other: 'kept' })).toMatchObject({ other: 'kept', aSeries: 'series_second' });
    expect(getState()).toBe(before);

    // The address answers: the report reads its choices from it, and the map is no more changed.
    mockRouterSearch = { aSeries: 'series_second', aK: 2, aScale: 'log' };
    rerender();
    expect(latestReportProps?.reader).toEqual({ seriesId: 'series_second', versusId: undefined, scale: 'log', k: 2 });
    expect(getState()).toBe(before);
    expect(hashOf(getState())).toBe(hashOf(before));
  });

  it('saves „Setări analiză” with the map, marking it changed, and keeps the values the report has', async () => {
    const user = userEvent.setup();
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    const before = getState();
    const vector = latestReportProps?.input.vectors.get('series_first');
    expect(vector).toBeDefined();

    await user.click(screen.getByRole('button', { name: 'Analysis settings' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('switch', { name: 'Relations' }));

    expect(getState().analysisReport.sections).toEqual({ distribution: true, unusual: true, groups: true, relations: false });
    expect(hashOf(getState())).not.toBe(hashOf(before));
    expect(latestReportProps?.settings.sections.relations).toBe(false);
    // The map was parsed again and the values objects stayed the same (the mocked series data does not rebuild them):
    // the report's statistics stay as they were. The real hook builds new values on an edit, and the vectors with them.
    expect(latestReportProps?.input.vectors.get('series_first')).toBe(vector);
  });

  it('offers no „Setări analiză” on a read-only map', async () => {
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    render(
      <MapAnalyticsWorkspace mode="public" mapState={analysisState()} setMapState={vi.fn()} capabilities={{ readOnly: true }} />
    );
    await settleAnalysisView();
    expect(screen.getByTestId('map-analysis-report')).toBeInTheDocument();
    expect(latestReportProps?.authorControls).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Analysis settings' })).not.toBeInTheDocument();
  });

  it('waits for the boundaries, which name the places', async () => {
    mockGeoJsonData = { data: undefined, isLoading: false, isPending: true, error: null };
    await renderEditableWorkspace(analysisState());
    expect(screen.getByText('Loading analytics data...')).toBeInTheDocument();
    expect(screen.queryByTestId('map-analysis-report')).not.toBeInTheDocument();
  });

  it('shows a place on the map: the map view, its details open, the camera on it, its series made active', async () => {
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    act(() => {
      latestReportProps?.onShowOnMap({ kind: 'place', seriesId: 'series_bound', key: '2002' });
    });
    expect(getState().activeView).toBe('map');
    expect(getState().activeSeriesId).toBe('series_bound');
    const panel = await screen.findByTestId('map-entity-details-panel');
    expect(within(panel).getByRole('heading', { name: /^Second UAT/ })).toBeInTheDocument();
    // The map's code arrives lazily: the camera is read once the map has mounted.
    await waitFor(() => {
      expect(latestInteractiveMapProps?.center).toEqual([44.5, 25.5]);
      expect(latestInteractiveMapProps?.zoom).toBe(9);
    });
  });

  it('keeps the live camera across a reload and lets Show on map and explicit resets take over', async () => {
    const { updateFromOutside, rerender } = await renderEditableWorkspace({
      ...analysisState(), activeView: 'map', mapCenter: [45, 24], mapZoom: 7,
    }, { parseLikeStore: true });
    const firstMap = await screen.findByTestId('interactive-map');
    const move = latestInteractiveMapProps?.onViewChange as (center: [number, number], zoom: number) => void;
    act(() => move([46, 26], 11));
    rerender();
    // A pan is not sent back as a command to the map that emitted it.
    expect(latestInteractiveMapProps?.center).toEqual([45, 24]);

    mockSeriesDataResult = { ...mockSeriesDataResult, isLoading: true };
    rerender();
    expect(firstMap).not.toBeInTheDocument();
    mockSeriesDataResult = { ...mockSeriesDataResult, isLoading: false };
    rerender();
    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps).toMatchObject({ center: [46, 26], zoom: 11 });

    updateFromOutside((state) => ({ ...state, activeView: 'analytics' }));
    await screen.findByTestId('map-analysis-report');
    act(() => latestReportProps?.onShowOnMap({ kind: 'place', seriesId: 'series_bound', key: '2002' }));
    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps).toMatchObject({ center: [44.5, 25.5], zoom: 11 });
    updateFromOutside((state) => ({ ...state, mapCenter: [47, 25], mapZoom: 8 }));
    expect(latestInteractiveMapProps).toMatchObject({ center: [47, 25], zoom: 8 });
    updateFromOutside((state) => ({ ...state, mapCenter: undefined, mapZoom: undefined }));
    expect(latestInteractiveMapProps?.center).toBeUndefined();
    expect(latestInteractiveMapProps?.zoom).not.toBe(8);
  });

  it('shows a place on a series of no set: the set goes and that series is made active, in the same edit (Astra r1 6)', async () => {
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    expect(getState().activeGroupWorkspaceId).toBe('manual-map-groups');
    act(() => {
      // A series of no set: the editor shows the active set's series only, so the set is turned off for it.
      latestReportProps?.onShowOnMap({ kind: 'place', seriesId: 'series_first', key: '1001' });
    });
    expect(getState().activeView).toBe('map');
    expect(getState().activeSeriesId).toBe('series_first');
    expect(getState().activeGroupWorkspaceId).toBeUndefined();
    expect(within(await screen.findByTestId('map-entity-details-panel')).getByRole('heading', { name: /^Mapped UAT/ })).toBeInTheDocument();
  });

  it('offers no group pin on a series of no set while a set is active: the editor cannot show both (Astra r2)', async () => {
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    const canShow = latestReportProps?.canShowOnMap;
    expect(canShow).toBeDefined();
    expect(canShow?.({ kind: 'group', seriesId: 'series_first' })).toBe(false);
    expect(canShow?.({ kind: 'group', seriesId: 'series_grouped' })).toBe(true);
    expect(canShow?.({ kind: 'place', seriesId: 'series_first' })).toBe(true);
    // A group target it cannot show changes nothing, should one arrive.
    const before = getState();
    act(() => {
      latestReportProps?.onShowOnMap({ kind: 'group', seriesId: 'series_first', key: 'grp_north' });
    });
    expect(getState()).toBe(before);
  });

  it('shows a group on the map through its main member’s details', async () => {
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    const before = getState();
    act(() => {
      latestReportProps?.onShowOnMap({ kind: 'group', seriesId: 'series_grouped', key: 'grp_north' });
    });
    expect(getState().activeView).toBe('map');
    expect(hashOf(getState())).toBe(hashOf(before));
    const panel = await screen.findByTestId('map-entity-details-panel');
    expect(within(panel).getByRole('heading', { name: /^Mapped UAT/ })).toBeInTheDocument();
    expect(within(panel).getByText('In the group “North cluster”')).toBeInTheDocument();
    // The camera on the group's middle: 1001's square and 2002's.
    await waitFor(() => expect(latestInteractiveMapProps?.center).toEqual([45.5, 24.5]));
  });

  it('describes the values before the map’s value filters', async () => {
    const state = analysisState();
    const rule = createDeleteUndoState().valueFilters.rules[0]!;
    state.valueFilters.rules = [{ ...rule, enabled: true }];
    // The filter left one place of three; the unfiltered values have all three.
    const unfiltered = mockSeriesDataResult.valuesBySeriesId;
    Object.assign(mockSeriesDataResult, {
      unfilteredValuesBySeriesId: unfiltered,
      valuesBySeriesId: new Map([...unfiltered].map(([id, values]) => [id, new Map([...values].slice(0, 1))])),
    });
    await renderEditableWorkspace(state, { parseLikeStore: true });
    expect(latestReportProps?.input.hasValueFilters).toBe(true);
    expect(latestReportProps?.input.vectors.get('series_first')?.values.length).toBe(3);
  });

  it('has no groups to compare on a county map, and no Grupuri to turn on', async () => {
    const user = userEvent.setup();
    const state = analysisState();
    state.mapViewType = 'County';
    await renderEditableWorkspace(state, { parseLikeStore: true });
    expect(latestReportProps?.input.groups).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'Analysis settings' }));
    expect(within(await screen.findByRole('dialog')).getByRole('switch', { name: /Groups/ })).toBeDisabled();
  });

  it('draws the map’s colours under the series analysed only at the level the map colours them (maths round 2, M-9)', async () => {
    // The set's groups are coloured by their values (render units): the grouped series gets the band ...
    mockRouterSearch = { aSeries: 'series_grouped' };
    const grouped = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    expect(latestReportProps?.input.classBand.kind).not.toBe('none');
    grouped.unmount();
    // ... a per-UAT series of the set, coloured by its groups' totals on the map, gets none.
    mockRouterSearch = { aSeries: 'series_bound' };
    seriesData('series_bound');
    const state = analysisState();
    state.activeSeriesId = 'series_bound';
    const bound = await renderEditableWorkspace(state, { parseLikeStore: true });
    expect(latestReportProps?.input.classBand).toEqual({ kind: 'none' });
    bound.unmount();
    // With no group set the map colours every UAT by its own value: a per-UAT series gets the band.
    mockRouterSearch = { aSeries: 'series_first' };
    seriesData('series_first');
    // With no render units the map's fill is read from the active series' own values.
    mockSeriesDataResult = { ...mockSeriesDataResult, activeValues: mockSeriesDataResult.valuesBySeriesId.get('series_first') };
    const ungrouped = analysisState();
    ungrouped.activeGroupWorkspaceId = undefined;
    ungrouped.activeSeriesId = 'series_first';
    const { getState } = await renderEditableWorkspace(ungrouped, { parseLikeStore: true });
    expect(getState().activeGroupWorkspaceId).toBeUndefined();
    expect(getState().activeSeriesId).toBe('series_first');
    expect(latestReportProps?.input.classBand.kind).not.toBe('none');
  });

  it('offers Grupuri on a UAT map with an active group set', async () => {
    const user = userEvent.setup();
    await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    await user.click(screen.getByRole('button', { name: 'Analysis settings' }));
    expect(within(await screen.findByRole('dialog')).getByRole('switch', { name: /Groups/ })).toBeEnabled();
  });

  it('opens a place without a boundary anyway, as the table does, without moving the camera', async () => {
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    act(() => {
      latestReportProps?.onShowOnMap({ kind: 'place', seriesId: 'series_grouped', key: '9999' });
    });
    expect(getState().activeView).toBe('map');
    const panel = await screen.findByTestId('map-entity-details-panel');
    expect(within(panel).getByRole('heading', { name: 'Selected UAT' })).toBeInTheDocument();
    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps?.center).toBeUndefined();
  });

  it('closes the previous details for a group without members', async () => {
    const state = analysisState();
    state.groupWorkspaces[0]!.groups.push({ id: 'grp_empty', label: 'Empty cluster', memberSirutaCodes: [] } as (typeof state.groupWorkspaces)[number]['groups'][number]);
    await renderEditableWorkspace(state, { parseLikeStore: true });
    const show = latestReportProps!.onShowOnMap;
    act(() => {
      show({ kind: 'place', seriesId: 'series_grouped', key: '1001' });
    });
    await screen.findByTestId('map-entity-details-panel');
    act(() => {
      show({ kind: 'group', seriesId: 'series_grouped', key: 'grp_empty' });
    });
    await waitFor(() => expect(screen.queryByTestId('map-entity-details-panel')).not.toBeInTheDocument());
  });

  it('only switches the view on a read-only map', async () => {
    const { MapAnalyticsWorkspace } = await import('./map-analytics-workspace');
    let latest = analysisState();
    function ReadOnlyHarness() {
      const [state, setState] = useState(latest);
      latest = state;
      return (
        <MapAnalyticsWorkspace
          mode="owner"
          mapState={state}
          setMapState={(updater) => setState((previous) => (typeof updater === 'function' ? updater(previous) : updater))}
          capabilities={{ readOnly: true }}
        />
      );
    }
    render(<ReadOnlyHarness />);
    await settleAnalysisView();
    const before = latest;
    act(() => {
      latestReportProps?.onShowOnMap({ kind: 'place', seriesId: 'series_bound', key: '2002' });
    });
    await screen.findByTestId('interactive-map');
    expect(latest.activeView).toBe('map');
    expect(latest.activeSeriesId).toBe(before.activeSeriesId);
    expect(screen.queryByTestId('map-entity-details-panel')).not.toBeInTheDocument();
    expect(latestInteractiveMapProps?.center).toBeUndefined();
  });

  it('does nothing for a series the map does not have', async () => {
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    const before = getState();
    act(() => {
      latestReportProps?.onShowOnMap({ kind: 'place', seriesId: 'series_gone', key: '1001' });
    });
    expect(getState()).toBe(before);
    expect(screen.queryByTestId('map-entity-details-panel')).not.toBeInTheDocument();
  });

  it('drops the reader’s key that overrode a default the author changes, so the new default shows', async () => {
    const user = userEvent.setup();
    mockRouterSearch = { aK: 1.5, aSeries: 'series_first', aScale: 'log', aVs: 'series_second', other: 'kept' };
    const { getState } = await renderEditableWorkspace(analysisState(), { parseLikeStore: true });
    await user.click(screen.getByRole('button', { name: 'Analysis settings' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: 'Moderate' }));
    expect(getState().analysisReport.unusualK).toBe(2);
    const navigation = navigateMock.mock.lastCall?.[0] as {
      replace: boolean;
      search: (previous: Record<string, unknown>) => Record<string, unknown>;
    };
    expect(navigation.replace).toBe(true);
    expect(navigation.search(mockRouterSearch)).toEqual({ aK: undefined, aSeries: 'series_first', aScale: 'log', aVs: 'series_second', other: 'kept' });
  });
});
