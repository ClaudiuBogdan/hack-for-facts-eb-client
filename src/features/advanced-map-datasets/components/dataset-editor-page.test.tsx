import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { StrictMode, type ReactNode } from 'react';
import {
  createAdvancedMapDataset,
  replaceAdvancedMapDatasetRows,
  type AdvancedMapDatasetCreateInput,
  type AdvancedMapDatasetReplaceRowsInput,
} from '@/features/advanced-map-datasets/api/advanced-map-datasets-api';
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas';
import type { AdvancedMapDatasetUatDirectory } from '@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory';
import {
  consumeDatasetCloneHandoff,
  createDatasetCloneHandoff,
} from '@/features/advanced-map-datasets/store/dataset-clone-handoff';
import { getAdvancedMapDatasetDraftStorageKey } from '@/features/advanced-map-datasets/store/dataset-editor-draft-store';
import {
  createEmptyAdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraftRow,
  type AdvancedMapDatasetReferenceRow,
} from '@/features/advanced-map-datasets/types';
import { AdvancedMapDatasetEditorPage } from './dataset-editor-page';

interface MockAuthState {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: { id: string } | null;
}

const mocks = vi.hoisted(() => ({
  auth: { current: { isLoaded: true, isSignedIn: true, user: { id: 'user-1' } } as MockAuthState },
  uatDirectory: { current: undefined as AdvancedMapDatasetUatDirectory | undefined },
  datasetDetail: { current: undefined as AdvancedMapDatasetDetail | undefined },
  datasetError: { current: null as (Error & { status?: number }) | null },
  uatError: { current: null as Error | null },
  datasetRefetch: vi.fn(),
  uatRefetch: vi.fn(),
  navigate: vi.fn(),
  createMutateAsync: vi.fn(),
  replaceRowsMutateAsync: vi.fn(),
  updateMetadataMutateAsync: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
}));

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => mocks.navigate,
  useBlocker: () => ({ status: 'idle', reset: vi.fn(), proceed: vi.fn() }),
  Link: ({ children, to }: Readonly<{ children: ReactNode; to: string }>) => <a href={to}>{children}</a>,
  useCanGoBack: () => false,
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, key: index, start: index * 52, size: 52 })),
    getTotalSize: () => count * 52,
    measure: () => undefined,
  }),
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => mocks.auth.current,
  hasAuthSession: async () => true,
  AuthSignInButton: ({ children }: Readonly<{ children: ReactNode }>) => <>{children}</>,
}));

vi.mock('@/config/env', () => ({
  env: {
    VITE_APP_VERSION: '1.0.0-test',
    VITE_APP_NAME: 'Transparenta',
    VITE_APP_ENVIRONMENT: 'test',
    VITE_API_URL: 'http://localhost:3000',
    NODE_ENV: 'test',
    VITE_POSTHOG_ENABLED: false,
    VITE_SENTRY_ENABLED: false,
    VITE_SENTRY_FEEDBACK_ENABLED: false,
    VITE_CLERK_PUBLISHABLE_KEY: undefined,
    VITE_CAMPAIGN_SELF_SEND_CC_EMAILS: undefined,
  },
  getSiteUrl: () => 'http://localhost:3000',
  getApiBaseUrl: () => 'https://api.example.test',
  isNgoRegistryEnabled: () => false,
}));

vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    warning: mocks.toastWarning,
  },
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: Readonly<{ open: boolean; children: ReactNode }>) => (open ? <div role="dialog">{children}</div> : null),
  DialogContent: ({ children }: Readonly<{ children: ReactNode }>) => <div>{children}</div>,
  DialogHeader: ({ children }: Readonly<{ children: ReactNode }>) => <div>{children}</div>,
  DialogTitle: ({ children }: Readonly<{ children: ReactNode }>) => <h2>{children}</h2>,
  DialogDescription: ({ children }: Readonly<{ children: ReactNode }>) => <p>{children}</p>,
  DialogFooter: ({ children }: Readonly<{ children: ReactNode }>) => <div>{children}</div>,
}));

vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-datasets', () => ({
  useAdvancedMapDatasetOwnerDetailQuery: (_datasetId: string, enabled: boolean) => ({
    data: enabled ? mocks.datasetDetail.current : undefined,
    isFetching: false,
    isLoading: false,
    error: enabled ? mocks.datasetError.current : null,
    refetch: mocks.datasetRefetch,
  }),
  useCreateAdvancedMapDatasetMutation: () => ({ mutateAsync: mocks.createMutateAsync, isPending: false }),
  useReplaceAdvancedMapDatasetRowsMutation: () => ({ mutateAsync: mocks.replaceRowsMutateAsync, isPending: false }),
  useUpdateAdvancedMapDatasetMetadataMutation: () => ({ mutateAsync: mocks.updateMetadataMutateAsync, isPending: false }),
}));

vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory', () => ({
  useAdvancedMapDatasetUatDirectoryQuery: () => ({
    data: mocks.uatDirectory.current,
    error: mocks.uatError.current,
    refetch: mocks.uatRefetch,
  }),
}));

vi.mock('@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db', () => ({
  listLocalDatasetSnapshots: vi.fn(async () => []),
  getLatestLocalDatasetSnapshot: vi.fn(async () => null),
  getLocalDatasetSnapshot: vi.fn(async () => undefined),
  createLocalDatasetSnapshot: vi.fn(async () => ({ id: 1 })),
  updateLocalDatasetSnapshot: vi.fn(async () => ({ id: 1 })),
  deleteLocalDatasetSnapshot: vi.fn(async () => undefined),
  clearLocalDatasetSnapshots: vi.fn(async () => undefined),
  migrateLocalDatasetSnapshotsResourceKey: vi.fn(async () => undefined),
}));

vi.mock('@/features/advanced-map-datasets/components/dataset-editor-map-preview', () => ({
  DatasetEditorMapPreview: () => null,
}));

vi.mock('@/features/advanced-map-datasets/store/dataset-clone-handoff', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/advanced-map-datasets/store/dataset-clone-handoff')>();
  return {
    ...actual,
    consumeDatasetCloneHandoff: vi.fn(actual.consumeDatasetCloneHandoff),
  };
});

const USER_ID = 'user-1';
const SIGNED_IN: MockAuthState = { isLoaded: true, isSignedIn: true, user: { id: USER_ID } };
const AUTH_PENDING: MockAuthState = { isLoaded: false, isSignedIn: false, user: null };

const referenceRows: AdvancedMapDatasetReferenceRow[] = [
  { uatId: 'uat-a', cui: '2001', sirutaCode: '1001', name: 'Alba', levelName: 'Comuna', countyName: 'Cluj', countyCode: 'CJ', isCounty: false },
  { uatId: 'uat-b', cui: '2002', sirutaCode: '1002', name: 'Bistra', levelName: 'Comuna', countyName: 'Cluj', countyCode: 'CJ', isCounty: false },
  { uatId: 'uat-c', cui: '2003', sirutaCode: '1003', name: 'Ciurila', levelName: 'Comuna', countyName: 'Cluj', countyCode: 'CJ', isCounty: false },
];

const uatDirectory: AdvancedMapDatasetUatDirectory = {
  rows: referenceRows,
  bySirutaCode: new Map(referenceRows.map((row) => [row.sirutaCode, row])),
};

let draftCounter = 0;

function nextResource(): string {
  draftCounter += 1;
  return `draft:page-test-${draftCounter}`;
}

function scopedResourceKey(resource: string, userId: string | null = USER_ID): string {
  return JSON.stringify([userId, resource]);
}

