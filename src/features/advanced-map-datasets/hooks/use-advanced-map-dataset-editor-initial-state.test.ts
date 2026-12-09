import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas';
import {
  createEmptyAdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetReferenceRow,
} from '@/features/advanced-map-datasets/types';
import { createComparableAdvancedMapDatasetDraftHash } from '@/features/advanced-map-datasets/utils/draft';
import { useAdvancedMapDatasetEditorInitialState } from './use-advanced-map-dataset-editor-initial-state';

const {
  getLatestLocalDatasetSnapshotMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  getLatestLocalDatasetSnapshotMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock('@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db', () => ({
  getLatestLocalDatasetSnapshot: getLatestLocalDatasetSnapshotMock,
}));

vi.mock('sonner', () => ({
  toast: {
    error: toastErrorMock,
  },
}));

const referenceRows: AdvancedMapDatasetReferenceRow[] = [
  {
    uatId: 'uat-1',
    cui: '1001',
    sirutaCode: '1001',
    name: 'Alpha',
    levelName: 'Comuna',
    countyName: 'Cluj',
    countyCode: 'CJ',
    isCounty: false,
  },
];

function createDatasetDetail(): AdvancedMapDatasetDetail {
  return {
    id: 'dataset-1',
    userId: 'user-1',
    publicId: 'public-1',
    title: 'Server dataset',
    description: 'Loaded from API',
    markdown: 'Server markdown',
    markdownText: 'Server markdown',
    unit: 'lei',
    visibility: 'private',
    rowCount: 1,
    referenceCount: 1,
    replacedAt: null,
    createdAt: '2026-04-10T09:00:00.000Z',
    updatedAt: '2026-04-10T10:00:00.000Z',
    rows: [
      {
        sirutaCode: '1001',
        valueNumber: '42',
        valueJson: null,
      },
    ],
  };
}

interface InitialStateHookProps {
  mode: 'new' | 'edit';
  resourceKey: string;
  draft: AdvancedMapDatasetDraft;
  datasetQueryData?: AdvancedMapDatasetDetail;
}

function renderInitialStateHook(options: {
  mode?: 'new' | 'edit';
  resourceKey?: string;
  draft: AdvancedMapDatasetDraft;
  datasetQueryData?: AdvancedMapDatasetDetail;
}) {
  const setDraft = vi.fn();
  const setBaselineFromHash = vi.fn();
  const setIsInitialStateResolved = vi.fn();

  const { rerender } = renderHook<void, InitialStateHookProps>(
    (props) =>
      useAdvancedMapDatasetEditorInitialState({
        mode: props.mode,
        resourceKey: props.resourceKey,
        datasetQueryData: props.datasetQueryData,
        referenceRows,
        isDatasetQueryFetching: false,
        draft: props.draft,
        draftUpdatedAt: props.draft.updatedAt,
        isLoaded: true,
        isSignedIn: true,
        setDraft,
        setBaselineFromHash,
        setIsInitialStateResolved,
      }),
    {
      initialProps: {
        mode: options.mode ?? 'edit',
        resourceKey: options.resourceKey ?? 'dataset:dataset-1',
        draft: options.draft,
        datasetQueryData: options.datasetQueryData,
      },
    }
  );

  return {
    rerender,
    setDraft,
    setBaselineFromHash,
    setIsInitialStateResolved,
  };
}

describe('useAdvancedMapDatasetEditorInitialState', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prefers server data over a newer empty bootstrap draft', async () => {
    const draft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    draft.updatedAt = '2026-04-10T10:30:00.000Z';
    getLatestLocalDatasetSnapshotMock.mockResolvedValue(null);

    const { setDraft } = renderInitialStateHook({
      draft,
      datasetQueryData: createDatasetDetail(),
    });

    await waitFor(() => expect(setDraft).toHaveBeenCalledTimes(1));

    expect(setDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({
        datasetId: 'dataset-1',
        title: 'Server dataset',
        description: 'Loaded from API',
        unit: 'lei',
      })
    );
    expect(setDraft.mock.calls[0]?.[0].rowsBySirutaCode['1001']?.rawValue).toBe('42');
  });

  it('ignores a newer empty local snapshot shell', async () => {
    const draft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    const emptySnapshotDraft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    emptySnapshotDraft.updatedAt = '2026-04-10T10:45:00.000Z';
    getLatestLocalDatasetSnapshotMock.mockResolvedValue({
      id: 1,
      resourceKey: 'dataset:dataset-1',
      createdAt: '2026-04-10T10:45:00.000Z',
      updatedAt: '2026-04-10T10:45:00.000Z',
      source: 'auto',
      description: null,
      draft: emptySnapshotDraft,
      comparableHash: 'empty-snapshot',
    });

    const { setDraft } = renderInitialStateHook({
      draft,
      datasetQueryData: createDatasetDetail(),
    });

    await waitFor(() => expect(setDraft).toHaveBeenCalledTimes(1));

    expect(setDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({
        datasetId: 'dataset-1',
        title: 'Server dataset',
      })
    );
    expect(setDraft.mock.calls[0]?.[0].rowsBySirutaCode['1001']?.rawValue).toBe('42');
  });

  it('still restores a newer meaningful local snapshot', async () => {
    const draft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    const snapshotDraft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    snapshotDraft.title = 'Local draft';
    snapshotDraft.metadata.title = 'Local draft';
    snapshotDraft.rows = snapshotDraft.rows.map((row) =>
      row.sirutaCode === '1001'
        ? {
            ...row,
            value: '99',
            rawValue: '99',
            valueText: '99',
            source: 'manual',
            importedFrom: 'manual',
            isEmpty: false,
            parsedNumericValue: 99,
          }
        : row
    );
    snapshotDraft.rowsBySirutaCode = Object.fromEntries(snapshotDraft.rows.map((row) => [row.sirutaCode, row]));
    snapshotDraft.updatedAt = '2026-04-10T10:45:00.000Z';

    getLatestLocalDatasetSnapshotMock.mockResolvedValue({
      id: 2,
      resourceKey: 'dataset:dataset-1',
      createdAt: '2026-04-10T10:45:00.000Z',
      updatedAt: '2026-04-10T10:45:00.000Z',
      source: 'auto',
      description: null,
      draft: snapshotDraft,
      comparableHash: 'meaningful-snapshot',
    });

    const { setDraft } = renderInitialStateHook({
      draft,
      datasetQueryData: createDatasetDetail(),
    });

    await waitFor(() => expect(setDraft).toHaveBeenCalledTimes(1));

    expect(setDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: 'Local draft',
      })
    );
    expect(setDraft.mock.calls[0]?.[0].rowsBySirutaCode['1001']?.rawValue).toBe('99');
  });

  it('leaves the readiness of a new data series to the page', async () => {
    const draft = createEmptyAdvancedMapDatasetDraft('["user-1","draft:new-1"]', referenceRows);
    getLatestLocalDatasetSnapshotMock.mockResolvedValue(null);

    const { rerender, setDraft, setIsInitialStateResolved } = renderInitialStateHook({
      mode: 'new',
      resourceKey: '[null,"draft:new-1"]',
      draft,
    });

    rerender({ mode: 'new', resourceKey: '["user-1","draft:new-1"]', draft });

    await Promise.resolve();
    expect(setIsInitialStateResolved).not.toHaveBeenCalled();
    expect(setDraft).not.toHaveBeenCalled();
    expect(getLatestLocalDatasetSnapshotMock).not.toHaveBeenCalled();
  });

  it('resets an edited data series when its key changes and resolves it once the dataset arrives', async () => {
    const draft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    const datasetDetail = createDatasetDetail();
    getLatestLocalDatasetSnapshotMock.mockResolvedValue(null);

    const { rerender, setDraft, setIsInitialStateResolved } = renderInitialStateHook({
      mode: 'edit',
      resourceKey: '[null,"dataset:dataset-1"]',
      draft,
    });

    expect(setIsInitialStateResolved).toHaveBeenLastCalledWith(false);

    rerender({ mode: 'edit', resourceKey: '["user-1","dataset:dataset-1"]', draft });

    expect(setIsInitialStateResolved).toHaveBeenLastCalledWith(false);
    expect(setDraft).not.toHaveBeenCalled();

    rerender({ mode: 'edit', resourceKey: '["user-1","dataset:dataset-1"]', draft, datasetQueryData: datasetDetail });

    await waitFor(() => expect(setIsInitialStateResolved).toHaveBeenLastCalledWith(true));
    expect(setDraft).toHaveBeenCalledTimes(1);
    expect(setDraft.mock.calls[0]?.[0]).toMatchObject({ datasetId: 'dataset-1', title: 'Server dataset' });

    rerender({ mode: 'edit', resourceKey: '["user-2","dataset:dataset-1"]', draft, datasetQueryData: datasetDetail });

    expect(setIsInitialStateResolved).toHaveBeenLastCalledWith(false);
    await waitFor(() => expect(setIsInitialStateResolved).toHaveBeenLastCalledWith(true));
    expect(setDraft).toHaveBeenCalledTimes(2);
  });

  it('opens a saved value in the form the field shows, and as saved', async () => {
    const draft = createEmptyAdvancedMapDatasetDraft('dataset:dataset-1', referenceRows);
    getLatestLocalDatasetSnapshotMock.mockResolvedValue(null);

    const { setDraft, setBaselineFromHash } = renderInitialStateHook({
      draft,
      datasetQueryData: { ...createDatasetDetail(), rows: [{ sirutaCode: '1001', valueNumber: '1.234', valueJson: null }] },
    });

    await waitFor(() => expect(setDraft).toHaveBeenCalledTimes(1));
    const opened = setDraft.mock.calls[0]?.[0] as AdvancedMapDatasetDraft;
    expect(opened.rowsBySirutaCode['1001']).toMatchObject({ valueNumber: '1,234', parsedNumericValue: 1.234 });
    expect(setBaselineFromHash).toHaveBeenCalledWith(createComparableAdvancedMapDatasetDraftHash(opened));
  });
});
