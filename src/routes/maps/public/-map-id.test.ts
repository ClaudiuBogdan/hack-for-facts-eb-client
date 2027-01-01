import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';

const routeStub = vi.fn((options: Record<string, unknown>) => options);
const notFoundError = new Error('not-found');
const notFoundMock = vi.fn(() => notFoundError);
const warmAdvancedAnalyticsMapResourcesMock = vi.fn();
const advancedMapAnalyticsPublicMapQueryOptionsMock = vi.fn();
const startPublicMapReadMock = vi.fn();
const pendingPublicMapPayloadMock = vi.fn((_publicId: string): Promise<unknown> | undefined => undefined);
const warmMapViewerCodeMock = vi.fn();
const warmMapViewerGeometryMock = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
}));

vi.mock('@/features/advanced-map-analytics/analytics-map-warmup', () => ({
  warmAdvancedAnalyticsMapResources: warmAdvancedAnalyticsMapResourcesMock,
}));

// The viewer's own warm-up (Astra 12): its map chunk and the shapes the asked view reads, never the editor's map.
vi.mock('@/features/map-viewer/map/map-viewer-warmup', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/map-viewer/map/map-viewer-warmup')>()),
  warmMapViewerCode: warmMapViewerCodeMock,
  warmMapViewerGeometry: warmMapViewerGeometryMock,
}));

vi.mock('@/features/advanced-map-analytics/hooks/public-map-read', async (importOriginal) => ({
  isPublicMapGone: (await importOriginal<typeof import('@/features/advanced-map-analytics/hooks/public-map-read')>()).isPublicMapGone,
  keepPublicMapGone: (await importOriginal<typeof import('@/features/advanced-map-analytics/hooks/public-map-read')>()).keepPublicMapGone,
  startPublicMapRead: startPublicMapReadMock,
  pendingPublicMapPayload: pendingPublicMapPayloadMock,
  publicMapQueryKey: (publicId: string) => ['advanced-map-analytics', 'public', publicId],
}));

vi.mock('@/lib/i18n', async () => {
  const { setupI18n } = await import('@lingui/core');
  return { translatorFor: (locale: string) => setupI18n({ locale, messages: { [locale]: {} } }) };
});

const canServerRenderTableRowsMock = vi.fn(() => true);
const opensWithRefusedSeriesMock = vi.fn(() => false);
const readServerUatNamesMock = vi.fn(async () => [['1001', 'Alba', 'Alba']]);
vi.mock('@/features/map-viewer/model/use-map-viewer-data', () => ({ canServerRenderTableRows: canServerRenderTableRowsMock, opensWithRefusedSeries: opensWithRefusedSeriesMock }));
vi.mock('@/features/map-viewer/model/map-viewer-uat-names', () => ({
  mapViewerUatNamesQueryOptions: (mapViewType: string) => ({ queryKey: ['map-viewer-uat-names', mapViewType], queryFn: readServerUatNamesMock }),
}));

// The response's status belongs to a request; the site-wide test holds it (`-late-record-heads.test.tsx`).
vi.mock('@/lib/ssr/page-response', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/ssr/page-response')>()),
  markRecordUnread: async () => ({ recordUnread: true }),
}));

// The server's path only: the browser's loader never imports the decoding hooks.
vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', () => ({
  advancedMapAnalyticsPublicMapQueryOptions: advancedMapAnalyticsPublicMapQueryOptionsMock,
}));