function createFilledRow(
  sirutaCode: string,
  valueNumber: string,
  valueJson: AdvancedMapDatasetDraftRow['valueJson'] = null
): AdvancedMapDatasetDraftRow {
  const referenceRow = referenceRows.find((row) => row.sirutaCode === sirutaCode);
  if (!referenceRow) {
    throw new Error(`Unknown test UAT ${sirutaCode}`);
  }

  return {
    ...referenceRow,
    valueNumber,
    valueJson,
    payloadDraft: null,
    value: valueNumber,
    rawValue: valueNumber,
    valueText: valueNumber,
    source: 'manual',
    importedFrom: 'manual',
    isEmpty: valueNumber === '' && valueJson === null,
    parsedNumericValue: valueNumber === '' ? null : Number(valueNumber),
    payloadValidationMessage: null,
    validationMessage: null,
    validationError: null,
  };
}

function createStoredDraft(
  resourceKey: string,
  input: { title?: string; rows?: AdvancedMapDatasetDraftRow[]; updatedAt?: string | null }
): AdvancedMapDatasetDraft {
  const draft = createEmptyAdvancedMapDatasetDraft(resourceKey);
  const title = input.title ?? '';
  const rows = input.rows ?? [];

  return {
    ...draft,
    title,
    metadata: { ...draft.metadata, title },
    rows,
    rowsBySirutaCode: Object.fromEntries(rows.map((row) => [row.sirutaCode, row])),
    updatedAt: input.updatedAt ?? null,
  };
}

function seedSessionDraft(resource: string, draft: AdvancedMapDatasetDraft): void {
  window.sessionStorage.setItem(
    getAdvancedMapDatasetDraftStorageKey(scopedResourceKey(resource)),
    JSON.stringify({ state: draft, version: 1 })
  );
}

interface RenderPageInput {
  mode?: 'new' | 'edit';
  resource: string;
  datasetId?: string;
  cloneRef?: string;
  strictMode?: boolean;
}

const onValuesViewChange = vi.fn();

function renderPage(initialInput: RenderPageInput) {
  // A new element each time: re-rendering the same element object lets React skip the page.
  const createElement = ({ mode = 'new', resource, datasetId, cloneRef, strictMode = false }: RenderPageInput) => {
    const page = (
      <AdvancedMapDatasetEditorPage
        mode={mode}
        resourceKey={resource}
        datasetId={datasetId}
        cloneRef={cloneRef}
        valuesView="table"
        onValuesViewChange={onValuesViewChange}
      />
    );

    return strictMode ? <StrictMode>{page}</StrictMode> : page;
  };
  const view = render(createElement(initialInput));

  return {
    ...view,
    rerenderPage: (nextInput: RenderPageInput = initialInput) => view.rerender(createElement(nextInput)),
  };
}

interface SavedRow {
  sirutaCode: string;
  valueNumber: string | null;
  valueJson: AdvancedMapDatasetDraftRow['valueJson'];
}

function sortSavedRows(rows: readonly SavedRow[]): SavedRow[] {
  return [...rows].sort((left, right) => left.sirutaCode.localeCompare(right.sirutaCode));
}

function stubDatasetApi(): Mock {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    text: async () =>
      JSON.stringify({
        ok: true,
        data: {
          id: 'dataset-saved',
          publicId: null,
          userId: USER_ID,
          title: 'Series',
          description: null,
          markdown: null,
          unit: null,
          visibility: 'private',
          rowCount: 0,
          replacedAt: null,
          createdAt: '2026-12-01T09:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z',
          rows: [],
        },
      }),
  }));
  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

function readRequestRows(fetchMock: Mock, method: 'POST' | 'PUT'): SavedRow[] {
  const requestInit = fetchMock.mock.calls
    .map((call) => call[1] as RequestInit | undefined)
    .find((init) => init?.method === method);
  if (!requestInit || typeof requestInit.body !== 'string') {
    throw new Error(`No ${method} request was sent`);
  }

  return sortSavedRows((JSON.parse(requestInit.body) as { rows: SavedRow[] }).rows);
}

