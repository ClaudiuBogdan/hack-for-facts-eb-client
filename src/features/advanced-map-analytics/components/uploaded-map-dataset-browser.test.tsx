import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadedMapDatasetBrowser } from './uploaded-map-dataset-browser';

const navigateMock = vi.fn();
const useAuthMock = vi.fn();
const ownerDetailQueryMock = vi.fn();
const publicDetailQueryMock = vi.fn();
const ownerListQueryMock = vi.fn();
const publicListQueryMock = vi.fn();
// The route the page is on and its params: `useParams({ from })` answers only for that route (`shouldThrow: false`).
const routeParams = vi.hoisted(() => ({ route: null as string | null, current: {} as Record<string, string> }));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useParams: (options?: { from?: string }) =>
    options?.from === undefined || options.from === routeParams.route ? routeParams.current : undefined,
  Link: ({ children, to, search, className }: Readonly<{ children: ReactNode; to: string; search?: Record<string, string>; className?: string }>) => {
    const query = new URLSearchParams(search).toString();
    return (
      <a href={query ? `${to}?${query}` : to} className={className}>
        {children}
      </a>
    );
  },
}));

vi.mock('@/lib/auth', () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-datasets', () => ({
  useAdvancedMapDatasetOwnerDetailQuery: (...args: unknown[]) => ownerDetailQueryMock(...args),
  useAdvancedMapDatasetPublicDetailQuery: (...args: unknown[]) => publicDetailQueryMock(...args),
  useAdvancedMapDatasetsOwnerListQuery: (...args: unknown[]) => ownerListQueryMock(...args),
  useAdvancedMapDatasetsPublicListQuery: (...args: unknown[]) => publicListQueryMock(...args),
}));

vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory', () => ({
  useAdvancedMapDatasetUatDirectoryQuery: () => ({
    data: {
      rows: [],
      bySirutaCode: new Map([
        ['1001', { sirutaCode: '1001', name: 'UAT Alpha', countyName: 'County A' }],
        ['1002', { sirutaCode: '1002', name: 'UAT Beta', countyName: 'County A' }],
        ['1003', { sirutaCode: '1003', name: 'UAT Gamma', countyName: 'County B' }],
        ['2001', { sirutaCode: '2001', name: 'UAT Delta', countyName: 'County C' }],
        ['2002', { sirutaCode: '2002', name: 'UAT Epsilon', countyName: 'County C' }],
      ]),
    },
    isLoading: false,
    error: null,
  }),
}));