describe('maps public route loader', () => {
  beforeEach(() => {
    vi.resetModules();
    routeStub.mockClear();
    notFoundMock.mockClear();
    warmAdvancedAnalyticsMapResourcesMock.mockReset();
    advancedMapAnalyticsPublicMapQueryOptionsMock.mockReset();
    warmAdvancedAnalyticsMapResourcesMock.mockResolvedValue(undefined);
    advancedMapAnalyticsPublicMapQueryOptionsMock.mockImplementation((publicId: string) => ({
      queryKey: ['advanced-map-analytics', 'public', publicId],
    }));
    startPublicMapReadMock.mockReset();
    pendingPublicMapPayloadMock.mockReset().mockReturnValue(undefined);
    warmMapViewerCodeMock.mockReset().mockResolvedValue(undefined);
    warmMapViewerGeometryMock.mockReset();
  });

  it('starts the map\'s payload read and the viewer\'s warm-up in the browser, leaving the decoding to the page', async () => {
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn().mockResolvedValue({
        lastSnapshot: {
          config: {
            mapLayers: {
              countyBoundaries: false,
            },
          },
        },
      }),
    };

    const { Route } = await import('./$mapId');
    const routeWithLoader = Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<unknown>;
    };

    await routeWithLoader.loader({
      context: {
        queryClient,
      },
      location: { search: {} },
      params: { mapId: 'public-map-1' },
    });

    expect(startPublicMapReadMock).toHaveBeenCalledWith(queryClient, 'public-map-1');
    expect(advancedMapAnalyticsPublicMapQueryOptionsMock).not.toHaveBeenCalled();
    expect(queryClient.ensureQueryData).not.toHaveBeenCalled();
    // The viewer's map chunk, never the editor's InteractiveMap or the UAT shapes before the map's type is known.
    expect(warmMapViewerCodeMock).toHaveBeenCalledWith('map');
    expect(warmAdvancedAnalyticsMapResourcesMock).not.toHaveBeenCalled();
  });

  it.each([
    [{}, 'map'],
    [{ view: 'table' }, 'table'],
    [{ view: 'analysis' }, 'analysis'],
  ] as const)('warms for the view the address asks for (%o), and the shapes of the map\'s own type once it is read (Astra 12)', async (search, view) => {
    const queryClient = { getQueryData: vi.fn(), getQueryState: vi.fn(), ensureQueryData: vi.fn() };
    pendingPublicMapPayloadMock.mockReturnValue(Promise.resolve({ title: 'Harta', snapshot: { state: { mapViewType: 'County' } } }));
    const { Route } = await import('./$mapId');
    const { loader } = Route as unknown as { loader: (input: Record<string, unknown>) => Promise<unknown> };
    await loader({ context: { queryClient }, location: { search }, params: { mapId: 'm' } });
    expect(warmMapViewerCodeMock).toHaveBeenCalledWith(view);
    expect(warmMapViewerGeometryMock).toHaveBeenCalledWith(queryClient, view, 'County');
    expect(warmAdvancedAnalyticsMapResourcesMock).not.toHaveBeenCalled();
  });

  it('waits for the viewer\'s map chunk on a hover preload only, so its code arrives inside the quiet preload', async () => {
    let settle: () => void = () => undefined;
    warmMapViewerCodeMock.mockReturnValue(
      new Promise<void>((resolve) => {
        settle = resolve;
      }),
    );
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn().mockResolvedValue({
        lastSnapshot: { config: { mapLayers: { countyBoundaries: false } } },
      }),
    };
    const { Route } = await import('./$mapId');
    const routeLoader = (Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<unknown>;
    }).loader;
    const loader = (input: Record<string, unknown>) => routeLoader({ location: { search: {} }, ...input });

    // A visit does not wait.
    await loader({ context: { queryClient }, params: { mapId: 'm' }, preload: false });

    let preloaded = false;
    const preloading = loader({
      context: { queryClient },
      params: { mapId: 'm' },
      preload: true,
    }).then(() => {
      preloaded = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(preloaded).toBe(false);
    settle();
    await preloading;
    expect(preloaded).toBe(true);
  });

  /**
   * Runs `body` with `globalThis.window` removed, so the real
   * `shouldBlockLoaderForSsr` executes rather than a stub — otherwise an
   * inverted guard would ship green.
   */
  async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
    const realWindow = globalThis.window;
    Reflect.deleteProperty(globalThis, 'window');
    try {
      return await body();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: realWindow,
        configurable: true,
        writable: true,
      });
    }
  }

  async function importLoader() {
    const { Route } = await import('./$mapId');
    const { loader } = Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<unknown>;
    };
    return (input: Record<string, unknown>) => loader({ location: { search: {} }, ...input });
  }

  it('never waits for the map\'s decoding on a client-side navigation, only for its answer', async () => {
    // The answer names the head; the decoding (and its code) is the page's. A slow answer shows the route's
    // pendingComponent (the router's 200 ms), not a frozen previous page.
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn(() => new Promise(() => {})),
    };
    const loader = await importLoader();

    // No read under way (offline, or the page's query already fetching): nothing to name the head with.
    await expect(
      loader({ context: { queryClient }, params: { mapId: 'public-map-3' } }),
    ).resolves.toEqual({ head: undefined });
    // The request starts at click time; the decoding query is never run by the route.
    expect(startPublicMapReadMock).toHaveBeenCalledTimes(1);
    expect(queryClient.ensureQueryData).not.toHaveBeenCalled();
    expect(warmMapViewerCodeMock).toHaveBeenCalledWith('map');
  });

  it('does await the map while server-rendering', async () => {
    let settle: (value: unknown) => void = () => {};
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn(
        () => new Promise((resolve) => { settle = resolve; }),
      ),
    };
    const loader = await importLoader();

    let finished = false;
    const pending = asServerRender(async () => {
      await loader({
        context: { queryClient },
        params: { mapId: 'public-map-4' },
      });
      finished = true;
    });

    // The server imports the decoding hooks, then reads the decoded map.
    await vi.waitFor(() => expect(queryClient.ensureQueryData).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['advanced-map-analytics', 'public', 'public-map-4'] })));
    expect(finished).toBe(false);

    settle({ lastSnapshot: { config: { mapLayers: { countyBoundaries: true } } } });
    await pending;
    expect(finished).toBe(true);
    // The server warms nothing: shapes are the browser's, by the view it opens.
    expect(warmAdvancedAnalyticsMapResourcesMock).not.toHaveBeenCalled();
  });

  it('does not let a failed map fetch reject the client navigation', async () => {
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn().mockRejectedValue(new Error('boom')),
    };
    const loader = await importLoader();

    // The page's own query surfaces the failure; an unhandled rejection here
    // would take out the navigation instead.
    await expect(
      loader({ context: { queryClient }, params: { mapId: 'public-map-5' } }),
    ).resolves.toMatchObject({ head: undefined });
  });

  it('answers an unknown or unpublished map with the router not-found while server-rendering', async () => {
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn().mockRejectedValue(new AdvancedMapAnalyticsApiError('Public map not found', 404)),
    };
    const loader = await importLoader();

    await expect(
      asServerRender(() => loader({ context: { queryClient }, params: { mapId: 'unknown-map' } })),
    ).rejects.toBe(notFoundError);
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a 503', new AdvancedMapAnalyticsApiError('Service unavailable', 503)],
    ['a network failure', new TypeError('fetch failed')],
  ])('leaves the map to the browser after %s while server-rendering, never a failed page', async (_label, failure) => {
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn().mockRejectedValue(failure),
      cancelQueries: vi.fn(),
      removeQueries: vi.fn(),
    };
    const loader = await importLoader();

    await expect(
      asServerRender(() => loader({ context: { queryClient }, params: { mapId: 'public-map-6' } })),
    ).resolves.toEqual({ head: undefined, recordUnread: true });
    // The failed read does not travel with the page: the browser starts its own.
    expect(queryClient.removeQueries).toHaveBeenCalledWith({ queryKey: ['advanced-map-analytics', 'public', 'public-map-6'], exact: true });
    expect(notFoundMock).not.toHaveBeenCalled();
  });
});