function getToolbar(): HTMLElement {
  const toolbar = screen.getByRole('heading', { level: 1 }).closest<HTMLElement>('.sticky');
  if (!toolbar) {
    throw new Error('Editor toolbar not found');
  }

  return toolbar;
}

function getCreateButton(): HTMLElement {
  return within(getToolbar()).getByRole('button', { name: 'Create data series' });
}

function expectPreparingStateWithoutFields(): void {
  expect(screen.getByText('Preparing data series editor...')).toBeInTheDocument();
  expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
  expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: 'Create data series' })).not.toBeInTheDocument();
}

async function expectCreateButtonToStayEnabled(): Promise<void> {
  await waitFor(() => expect(getCreateButton()).toBeEnabled());
  await act(async () => {
    await Promise.resolve();
  });
  expect(getCreateButton()).toBeEnabled();
}

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  mocks.auth.current = SIGNED_IN;
  mocks.uatDirectory.current = uatDirectory;
  mocks.datasetDetail.current = undefined;
  mocks.datasetError.current = null;
  mocks.uatError.current = null;
  mocks.datasetRefetch.mockReset();
  mocks.uatRefetch.mockReset();
  vi.mocked(consumeDatasetCloneHandoff).mockClear();
  mocks.createMutateAsync.mockReset();
  mocks.createMutateAsync.mockImplementation((input: AdvancedMapDatasetCreateInput) => createAdvancedMapDataset(input));
  mocks.replaceRowsMutateAsync.mockReset();
  mocks.replaceRowsMutateAsync.mockImplementation(
    ({ datasetId, input }: { datasetId: string; input: AdvancedMapDatasetReplaceRowsInput }) =>
      replaceAdvancedMapDatasetRows(datasetId, input)
  );
  mocks.updateMetadataMutateAsync.mockReset();
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
  mocks.toastWarning.mockReset();
  mocks.navigate.mockReset();
});

afterEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('AdvancedMapDatasetEditorPage — state screens', () => {
  it('shows a signed-out reader the maps sign-in scene', () => {
    mocks.auth.current = { isLoaded: true, isSignedIn: false, user: null };
    renderPage({ mode: 'new', resource: nextResource() });

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to edit your data series' })).toBeInTheDocument();
    expect(document.querySelector('[data-character="key"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the local budgets map' })).toHaveAttribute('href', '/map');
  });

  it.each([404, 400])('shows a data series that is unknown, not the reader’s or a mistyped id (%s) as the site’s 404', (status) => {
    mocks.datasetError.current = Object.assign(new Error('Dataset not found'), { status });
    renderPage({ mode: 'edit', resource: 'dataset:missing', datasetId: 'missing' });

    expect(screen.getByRole('heading', { level: 1, name: "This data series isn't among yours" })).toBeInTheDocument();
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(document.querySelector('[data-character="search"]')).not.toBeNull();
    expect(screen.queryByText('Dataset not found')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Data series' })).toHaveAttribute('href', '/maps/datasets');
  });

  it('shows a failed read as the torn page, without the API message, and reads it again on retry', () => {
    mocks.datasetError.current = Object.assign(new Error('Internal failure'), { status: 500 });
    renderPage({ mode: 'edit', resource: 'dataset:broken', datasetId: 'broken' });

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the data series" })).toBeInTheDocument();
    expect(screen.queryByText('Internal failure')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.datasetRefetch).toHaveBeenCalledTimes(1);
  });

  it('shows a failed localities list as the torn page, and reads it again on retry', () => {
    mocks.uatDirectory.current = undefined;
    mocks.uatError.current = new Error('GeoJSON failed');
    renderPage({ mode: 'new', resource: nextResource() });

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the list of localities" })).toBeInTheDocument();
    expect(screen.queryByText('GeoJSON failed')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.uatRefetch).toHaveBeenCalledTimes(1);
  });
});

