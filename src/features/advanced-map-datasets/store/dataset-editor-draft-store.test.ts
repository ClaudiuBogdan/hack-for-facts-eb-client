import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createEmptyAdvancedMapDatasetDraft,
  type AdvancedMapDatasetReferenceRow,
} from '@/features/advanced-map-datasets/types';
import {
  getAdvancedMapDatasetDraftStorageKey,
  migrateAdvancedMapDatasetDraftStorage,
  useDatasetEditorDraftStore,
} from './dataset-editor-draft-store';

const referenceRows: AdvancedMapDatasetReferenceRow[] = [
  {
    uatId: 'uat-1',
    cui: '123',
    sirutaCode: '1001',
    name: 'Alpha',
    countyName: 'CJ',
    countyCode: 'CJ',
    isCounty: false,
  },
];

function readPersistedDraftStorage(resourceKey: string): string | null {
  return window.sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(resourceKey));
}

describe('dataset-editor-draft-store', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  afterEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('creates an empty draft with a stable storage key', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-1', referenceRows);

    expect(draft.resourceKey).toBe('resource-1');
    expect(getAdvancedMapDatasetDraftStorageKey('resource-1')).toBe('ama-dataset-draft:resource-1');
  });

  it('migrates persisted draft storage between resource keys', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-a', referenceRows);
    draft.title = 'Series';
    draft.metadata.title = 'Series';
    draft.unit = 'RON';
    draft.metadata.unit = 'RON';
    const fromKey = getAdvancedMapDatasetDraftStorageKey('resource-a');
    const toKey = getAdvancedMapDatasetDraftStorageKey('resource-b');

    window.sessionStorage.setItem(fromKey, JSON.stringify({ state: draft, version: 1 }));
    migrateAdvancedMapDatasetDraftStorage('resource-a', 'resource-b');

    expect(window.sessionStorage.getItem(fromKey)).toBeNull();
    expect(window.sessionStorage.getItem(toKey)).toContain('"resourceKey":"resource-b"');
  });

  it('rebinds persistence to the new storage key after migration', () => {
    const fromResourceKey = 'draft:migration';
    const toResourceKey = 'dataset:migration';

    const { result: sourceResult, unmount: unmountSource } = renderHook(() => ({
      title: useDatasetEditorDraftStore(fromResourceKey, (state) => state.title),
      updateDraft: useDatasetEditorDraftStore(fromResourceKey, (state) => state.updateDraft),
    }));

    act(() => {
      sourceResult.current.updateDraft((draft) => ({
        ...draft,
        title: 'Before migration',
        unit: 'RON',
        metadata: {
          ...draft.metadata,
          title: 'Before migration',
          unit: 'RON',
        },
      }));
    });

    expect(readPersistedDraftStorage(fromResourceKey)).toContain('"title":"Before migration"');

    act(() => {
      migrateAdvancedMapDatasetDraftStorage(fromResourceKey, toResourceKey);
    });

    expect(readPersistedDraftStorage(fromResourceKey)).toBeNull();
    expect(readPersistedDraftStorage(toResourceKey)).toContain('"resourceKey":"dataset:migration"');

    unmountSource();

    const { result: migratedResult } = renderHook(() => ({
      title: useDatasetEditorDraftStore(toResourceKey, (state) => state.title),
      updateDraft: useDatasetEditorDraftStore(toResourceKey, (state) => state.updateDraft),
      clearDraft: useDatasetEditorDraftStore(toResourceKey, (state) => state.clearDraft),
    }));

    expect(migratedResult.current.title).toBe('Before migration');

    act(() => {
      migratedResult.current.updateDraft((draft) => ({
        ...draft,
        title: 'After migration',
        metadata: {
          ...draft.metadata,
          title: 'After migration',
        },
      }));
    });

    expect(readPersistedDraftStorage(fromResourceKey)).toBeNull();
    expect(readPersistedDraftStorage(toResourceKey)).toContain('"title":"After migration"');

    act(() => {
      migratedResult.current.clearDraft();
    });

    expect(readPersistedDraftStorage(fromResourceKey)).toBeNull();
    expect(readPersistedDraftStorage(toResourceKey)).toBeNull();
  });

  it('exposes the store state through the hook selector', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-hook', referenceRows);
    draft.title = 'Series';
    draft.metadata.title = 'Series';
    draft.unit = 'RON';
    draft.metadata.unit = 'RON';
    const storageKey = getAdvancedMapDatasetDraftStorageKey('resource-hook');
    window.sessionStorage.setItem(storageKey, JSON.stringify({ state: draft, version: 1 }));

    const { result } = renderHook(() =>
      useDatasetEditorDraftStore('resource-hook', (state) => state.title)
    );

    expect(result.current).toBe('Series');
  });

  it('restores persisted rows when the bootstrap store starts empty', () => {
    const draft = createEmptyAdvancedMapDatasetDraft('resource-rows', referenceRows);
    const populatedRow = {
      ...referenceRows[0],
      valueNumber: '42',
      valueJson: null,
      value: '42',
      rawValue: '42',
      valueText: '42',
      source: 'manual' as const,
      importedFrom: 'manual' as const,
      isEmpty: false,
      parsedNumericValue: 42,
      validationMessage: null,
      validationError: null,
    };
    draft.rows = [populatedRow];
    draft.rowsBySirutaCode = {
      [populatedRow.sirutaCode]: populatedRow,
    };

    window.sessionStorage.setItem(
      getAdvancedMapDatasetDraftStorageKey('resource-rows'),
      JSON.stringify({ state: draft, version: 1 })
    );

    const { result } = renderHook(() =>
      useDatasetEditorDraftStore('resource-rows', (state) => state.rows)
    );

    expect(result.current).toEqual([expect.objectContaining({
      sirutaCode: '1001',
      rawValue: '42',
      parsedNumericValue: 42,
    })]);
  });

  it('persists row edits without duplicating rowsBySirutaCode', () => {
    const { result } = renderHook(() => ({
      updateDraft: useDatasetEditorDraftStore('resource-persist-shape', (state) => state.updateDraft),
    }));

    act(() => {
      result.current.updateDraft((draft) => {
        const populatedRow = {
          ...referenceRows[0],
          valueNumber: '42',
          valueJson: null,
          value: '42',
          rawValue: '42',
          valueText: '42',
          source: 'manual' as const,
          importedFrom: 'manual' as const,
          isEmpty: false,
          parsedNumericValue: 42,
          validationMessage: null,
          validationError: null,
        };

        return {
          ...draft,
          rows: [populatedRow],
          rowsBySirutaCode: {
            [populatedRow.sirutaCode]: populatedRow,
          },
        };
      });
    });

    const persisted = readPersistedDraftStorage('resource-persist-shape');

    expect(persisted).toContain('"rows"');
    expect(persisted).not.toContain('"rowsBySirutaCode"');
  });

  it('a new draft survives in localStorage; a saved series’ edits stay in sessionStorage', () => {
    const draftKey = JSON.stringify(['u1', 'draft:kept']);
    const datasetKey = JSON.stringify(['u1', 'dataset:kept']);
    const { result } = renderHook(() => ({
      updateDraft: useDatasetEditorDraftStore(draftKey, (state) => state.updateDraft),
      updateDataset: useDatasetEditorDraftStore(datasetKey, (state) => state.updateDraft),
    }));

    act(() => {
      result.current.updateDraft((draft) => ({ ...draft, title: 'Ciornă' }));
      result.current.updateDataset((draft) => ({ ...draft, title: 'Salvată' }));
    });

    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(draftKey))).toContain('"title":"Ciornă"');
    expect(window.sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(draftKey))).toBeNull();
    expect(window.sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(datasetKey))).toContain('"title":"Salvată"');
    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(datasetKey))).toBeNull();
  });

  it('a new draft is kept only while it holds a title or a value', () => {
    const draftKey = JSON.stringify(['u1', 'draft:empty']);
    const storedDraftKeys = () =>
      Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index)).filter((key) => key?.startsWith('ama-dataset-draft:'));
    const { result } = renderHook(() => ({
      replaceDraft: useDatasetEditorDraftStore(draftKey, (state) => state.replaceDraft),
      updateDraft: useDatasetEditorDraftStore(draftKey, (state) => state.updateDraft),
    }));

    act(() => {
      result.current.replaceDraft(createEmptyAdvancedMapDatasetDraft(draftKey, referenceRows));
    });
    expect(storedDraftKeys()).toEqual([]);

    act(() => {
      result.current.updateDraft((draft) => ({ ...draft, title: 'Șomaj' }));
    });
    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(draftKey))).toContain('"title":"Șomaj"');

    act(() => {
      result.current.updateDraft((draft) => ({ ...draft, title: '  ' }));
    });
    expect(storedDraftKeys()).toEqual([]);
  });

  it('a new draft with only a description, or only values, keeps its key', () => {
    const describedKey = JSON.stringify(['u1', 'draft:described']);
    const filledKey = JSON.stringify(['u1', 'draft:filled']);
    const populatedRow = {
      ...referenceRows[0],
      valueNumber: '42',
      valueJson: null,
      value: '42',
      rawValue: '42',
      valueText: '42',
      source: 'manual' as const,
      importedFrom: 'manual' as const,
      isEmpty: false,
      parsedNumericValue: 42,
      validationMessage: null,
      validationError: null,
    };
    const { result } = renderHook(() => ({
      describe: useDatasetEditorDraftStore(describedKey, (state) => state.updateDraft),
      fill: useDatasetEditorDraftStore(filledKey, (state) => state.updateDraft),
    }));

    act(() => {
      result.current.describe((draft) => ({ ...draft, description: 'Rata șomajului' }));
      result.current.fill((draft) => ({ ...draft, rows: [populatedRow], rowsBySirutaCode: { [populatedRow.sirutaCode]: populatedRow } }));
    });

    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(describedKey))).toContain('"description":"Rata șomajului"');
    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(filledKey))).toContain('"sirutaCode":"1001"');
  });

  it('a draft of no account yet stays in sessionStorage: nothing could list or clean it', () => {
    const anonymousKey = JSON.stringify([null, 'draft:anon']);
    const { result } = renderHook(() => useDatasetEditorDraftStore(anonymousKey, (state) => state.updateDraft));

    act(() => {
      result.current((draft) => ({ ...draft, title: 'Fără cont' }));
    });

    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(anonymousKey))).toBeNull();
    expect(window.sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(anonymousKey))).toContain('"title":"Fără cont"');
  });

  it('saving a draft moves it from localStorage to the series’ sessionStorage key', () => {
    const draftKey = JSON.stringify(['u1', 'draft:saved']);
    const datasetKey = JSON.stringify(['u1', 'dataset:d1']);
    const { result, unmount } = renderHook(() => useDatasetEditorDraftStore(draftKey, (state) => state.updateDraft));
    act(() => {
      result.current((draft) => ({ ...draft, title: 'Șomaj' }));
    });
    unmount();

    migrateAdvancedMapDatasetDraftStorage(draftKey, datasetKey);

    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(draftKey))).toBeNull();
    expect(window.sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(datasetKey))).toContain('"title":"Șomaj"');
    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(datasetKey))).toBeNull();
  });

  it('clearing a new draft removes its localStorage key', () => {
    const draftKey = JSON.stringify(['u1', 'draft:cleared']);
    const { result } = renderHook(() => ({
      updateDraft: useDatasetEditorDraftStore(draftKey, (state) => state.updateDraft),
      clearDraft: useDatasetEditorDraftStore(draftKey, (state) => state.clearDraft),
    }));
    act(() => {
      result.current.updateDraft((draft) => ({ ...draft, title: 'De șters' }));
    });
    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(draftKey))).not.toBeNull();

    act(() => {
      result.current.clearDraft();
    });

    expect(window.localStorage.getItem(getAdvancedMapDatasetDraftStorageKey(draftKey))).toBeNull();
  });

  it('preserves a null updatedAt when replacing with an empty bootstrap draft', () => {
    const { result } = renderHook(() => {
      const updatedAt = useDatasetEditorDraftStore('resource-bootstrap', (state) => state.updatedAt);
      const replaceDraft = useDatasetEditorDraftStore('resource-bootstrap', (state) => state.replaceDraft);

      return { updatedAt, replaceDraft };
    });

    expect(result.current.updatedAt).toBeNull();

    act(() => {
      result.current.replaceDraft(
        createEmptyAdvancedMapDatasetDraft('resource-bootstrap', referenceRows)
      );
    });

    expect(result.current.updatedAt).toBeNull();
  });
});
