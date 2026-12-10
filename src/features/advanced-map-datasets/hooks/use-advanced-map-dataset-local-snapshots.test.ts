import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyAdvancedMapDatasetDraft, toSerializableAdvancedMapDatasetDraft, type AdvancedMapDatasetDraft, type AdvancedMapDatasetReferenceRow } from '@/features/advanced-map-datasets/types';
import { useDatasetEditorDraftStore } from '@/features/advanced-map-datasets/store/dataset-editor-draft-store';
import { useAdvancedMapDatasetLocalSnapshots } from './use-advanced-map-dataset-local-snapshots';

vi.mock('@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db', () => ({
  listLocalDatasetSnapshots: vi.fn(async () => []),
  createLocalDatasetSnapshot: vi.fn(async () => ({ id: 1 })),
  updateLocalDatasetSnapshot: vi.fn(async () => ({ id: 1 })),
  getLocalDatasetSnapshot: vi.fn(async () => undefined),
  deleteLocalDatasetSnapshot: vi.fn(async () => undefined),
  clearLocalDatasetSnapshots: vi.fn(async () => undefined),
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

vi.mock('@/features/advanced-map-datasets/types', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/advanced-map-datasets/types')>();
  return { ...actual, toSerializableAdvancedMapDatasetDraft: vi.fn(actual.toSerializableAdvancedMapDatasetDraft) };
});

const referenceRows: AdvancedMapDatasetReferenceRow[] = [
  { uatId: 'u1', cui: 'c1', sirutaCode: '100004', name: 'Alba Iulia', countyName: 'Alba' },
  { uatId: 'u2', cui: 'c2', sirutaCode: '100013', name: 'Victoria', countyName: 'Iași' },
];

function draftWith({ resourceKey, title = '', value = '' }: { readonly resourceKey: string; readonly title?: string; readonly value?: string }): AdvancedMapDatasetDraft {
  const empty = createEmptyAdvancedMapDatasetDraft(resourceKey, referenceRows);
  const rows = empty.rows.map((row) => (row.sirutaCode === '100004' ? { ...row, valueNumber: value, rawValue: value, valueText: value, value } : row));
  return { ...empty, title, rows, rowsBySirutaCode: Object.fromEntries(rows.map((row) => [row.sirutaCode, row])) };
}

function renderSnapshots(draft: AdvancedMapDatasetDraft) {
  return renderHook((props: { readonly draft: AdvancedMapDatasetDraft }) => useAdvancedMapDatasetLocalSnapshots({ resourceKey: props.draft.resourceKey, draft: props.draft }), {
    initialProps: { draft },
  });
}

describe('useAdvancedMapDatasetLocalSnapshots', () => {
  beforeEach(() => {
    vi.mocked(toSerializableAdvancedMapDatasetDraft).mockClear();
  });

  it('a restored new draft with content is unsaved', () => {
    const { result } = renderSnapshots(draftWith({ resourceKey: JSON.stringify(['u1', 'draft:a']), title: 'Șomaj', value: '12,5' }));

    expect(result.current.isDirty).toBe(true);
  });

  it('a draft of no account yet with content is unsaved too', () => {
    const { result } = renderSnapshots(draftWith({ resourceKey: JSON.stringify([null, 'draft:a']), value: '3' }));

    expect(result.current.isDirty).toBe(true);
  });

  it('an empty new draft is not unsaved', () => {
    const { result } = renderSnapshots(draftWith({ resourceKey: JSON.stringify(['u1', 'draft:b']) }));

    expect(result.current.isDirty).toBe(false);
  });

  it('a saved series opens as saved, and an edit makes it unsaved', () => {
    const resourceKey = JSON.stringify(['u1', 'dataset:d1']);
    const { result, rerender } = renderSnapshots(draftWith({ resourceKey, title: 'Șomaj', value: '12,5' }));

    expect(result.current.isDirty).toBe(false);

    rerender({ draft: draftWith({ resourceKey, title: 'Șomaj', value: '13' }) });

    expect(result.current.isDirty).toBe(true);
  });

  it('does not serialise the draft on each edit, only when it writes a version', () => {
    const resourceKey = JSON.stringify(['u1', 'dataset:d2']);
    const { rerender } = renderSnapshots(draftWith({ resourceKey, value: '1' }));
    rerender({ draft: draftWith({ resourceKey, value: '2' }) });
    rerender({ draft: draftWith({ resourceKey, value: '3' }) });

    expect(toSerializableAdvancedMapDatasetDraft).not.toHaveBeenCalled();
  });

  it('isDirtyNow compares the draft in the store now, not the last render, with the baseline', () => {
    const resourceKey = JSON.stringify(['u1', 'dataset:d3']);
    const saved = draftWith({ resourceKey, title: 'Șomaj', value: '1' });
    const { result } = renderSnapshots(saved);
    const replaceDraft = renderHook(() => useDatasetEditorDraftStore(resourceKey, (state) => state.replaceDraft)).result.current;
    act(() => replaceDraft(saved));
    expect(result.current.isDirtyNow()).toBe(false);

    act(() => replaceDraft(draftWith({ resourceKey, title: 'Șomaj', value: '2' })));
    expect(result.current.isDirtyNow()).toBe(true);
    expect(result.current.isDirty).toBe(false);
  });
});