describe('maps public route: server-rendered head and table names', () => {
  beforeEach(() => {
    vi.resetModules()
    canServerRenderTableRowsMock.mockReset().mockReturnValue(true)
    pendingPublicMapPayloadMock.mockReset().mockReturnValue(undefined)
    startPublicMapReadMock.mockReset()
    readServerUatNamesMock.mockClear()
    advancedMapAnalyticsPublicMapQueryOptionsMock.mockImplementation((publicId: string) => ({ queryKey: ['advanced-map-analytics', 'public', publicId] }))
  })

  const publicMap = {
    // The map's title names it, not the saved version's name (a rename in the hub changes only the title).
    title: 'Cheltuieli pe zone',
    description: '**Cheltuieli** pe zone metropolitane',
    lastSnapshot: { config: { mapName: 'Numele dinainte', mapViewType: 'UAT', mapLayers: { countyBoundaries: false } } },
  }

  async function serverLoad(search: Record<string, unknown>) {
    const queryClient = {
      getQueryData: vi.fn(),
      getQueryState: vi.fn(),
      ensureQueryData: vi.fn(async (options: { queryKey: readonly unknown[]; queryFn?: () => unknown }) =>
        options.queryKey[0] === 'map-viewer-uat-names' ? options.queryFn?.() : publicMap,
      ),
    }
    const { Route } = await import('./$mapId')
    const { loader } = Route as unknown as { loader: (input: Record<string, unknown>) => Promise<unknown> }
    const realWindow = globalThis.window
    Reflect.deleteProperty(globalThis, 'window')
    try {
      return { data: await loader({ context: { queryClient }, params: { mapId: '73dyMJXG1FLg' }, location: { search } }), queryClient }
    } finally {
      Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
    }
  }

  it('hands the head the map’s title and plain description, and the head holds them with one canonical', async () => {
    const { data } = await serverLoad({})
    expect(data).toEqual({ head: { title: 'Cheltuieli pe zone', description: 'Cheltuieli pe zone metropolitane' } })
    const { Route } = await import('./$mapId')
    const { head } = Route as unknown as { head: (input: Record<string, unknown>) => { meta: unknown[]; links: { rel: string; href: string }[] } }
    const built = head({ match: { loaderData: data, context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } }, params: { mapId: '73dyMJXG1FLg' } })
    expect(built.meta).toContainEqual({ title: 'Cheltuieli pe zone — Transparenta.eu' })
    expect(built.meta).toContainEqual({ name: 'description', content: 'Cheltuieli pe zone metropolitane' })
    expect(built.links.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/maps/public/73dyMJXG1FLg' }])
  })

  it('keeps a map out of search while it opens with a refused series, under its own title', async () => {
    opensWithRefusedSeriesMock.mockReturnValueOnce(true)
    const { data } = await serverLoad({})
    const { Route } = await import('./$mapId')
    const { head } = Route as unknown as { head: (input: Record<string, unknown>) => { meta: unknown[] } }
    const built = head({ match: { loaderData: data, context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } }, params: { mapId: '73dyMJXG1FLg' } })
    expect(built.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(built.meta).toContainEqual({ title: 'Cheltuieli pe zone — Transparenta.eu' })
  })

  it('keeps the root’s head for a not-found match and for a map the browser has not read yet', async () => {
    const { Route } = await import('./$mapId')
    const { head } = Route as unknown as { head: (input: Record<string, unknown>) => unknown }
    expect(head({ match: { loaderData: undefined, context: { locale: 'ro' } }, params: { mapId: 'x' } })).toEqual({})
    expect(head({ match: { loaderData: { head: undefined }, context: { locale: 'ro' } }, params: { mapId: 'x' } })).toEqual({})
  })

  it('reads the places’ names only for the Table and Analysis views, and only when the bundle serves every value', async () => {
    await serverLoad({})
    expect(readServerUatNamesMock).not.toHaveBeenCalled()
    canServerRenderTableRowsMock.mockReturnValue(false)
    await serverLoad({ view: 'table' })
    await serverLoad({ view: 'analysis' })
    expect(readServerUatNamesMock).not.toHaveBeenCalled()
    canServerRenderTableRowsMock.mockReturnValue(true)
    await serverLoad({ view: 'table' })
    expect(readServerUatNamesMock).toHaveBeenCalledTimes(1)
    await serverLoad({ view: 'analysis' })
    expect(readServerUatNamesMock).toHaveBeenCalledTimes(2)
  })

  it('names the map after a client navigation with an empty cache, from the answer of the read it started', async () => {
    pendingPublicMapPayloadMock.mockReturnValue(
      Promise.resolve({ title: 'Cheltuieli pe zone', description: '**Cheltuieli** pe zone metropolitane', snapshot: { state: { mapName: 'Numele dinainte' } } }),
    )
    const queryClient = { getQueryData: vi.fn(() => undefined), getQueryState: vi.fn(), ensureQueryData: vi.fn() }
    const { Route } = await import('./$mapId')
    const { loader, head } = Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<unknown>
      head: (input: Record<string, unknown>) => { meta: unknown[]; links: { rel: string; href: string }[] }
    }
    const data = await loader({ context: { queryClient }, params: { mapId: '73dyMJXG1FLg' }, location: { search: {} } })
    expect(pendingPublicMapPayloadMock).toHaveBeenCalledWith('73dyMJXG1FLg')
    expect(queryClient.ensureQueryData).not.toHaveBeenCalled()
    // head() reads the loader's data only: the cache is still empty.
    const built = head({ match: { loaderData: data, context: { locale: 'ro', siteUrl: 'https://transparenta.eu' } }, params: { mapId: '73dyMJXG1FLg' } })
    expect(built.meta).toContainEqual({ title: 'Cheltuieli pe zone — Transparenta.eu' })
    expect(built.meta).toContainEqual({ name: 'description', content: 'Cheltuieli pe zone metropolitane' })
    expect(built.links.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/maps/public/73dyMJXG1FLg' }])
  })

  it('keeps the root\'s head after a client navigation to a map that cannot be read', async () => {
    pendingPublicMapPayloadMock.mockReturnValue(Promise.reject(new Error('Public map not found')))
    const queryClient = { getQueryData: vi.fn(() => undefined), getQueryState: vi.fn(), ensureQueryData: vi.fn() }
    const { Route } = await import('./$mapId')
    const { loader } = Route as unknown as { loader: (input: Record<string, unknown>) => Promise<unknown> }
    await expect(loader({ context: { queryClient }, params: { mapId: 'noSuchMap000' }, location: { search: {} } })).resolves.toMatchObject({ head: undefined })
  })

  it('names its pending frame in the route itself, not the lazy part (the router arms the timer before that arrives)', async () => {
    const { Route } = await import('./$mapId')
    // The stubbed createFileRoute returns the route's options.
    const { pendingComponent } = Route as unknown as { pendingComponent?: unknown }
    const { MapViewerPublicPagePending } = await import('@/features/map-viewer/page/map-viewer-public-page-pending')
    expect(pendingComponent).toBe(MapViewerPublicPagePending)
  })

  it('names no map from a cache whose last read was a 404, and starts no read for it (Astra 1)', async () => {
    const queryClient = {
      getQueryData: vi.fn(() => publicMap),
      getQueryState: vi.fn(() => ({ error: { status: 404 } })),
      ensureQueryData: vi.fn(),
    }
    const { Route } = await import('./$mapId')
    const { loader } = Route as unknown as { loader: (input: Record<string, unknown>) => Promise<unknown> }
    await expect(loader({ context: { queryClient }, params: { mapId: '73dyMJXG1FLg' }, location: { search: {} } })).resolves.toMatchObject({ head: undefined })
    expect(startPublicMapReadMock).not.toHaveBeenCalled()
  })

  it('names no map either while a later failure keeps the 404 standing (a 503 after it, Astra r2 1)', async () => {
    const { keepPublicMapGone } = await import('@/features/advanced-map-analytics/hooks/public-map-read')
    const downAfterGone = keepPublicMapGone({ status: 503 }, { status: 404 })
    const queryClient = { getQueryData: vi.fn(() => publicMap), getQueryState: vi.fn(() => ({ error: downAfterGone })), ensureQueryData: vi.fn() }
    const { Route } = await import('./$mapId')
    const { loader } = Route as unknown as { loader: (input: Record<string, unknown>) => Promise<unknown> }
    await expect(loader({ context: { queryClient }, params: { mapId: '73dyMJXG1FLg' }, location: { search: {} } })).resolves.toMatchObject({ head: undefined })
    expect(startPublicMapReadMock).not.toHaveBeenCalled()
  })

  it('names the map in the browser from the cache, without waiting for a read', async () => {
    const queryClient = { getQueryData: vi.fn(() => publicMap), getQueryState: vi.fn(), ensureQueryData: vi.fn() }
    const { Route } = await import('./$mapId')
    const { loader } = Route as unknown as { loader: (input: Record<string, unknown>) => Promise<unknown> }
    await expect(loader({ context: { queryClient }, params: { mapId: '73dyMJXG1FLg' }, location: { search: {} } })).resolves.toMatchObject({
      head: { title: 'Cheltuieli pe zone' },
    })
    expect(queryClient.ensureQueryData).not.toHaveBeenCalled()
  })

  it('never fails the page when the names cannot be read', async () => {
    readServerUatNamesMock.mockRejectedValueOnce(new Error('no file'))
    await expect(serverLoad({ view: 'table' })).resolves.toMatchObject({ data: { head: { title: 'Cheltuieli pe zone' } } })
  })
})