describe('UploadedMapDatasetBrowser', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    navigateMock.mockReset();
    useAuthMock.mockReset();
    ownerDetailQueryMock.mockReset();
    publicDetailQueryMock.mockReset();
    ownerListQueryMock.mockReset();
    publicListQueryMock.mockReset();
    routeParams.route = null;
    routeParams.current = {};
    window.localStorage.clear();

    useAuthMock.mockReturnValue({
      isSignedIn: true,
      user: { id: 'user-1' },
    });

    ownerListQueryMock.mockReturnValue({
      data: [
        {
          id: 'owner-dataset-1',
          publicId: 'public-copy-of-owner-1',
          title: 'Owned dataset',
          description: 'Owned dataset description',
          markdown: null,
          markdownText: null,
          unit: 'RON',
          visibility: 'unlisted',
          rowCount: 3,
          referenceCount: 0,
          replacedAt: null,
          createdAt: '2026-04-10T10:00:00.000Z',
          updatedAt: '2026-04-10T10:00:00.000Z',
          userId: 'user-1',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    publicListQueryMock.mockReturnValue({
      data: [
        {
          id: 'public-owner-2',
          publicId: 'public-dataset-2',
          title: 'Shared dataset',
          description: 'Shared dataset description',
          markdown: null,
          markdownText: null,
          unit: 'EUR',
          visibility: 'public',
          rowCount: 2,
          referenceCount: 0,
          replacedAt: null,
          createdAt: '2026-04-10T10:00:00.000Z',
          updatedAt: '2026-04-10T10:00:00.000Z',
          userId: 'user-2',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    ownerDetailQueryMock.mockImplementation((datasetId: string) => ({
      data: datasetId === 'owner-dataset-1'
        ? {
            id: 'owner-dataset-1',
            publicId: 'public-copy-of-owner-1',
            title: 'Owned dataset',
            description: 'Owned dataset description',
            markdown: null,
            markdownText: null,
            unit: 'RON',
            visibility: 'unlisted',
            rowCount: 3,
            referenceCount: 0,
            replacedAt: null,
            createdAt: '2026-04-10T10:00:00.000Z',
            updatedAt: '2026-04-10T10:00:00.000Z',
            rows: [
              { sirutaCode: '1001', valueNumber: '12', valueJson: null },
              { sirutaCode: '1002', valueNumber: '18', valueJson: null },
              { sirutaCode: '1003', valueNumber: '22', valueJson: null },
            ],
            userId: 'user-1',
          }
        : null,
      error: null,
      isLoading: false,
      refetch: vi.fn(),
    }));

    publicDetailQueryMock.mockImplementation((publicId: string) => ({
      data: publicId === 'public-dataset-2'
        ? {
            id: 'public-owner-2',
            publicId: 'public-dataset-2',
            title: 'Shared dataset',
            description: 'Shared dataset description',
            markdown: 'Shared dataset notes',
            markdownText: 'Shared dataset notes',
            unit: 'EUR',
            visibility: 'public',
            rowCount: 2,
            referenceCount: 0,
            replacedAt: null,
            createdAt: '2026-04-10T10:00:00.000Z',
            updatedAt: '2026-04-10T10:00:00.000Z',
            rows: [
              { sirutaCode: '2001', valueNumber: '7', valueJson: null },
              { sirutaCode: '2002', valueNumber: '9', valueJson: null },
            ],
            userId: 'user-2',
          }
        : null,
      error: null,
      isLoading: false,
      refetch: vi.fn(),
    }));
  });

  it('opens with nothing selected and applies nothing for a series without a dataset', async () => {
    const onApply = vi.fn();

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={null}
        onApply={onApply}
      />
    );

    expect(await screen.findByText('Choose a dataset from the list to preview it.')).toBeInTheDocument();

    expect(screen.getByText('Your datasets')).toBeInTheDocument();
    expect(screen.getByText('Public datasets')).toBeInTheDocument();
    expect(getDatasetRow('Owned dataset')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('1001')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use this dataset' })).not.toBeInTheDocument();
    expect(ownerDetailQueryMock).not.toHaveBeenCalledWith('owner-dataset-1', true);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('previews a clicked row without applying it', async () => {
    const onApply = vi.fn();

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={null}
        onApply={onApply}
      />
    );

    fireEvent.click(getDatasetRow('Owned dataset'));

    expect(await screen.findByText('1001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this dataset' })).toBeEnabled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('previews a value the API stores as „1.234” in the field’s form, „1,234”', async () => {
    ownerDetailQueryMock.mockImplementation((datasetId: string) => ({
      data: datasetId === 'owner-dataset-1'
        ? {
            id: 'owner-dataset-1',
            publicId: null,
            title: 'Owned dataset',
            description: null,
            markdown: null,
            markdownText: null,
            unit: 'RON',
            visibility: 'private',
            rowCount: 1,
            referenceCount: 0,
            replacedAt: null,
            createdAt: '2026-04-10T10:00:00.000Z',
            updatedAt: '2026-04-10T10:00:00.000Z',
            rows: [{ sirutaCode: '1001', valueNumber: '1.234', valueJson: null }],
            userId: 'user-1',
          }
        : null,
      error: null,
      isLoading: false,
      refetch: vi.fn(),
    }));
    render(<UploadedMapDatasetBrowser open currentSelection={null} onApply={vi.fn()} />);

    fireEvent.click(getDatasetRow('Owned dataset'));

    expect(await screen.findByText('1,234')).toBeInTheDocument();
    expect(screen.queryByText('1.234')).not.toBeInTheDocument();
  });

  it('applies the previewed dataset once from "Use this dataset"', async () => {
    const onApply = vi.fn();

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={null}
        onApply={onApply}
      />
    );

    fireEvent.click(getDatasetRow('Owned dataset'));
    fireEvent.click(await screen.findByRole('button', { name: 'Use this dataset' }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith(
      {
        source: 'owner',
        datasetId: 'owner-dataset-1',
      },
      expect.objectContaining({
        id: 'owner-dataset-1',
      })
    );
  });

  it('does not apply cached detail when the detail query is in error', async () => {
    const onApply = vi.fn();
    const ownerDetailWithoutError = ownerDetailQueryMock.getMockImplementation();
    ownerDetailQueryMock.mockImplementation((datasetId: string, enabled: boolean) => ({
      ...ownerDetailWithoutError?.(datasetId, enabled),
      error: new Error('Dataset is no longer available'),
    }));

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={null}
        onApply={onApply}
      />
    );

    fireEvent.click(getDatasetRow('Owned dataset'));

    expect(await screen.findByText('Failed to load dataset details')).toBeInTheDocument();
    const useButton = screen.getByRole('button', { name: 'Use this dataset' });
    expect(useButton).toBeDisabled();

    fireEvent.click(useButton);

    expect(onApply).not.toHaveBeenCalled();
  });

  it.each([
    { kind: 'a lost connection', error: new TypeError('Failed to fetch'), sentence: 'The connection was interrupted. Try again.' },
    {
      kind: 'a lapsed sign-in',
      error: Object.assign(new Error('Sign in required for advanced map datasets.'), { status: 401 }),
      sentence: 'Sign in again to see this series.',
    },
    {
      kind: 'a series no longer there',
      error: Object.assign(new Error('Requested map resource was not found.'), { status: 404 }),
      sentence: 'The series may have been deleted, or it is no longer public.',
    },
    { kind: 'any other failure', error: new Error('duplicate key value violates unique constraint'), sentence: null },
  ])('words $kind in our sentence, never the API’s message (R13-I10)', async ({ error, sentence }) => {
    const ownerDetailWithoutError = ownerDetailQueryMock.getMockImplementation();
    ownerDetailQueryMock.mockImplementation((datasetId: string, enabled: boolean) => ({
      ...ownerDetailWithoutError?.(datasetId, enabled),
      error,
    }));

    render(<UploadedMapDatasetBrowser open currentSelection={null} onApply={vi.fn()} />);
    fireEvent.click(getDatasetRow('Owned dataset'));

    expect(await screen.findByText('Failed to load dataset details')).toBeInTheDocument();
    if (sentence) expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.queryByText(error.message)).not.toBeInTheDocument();
  });

  it.each([
    { kind: 'a lost connection', error: new TypeError('Failed to fetch'), sentence: 'The connection was interrupted. Try again.' },
    {
      kind: 'a lapsed sign-in',
      error: Object.assign(new Error('Sign in required for advanced map datasets.'), { status: 401 }),
      sentence: 'Sign in again to see the series.',
    },
    { kind: 'any other failure', error: new Error('duplicate key value violates unique constraint'), sentence: null },
  ])('Astra A13: both list tabs word $kind in our sentence, never the API’s message', ({ error, sentence }) => {
    const failed = { data: undefined, isLoading: false, error, refetch: vi.fn() };
    ownerListQueryMock.mockReturnValue(failed);
    publicListQueryMock.mockReturnValue(failed);

    const owner = render(<UploadedMapDatasetBrowser open currentSelection={null} onApply={vi.fn()} />);
    expect(screen.getByText('Failed to load datasets')).toBeInTheDocument();
    if (sentence) expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.queryByText(error.message)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    owner.unmount();

    render(<UploadedMapDatasetBrowser open currentSelection={{ source: 'public', datasetPublicId: 'public-dataset-2' }} onApply={vi.fn()} />);
    expect(screen.getByRole('tab', { name: /Public datasets/, selected: true })).toBeInTheDocument();
    expect(screen.getByText('Failed to load datasets')).toBeInTheDocument();
    if (sentence) expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.queryByText(error.message)).not.toBeInTheDocument();
  });

  it('shows "In use by this series" instead of the button for the dataset the series already uses', async () => {
    const onApply = vi.fn();

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={{
          source: 'owner',
          datasetId: 'owner-dataset-1',
        }}
        onApply={onApply}
      />
    );

    expect(await screen.findByText('1001')).toBeInTheDocument();
    expect(screen.getByText('In use by this series')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit dataset' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use this dataset' })).not.toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('keeps the preview choice when the parent re-renders with an equal current selection', async () => {
    const onApply = vi.fn();

    const { rerender } = render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={{
          source: 'owner',
          datasetId: 'owner-dataset-1',
        }}
        onApply={onApply}
      />
    );

    expect(await screen.findByText('1001')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Public datasets/i }));
    fireEvent.click(getDatasetRow('Shared dataset'));

    expect(await screen.findByText('2001')).toBeInTheDocument();

    rerender(
      <UploadedMapDatasetBrowser
        open
        currentSelection={{
          source: 'owner',
          datasetId: 'owner-dataset-1',
        }}
        onApply={onApply}
      />
    );

    expect(screen.getByText('2001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use this dataset' })).toBeEnabled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('opens a series to edit in this tab, remembering the map', async () => {
    const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    routeParams.route = '/maps/editor/$mapId';
    routeParams.current = { mapId: 'm1' };
    ownerListQueryMock.mockReturnValue({
      data: [{ ...ownerSummary(), id: 'd1' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    ownerDetailQueryMock.mockImplementation((datasetId: string) => ({
      data: datasetId === 'd1' ? { ...ownerSummary(), id: 'd1', rows: [] } : null,
      error: null,
      isLoading: false,
      refetch: vi.fn(),
    }));

    render(<UploadedMapDatasetBrowser open currentSelection={{ source: 'owner', datasetId: 'd1' }} onApply={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit dataset' }));

    expect(windowOpenSpy).not.toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledTimes(1);
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '/maps/datasets/$datasetId',
        params: { datasetId: 'd1' },
        // The tests' Lingui reads English.
        search: expect.objectContaining({ from: 'm1', lang: 'en' }),
      })
    );
  });

  it('remembers no map off the map editor, even under another route’s `mapId`', async () => {
    routeParams.route = '/maps/public/$mapId';
    routeParams.current = { mapId: 'public-id-1' };
    render(<UploadedMapDatasetBrowser open currentSelection={{ source: 'owner', datasetId: 'owner-dataset-1' }} onApply={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit dataset' }));

    expect(navigateMock).toHaveBeenCalledWith(expect.objectContaining({ search: { lang: 'en' } }));
    expect(screen.getByRole('link', { name: 'All your data series' })).toHaveAttribute('href', '/maps/datasets?lang=en');
  });

  it('opens a series to edit without `from` where there is no map', async () => {
    render(<UploadedMapDatasetBrowser open currentSelection={{ source: 'owner', datasetId: 'owner-dataset-1' }} onApply={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit dataset' }));

    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: '/maps/datasets/$datasetId',
        params: { datasetId: 'owner-dataset-1' },
        search: { lang: 'en' },
      })
    );
  });

  it('links to all of your data series', () => {
    render(<UploadedMapDatasetBrowser open currentSelection={null} onApply={vi.fn()} />);

    expect(screen.getByRole('link', { name: 'All your data series' })).toHaveAttribute('href', '/maps/datasets?lang=en');
  });

  it('links to all of your data series remembering the map, in the map editor', () => {
    routeParams.route = '/maps/editor/$mapId';
    routeParams.current = { mapId: 'm1' };
    render(<UploadedMapDatasetBrowser open currentSelection={null} onApply={vi.fn()} />);

    expect(screen.getByRole('link', { name: 'All your data series' })).toHaveAttribute('href', '/maps/datasets?from=m1&lang=en');
  });

  it('opens a copy of a public series in this tab, remembering the map', async () => {
    const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    routeParams.route = '/maps/editor/$mapId';
    routeParams.current = { mapId: 'm1' };

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={{
          source: 'public',
          datasetPublicId: 'public-dataset-2',
        }}
        onApply={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Clone dataset' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clone dataset' }));

    expect(windowOpenSpy).not.toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith({
      to: '/maps/datasets/new',
      search: {
        draftId: expect.any(String),
        cloneRef: expect.any(String),
        from: 'm1',
        lang: 'en',
      },
    });
  });

  it('opens the copy in this tab when browser storage is unavailable', async () => {
    const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const persistedLocalStorage = window.localStorage;
    vi.stubGlobal('localStorage', {
      getItem: persistedLocalStorage.getItem.bind(persistedLocalStorage),
      setItem: () => {
        throw new DOMException('QuotaExceededError');
      },
      removeItem: persistedLocalStorage.removeItem.bind(persistedLocalStorage),
      clear: persistedLocalStorage.clear.bind(persistedLocalStorage),
      key: persistedLocalStorage.key.bind(persistedLocalStorage),
      get length() {
        return persistedLocalStorage.length;
      },
    });

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={{
          source: 'public',
          datasetPublicId: 'public-dataset-2',
        }}
        onApply={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Clone dataset' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clone dataset' }));

    expect(windowOpenSpy).not.toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith({
      to: '/maps/datasets/new',
      search: expect.objectContaining({
        draftId: expect.any(String),
        cloneRef: expect.any(String),
      }),
    });
  });

  it('shows dataset detail description in the preview section', async () => {
    ownerListQueryMock.mockReturnValue({
      data: [
        {
          id: 'owner-dataset-1',
          publicId: 'public-copy-of-owner-1',
          title: 'Owned dataset',
          description: 'Stale summary description',
          markdown: null,
          markdownText: null,
          unit: 'RON',
          visibility: 'unlisted',
          rowCount: 3,
          referenceCount: 0,
          replacedAt: null,
          createdAt: '2026-04-10T10:00:00.000Z',
          updatedAt: '2026-04-10T10:00:00.000Z',
          userId: 'user-1',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    ownerDetailQueryMock.mockImplementation((datasetId: string) => ({
      data: datasetId === 'owner-dataset-1'
        ? {
            id: 'owner-dataset-1',
            publicId: 'public-copy-of-owner-1',
            title: 'Owned dataset',
            description: 'Fresh detail description',
            markdown: null,
            markdownText: null,
            unit: 'RON',
            visibility: 'unlisted',
            rowCount: 3,
            referenceCount: 0,
            replacedAt: null,
            createdAt: '2026-04-10T10:00:00.000Z',
            updatedAt: '2026-04-10T10:00:00.000Z',
            rows: [
              { sirutaCode: '1001', valueNumber: '12', valueJson: null },
              { sirutaCode: '1002', valueNumber: '18', valueJson: null },
              { sirutaCode: '1003', valueNumber: '22', valueJson: null },
            ],
            userId: 'user-1',
          }
        : null,
      error: null,
      isLoading: false,
      refetch: vi.fn(),
    }));

    render(
      <UploadedMapDatasetBrowser
        open
        currentSelection={{
          source: 'owner',
          datasetId: 'owner-dataset-1',
        }}
        onApply={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Fresh detail description')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Stale summary description')).toHaveLength(1);
  });

  describe('switching from the owner tab to a public row', () => {
    const currentSelection = {
      source: 'owner' as const,
      datasetId: 'owner-dataset-1',
    };
    let publicDetailResolved = false;

    beforeEach(() => {
      publicDetailResolved = false;
      let lastOwnerDetail: Record<string, unknown> | null = null;

      ownerDetailQueryMock.mockImplementation((datasetId: string, enabled: boolean) => {
        if (enabled && datasetId === 'owner-dataset-1') {
          lastOwnerDetail = {
            id: 'owner-dataset-1',
            publicId: 'public-copy-of-owner-1',
            title: 'Owned dataset',
            description: 'Owned dataset description',
            markdown: null,
            markdownText: null,
            unit: 'RON',
            visibility: 'unlisted',
            rowCount: 3,
            referenceCount: 0,
            replacedAt: null,
            createdAt: '2026-04-10T10:00:00.000Z',
            updatedAt: '2026-04-10T10:00:00.000Z',
            rows: [
              { sirutaCode: '1001', valueNumber: '12', valueJson: null },
              { sirutaCode: '1002', valueNumber: '18', valueJson: null },
              { sirutaCode: '1003', valueNumber: '22', valueJson: null },
            ],
            userId: 'user-1',
          };
        }

        return {
          data: lastOwnerDetail,
          error: null,
          isLoading: false,
          refetch: vi.fn(),
        };
      });

      publicDetailQueryMock.mockImplementation((publicId: string, enabled: boolean) => ({
        data: publicDetailResolved && publicId === 'public-dataset-2'
          ? {
              id: 'public-owner-2',
              publicId: 'public-dataset-2',
              title: 'Shared dataset',
              description: 'Shared dataset description',
              markdown: 'Shared dataset notes',
              markdownText: 'Shared dataset notes',
              unit: 'EUR',
              visibility: 'public',
              rowCount: 2,
              referenceCount: 0,
              replacedAt: null,
              createdAt: '2026-04-10T10:00:00.000Z',
              updatedAt: '2026-04-10T10:00:00.000Z',
              rows: [
                { sirutaCode: '2001', valueNumber: '7', valueJson: null },
                { sirutaCode: '2002', valueNumber: '9', valueJson: null },
              ],
              userId: 'user-2',
            }
          : null,
        error: null,
        isLoading: Boolean(enabled && publicId === 'public-dataset-2' && !publicDetailResolved),
        refetch: vi.fn(),
      }));
    });

    async function selectPublicRowAndResolveDetail(onApply: () => void) {
      const view = render(
        <UploadedMapDatasetBrowser
          open
          currentSelection={currentSelection}
          onApply={onApply}
        />
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Edit dataset' })).toBeInTheDocument();
      });

      fireEvent.mouseDown(screen.getByRole('tab', { name: /Public datasets/i }));
      fireEvent.click(getDatasetRow('Shared dataset'));

      await waitFor(() => {
        expect(screen.getByText('Loading dataset details...')).toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: 'Use this dataset' })).toBeDisabled();

      publicDetailResolved = true;

      view.rerender(
        <UploadedMapDatasetBrowser
          open
          currentSelection={currentSelection}
          onApply={onApply}
        />
      );

      expect(await screen.findByText('2001')).toBeInTheDocument();

      return view;
    }

    it('applies nothing after the public detail resolves and applies once on the explicit button', async () => {
      const onApply = vi.fn();

      await selectPublicRowAndResolveDetail(onApply);

      expect(onApply).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Use this dataset' }));

      expect(onApply).toHaveBeenCalledTimes(1);
      expect(onApply).toHaveBeenCalledWith(
        {
          source: 'public',
          datasetPublicId: 'public-dataset-2',
        },
        expect.objectContaining({
          id: 'public-owner-2',
          publicId: 'public-dataset-2',
        })
      );
    });

    it('applies nothing when the browser closes without the explicit button', async () => {
      const onApply = vi.fn();

      const { rerender, unmount } = await selectPublicRowAndResolveDetail(onApply);

      rerender(
        <UploadedMapDatasetBrowser
          open={false}
          currentSelection={currentSelection}
          onApply={onApply}
        />
      );
      unmount();

      expect(onApply).not.toHaveBeenCalled();
    });
  });
});

function ownerSummary() {
  return {
    id: 'owner-dataset-1',
    publicId: null,
    title: 'Owned dataset',
    description: null,
    markdown: null,
    markdownText: null,
    unit: 'RON',
    visibility: 'private',
    rowCount: 0,
    referenceCount: 0,
    replacedAt: null,
    createdAt: '2026-04-10T10:00:00.000Z',
    updatedAt: '2026-04-10T10:00:00.000Z',
    userId: 'user-1',
  };
}

function getDatasetRow(title: string): HTMLElement {
  const row = screen.getByText(title, { selector: 'span' }).closest('button');
  if (!row) {
    throw new Error(`No dataset row titled ${title}`);
  }

  return row;
}