describe('AdvancedMapDatasetEditorPage — new data series readiness', () => {
  it('enables Create when the user resolves after the UAT list has loaded', async () => {
    mocks.auth.current = AUTH_PENDING;
    const { rerenderPage } = renderPage({ resource: nextResource() });

    mocks.auth.current = SIGNED_IN;
    rerenderPage();

    await expectCreateButtonToStayEnabled();
    expect(screen.getAllByPlaceholderText('Value')).toHaveLength(referenceRows.length);
  });

  it('enables Create when the UAT list loads after the user resolves', async () => {
    mocks.uatDirectory.current = undefined;
    const { rerenderPage } = renderPage({ resource: nextResource() });

    expectPreparingStateWithoutFields();

    mocks.uatDirectory.current = uatDirectory;
    rerenderPage();

    await expectCreateButtonToStayEnabled();
  });

  it('shows no editable field of a new draft before its rows exist', async () => {
    mocks.uatDirectory.current = undefined;
    const { rerenderPage } = renderPage({ resource: nextResource() });

    await act(async () => {
      await Promise.resolve();
    });
    expectPreparingStateWithoutFields();

    mocks.uatDirectory.current = uatDirectory;
    rerenderPage();

    await expectCreateButtonToStayEnabled();
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getAllByPlaceholderText('Value')).toHaveLength(referenceRows.length);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('keeps a copy behind the loading state until the UAT list arrives, then opens it', async () => {
    mocks.uatDirectory.current = undefined;
    const { token } = createDatasetCloneHandoff(
      createStoredDraft('clone', {
        title: 'Copy of Source',
        rows: [createFilledRow('1001', '7')],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );
    const { rerenderPage } = renderPage({ resource: nextResource(), cloneRef: token });

    await act(async () => {
      await Promise.resolve();
    });
    expectPreparingStateWithoutFields();
    expect(consumeDatasetCloneHandoff).not.toHaveBeenCalled();

    mocks.uatDirectory.current = uatDirectory;
    rerenderPage();

    await expectCreateButtonToStayEnabled();
    expect(consumeDatasetCloneHandoff).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('7')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Copy of Source');
  });

  it('enables Create when the user and the UAT list are both ready at mount', async () => {
    renderPage({ resource: nextResource() });

    await expectCreateButtonToStayEnabled();
  });

  it('keeps a restored draft with filled rows and enables Create', async () => {
    const resource = nextResource();
    seedSessionDraft(
      resource,
      createStoredDraft(scopedResourceKey(resource), {
        title: 'Restored series',
        rows: [createFilledRow('1002', '42')],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );
    mocks.auth.current = AUTH_PENDING;
    const { rerenderPage } = renderPage({ resource });

    mocks.auth.current = SIGNED_IN;
    rerenderPage();

    await expectCreateButtonToStayEnabled();
    expect(screen.getByDisplayValue('42')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Restored series');
    expect(screen.getAllByPlaceholderText('Value')).toHaveLength(referenceRows.length);
  });

  it('keeps the title of a restored draft that has no filled rows', async () => {
    const resource = nextResource();
    seedSessionDraft(
      resource,
      createStoredDraft(scopedResourceKey(resource), {
        title: 'Only a title',
        rows: [],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );

    renderPage({ resource });

    await expectCreateButtonToStayEnabled();
    expect(screen.getByLabelText('Title')).toHaveValue('Only a title');
    expect(screen.getAllByPlaceholderText('Value')).toHaveLength(referenceRows.length);
  });

  it('consumes a copy link once and keeps the copied rows when the page opens again', async () => {
    const cloneDraft = createStoredDraft('clone', {
      title: 'Copy of Source',
      rows: [createFilledRow('1001', '7')],
      updatedAt: '2026-12-01T10:00:00.000Z',
    });
    const { token } = createDatasetCloneHandoff(cloneDraft);
    const resource = nextResource();

    const firstView = renderPage({ resource, cloneRef: token });

    await expectCreateButtonToStayEnabled();
    expect(consumeDatasetCloneHandoff).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('7')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Copy of Source');

    firstView.unmount();
    renderPage({ resource, cloneRef: token });

    await expectCreateButtonToStayEnabled();
    expect(consumeDatasetCloneHandoff).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('7')).toBeInTheDocument();
    expect(screen.queryByText('Copy link issue')).not.toBeInTheDocument();
  });

  it('does not consume a used copy link again for a resumed copy without filled rows', async () => {
    const resource = nextResource();
    seedSessionDraft(
      resource,
      createStoredDraft(scopedResourceKey(resource), {
        title: 'Copy of Source',
        rows: [],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );

    renderPage({ resource, cloneRef: 'used-token' });

    await expectCreateButtonToStayEnabled();
    expect(consumeDatasetCloneHandoff).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Title')).toHaveValue('Copy of Source');
    expect(screen.queryByText('Copy link issue')).not.toBeInTheDocument();
  });

  it('keeps a consumed copy when Strict Mode replays the first effects', async () => {
    const { token } = createDatasetCloneHandoff(
      createStoredDraft('clone', {
        title: 'Copy of Source',
        rows: [createFilledRow('1001', '7')],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );

    renderPage({ resource: nextResource(), cloneRef: token, strictMode: true });

    await expectCreateButtonToStayEnabled();
    expect(consumeDatasetCloneHandoff).toHaveBeenCalledTimes(1);
    expect(screen.getByDisplayValue('7')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Copy of Source');
  });

  it('opens a copy made from a copy while the editor stays mounted', async () => {
    const firstCopy = createDatasetCloneHandoff(
      createStoredDraft('clone', {
        title: 'Copy of Source',
        rows: [createFilledRow('1001', '7')],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );
    const { rerenderPage } = renderPage({ resource: nextResource(), cloneRef: firstCopy.token });

    await expectCreateButtonToStayEnabled();
    expect(screen.getByDisplayValue('7')).toBeInTheDocument();

    const secondCopy = createDatasetCloneHandoff(
      createStoredDraft('clone', {
        title: 'Copy of Copy of Source',
        rows: [createFilledRow('1002', '8')],
        updatedAt: '2026-12-01T11:00:00.000Z',
      })
    );
    rerenderPage({ resource: nextResource(), cloneRef: secondCopy.token });

    await waitFor(() => expect(screen.getByDisplayValue('8')).toBeInTheDocument());
    await expectCreateButtonToStayEnabled();
    expect(screen.queryByDisplayValue('7')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Copy of Copy of Source');
    expect(consumeDatasetCloneHandoff).toHaveBeenCalledTimes(2);
  });

  it('writes no draft and keeps the copy link while the UAT list is empty', async () => {
    mocks.uatDirectory.current = { rows: [], bySirutaCode: new Map() };
    const { token } = createDatasetCloneHandoff(
      createStoredDraft('clone', {
        title: 'Copy of Source',
        rows: [createFilledRow('1001', '7')],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );
    const resource = nextResource();

    renderPage({ resource, cloneRef: token });
    await act(async () => {
      await Promise.resolve();
    });

    expect(consumeDatasetCloneHandoff).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(scopedResourceKey(resource)))).toBeNull();
    expectPreparingStateWithoutFields();
  });
});

const NOTE_ALBA = { type: 'text' as const, value: { text: 'Note Alba' } };

function seedNewDraftWithValues(resource: string): void {
  seedSessionDraft(
    resource,
    createStoredDraft(scopedResourceKey(resource), {
      title: 'Series',
      rows: [createFilledRow('1001', '10', NOTE_ALBA), createFilledRow('1002', '20')],
      updatedAt: '2026-12-01T10:00:00.000Z',
    })
  );
}

function createServerDataset(datasetId: string): AdvancedMapDatasetDetail {
  return {
    id: datasetId,
    userId: USER_ID,
    publicId: null,
    title: 'Server series',
    description: null,
    markdown: null,
    markdownText: null,
    unit: 'lei',
    visibility: 'private',
    rowCount: 2,
    referenceCount: 0,
    replacedAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    rows: [
      { sirutaCode: '1001', valueNumber: '10', valueJson: NOTE_ALBA },
      { sirutaCode: '1002', valueNumber: '20', valueJson: null },
    ],
  };
}

function openImportDialog(): void {
  fireEvent.click(within(getToolbar()).getByRole('button', { name: 'Import' }));
  expect(screen.getByText('Import dataset rows')).toBeInTheDocument();
}

async function importPastedData(text: string): Promise<void> {
  openImportDialog();
  fireEvent.change(screen.getByPlaceholderText('Paste spreadsheet rows here…'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Import pasted data' }));
  await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
}

async function importFile(content: string): Promise<void> {
  openImportDialog();
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!fileInput) {
    throw new Error('File input not found');
  }

  fireEvent.change(fileInput, { target: { files: [new File([content], 'values.csv', { type: 'text/csv' })] } });
  await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
}

describe('AdvancedMapDatasetEditorPage — import', () => {
  it('changes only the UATs in the pasted data and creates the series with every row', async () => {
    const resource = nextResource();
    seedNewDraftWithValues(resource);
    const fetchMock = stubDatasetApi();
    renderPage({ resource });
    await expectCreateButtonToStayEnabled();

    await importPastedData('siruta_code,value\n1001,15\n1003,99');

    expect(mocks.toastSuccess).toHaveBeenLastCalledWith('2 UATs updated from the pasted data');
    expect(screen.queryByText('Import dataset rows')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('15')).toBeInTheDocument();
    expect(screen.getByDisplayValue('20')).toBeInTheDocument();
    expect(screen.getByDisplayValue('99')).toBeInTheDocument();
    expect(screen.getByText('text: Note Alba')).toBeInTheDocument();
    // The toolbar button plus the floating save button that unsaved changes bring up.
    expect(screen.getAllByRole('button', { name: 'Create data series' })).toHaveLength(2);

    fireEvent.click(getCreateButton());

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readRequestRows(fetchMock, 'POST')).toEqual([
      { sirutaCode: '1001', valueNumber: '15', valueJson: NOTE_ALBA },
      { sirutaCode: '1002', valueNumber: '20', valueJson: null },
      { sirutaCode: '1003', valueNumber: '99', valueJson: null },
    ]);
  });

  it('keeps every saved UAT when a file adds another one and sends the whole row set on save', async () => {
    const datasetId = `page-test-edit-${nextResource().slice('draft:'.length)}`;
    mocks.datasetDetail.current = createServerDataset(datasetId);
    const fetchMock = stubDatasetApi();
    renderPage({ mode: 'edit', resource: `dataset:${datasetId}`, datasetId });

    await waitFor(() => expect(within(getToolbar()).getByRole('button', { name: 'Save changes' })).toBeEnabled());
    expect(screen.getByDisplayValue('10')).toBeInTheDocument();

    await importFile('siruta_code,value\n1003,99\n');

    expect(mocks.toastSuccess).toHaveBeenLastCalledWith('1 UAT updated from the file');
    expect(screen.queryByText('Import dataset rows')).not.toBeInTheDocument();

    fireEvent.click(within(getToolbar()).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenLastCalledWith('Data series saved'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`https://api.example.test/api/v1/advanced-map-datasets/${datasetId}/rows`);
    expect(readRequestRows(fetchMock, 'PUT')).toEqual([
      { sirutaCode: '1001', valueNumber: '10', valueJson: NOTE_ALBA },
      { sirutaCode: '1002', valueNumber: '20', valueJson: null },
      { sirutaCode: '1003', valueNumber: '99', valueJson: null },
    ]);
    expect(mocks.updateMetadataMutateAsync).not.toHaveBeenCalled();
  });

  it('reports no change and records nothing to undo when the import matches the current values', async () => {
    const resource = nextResource();
    seedNewDraftWithValues(resource);
    renderPage({ resource });
    await expectCreateButtonToStayEnabled();

    await importPastedData('siruta_code,value,text\n1001,10,Note Alba\n1002,20,');

    expect(mocks.toastSuccess).toHaveBeenLastCalledWith('No changes: the pasted data matches the current values');
    expect(screen.queryByText('Import dataset rows')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
  });

  it('saves the note the grid shows for a draft stored with a stale payload', async () => {
    const resource = nextResource();
    seedSessionDraft(
      resource,
      createStoredDraft(scopedResourceKey(resource), {
        title: 'Series',
        rows: [
          {
            ...createFilledRow('1001', '10'),
            payloadDraft: { type: 'text', value: 'Old note', linkLabel: '' },
            valueJson: null,
          },
        ],
        updatedAt: '2026-12-01T10:00:00.000Z',
      })
    );
    const fetchMock = stubDatasetApi();
    renderPage({ resource });
    await expectCreateButtonToStayEnabled();

    expect(screen.getByText('text: Old note')).toBeInTheDocument();

    fireEvent.click(getCreateButton());

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
    expect(readRequestRows(fetchMock, 'POST')).toEqual([
      { sirutaCode: '1001', valueNumber: '10', valueJson: { type: 'text', value: { text: 'Old note' } } },
    ]);
  });
});

describe('AdvancedMapDatasetEditorPage — numbers', () => {
  function typeValue(index: number, text: string): void {
    const input = screen.getAllByPlaceholderText('Value')[index];
    if (!input) throw new Error(`No value field ${index}`);
    fireEvent.change(input, { target: { value: text } });
    fireEvent.blur(input);
  }

  it('saves a value typed with a decimal comma as a decimal string', async () => {
    const resource = nextResource();
    seedSessionDraft(resource, createStoredDraft(scopedResourceKey(resource), { title: 'Series', updatedAt: '2026-12-01T10:00:00.000Z' }));
    const fetchMock = stubDatasetApi();
    renderPage({ resource });
    await expectCreateButtonToStayEnabled();

    typeValue(0, '12,5');
    typeValue(1, '1.234,5');
    fireEvent.click(getCreateButton());

    await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
    expect(readRequestRows(fetchMock, 'POST')).toEqual([
      { sirutaCode: '1001', valueNumber: '12.5', valueJson: null },
      { sirutaCode: '1002', valueNumber: '1234.5', valueJson: null },
    ]);
  });

  it('sends nothing while a value is not a number, and says so', async () => {
    const resource = nextResource();
    seedSessionDraft(resource, createStoredDraft(scopedResourceKey(resource), { title: 'Series', updatedAt: '2026-12-01T10:00:00.000Z' }));
    const fetchMock = stubDatasetApi();
    renderPage({ resource });
    await expectCreateButtonToStayEnabled();

    typeValue(0, '12,5,3');
    fireEvent.click(getCreateButton());

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('1 value is not a number'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows a saved value with a decimal comma and finds nothing to save when it is unchanged', async () => {
    const datasetId = `page-test-edit-${nextResource().slice('draft:'.length)}`;
    mocks.datasetDetail.current = { ...createServerDataset(datasetId), rows: [{ sirutaCode: '1001', valueNumber: '12.50', valueJson: null }] };
    const fetchMock = stubDatasetApi();
    renderPage({ mode: 'edit', resource: `dataset:${datasetId}`, datasetId });

    await waitFor(() => expect(within(getToolbar()).getByRole('button', { name: 'Save changes' })).toBeEnabled());
    expect(screen.getByDisplayValue('12,5')).toBeInTheDocument();

    typeValue(0, '12,50');
    fireEvent.click(within(getToolbar()).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenLastCalledWith('No changes to save'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
