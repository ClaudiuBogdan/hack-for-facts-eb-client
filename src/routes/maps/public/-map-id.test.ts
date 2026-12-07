import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';

const routeStub = vi.fn((options: Record<string, unknown>) => options);
const notFoundError = new Error('not-found');
const notFoundMock = vi.fn(() => notFoundError);
const warmAdvancedAnalyticsMapResourcesMock = vi.fn();
const advancedMapAnalyticsPublicMapQueryOptionsMock = vi.fn();
const startPublicMapReadMock = vi.fn();
const pendingPublicMapPayloadMock = vi.fn((_publicId: string): Promise<unknown> | undefined => undefined);

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => routeStub,
  notFound: notFoundMock,
}));

vi.mock('@/features/advanced-map-analytics/analytics-map-warmup', () => ({
  warmAdvancedAnalyticsMapResources: warmAdvancedAnalyticsMapResourcesMock,
}));

vi.mock('@/features/advanced-map-analytics/hooks/public-map-read', () => ({
  startPublicMapRead: startPublicMapReadMock,
  pendingPublicMapPayload: pendingPublicMapPayloadMock,
  publicMapQueryKey: (publicId: string) => ['advanced-map-analytics', 'public', publicId],
}));

vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: () => 'https://transparenta.eu' }));
vi.mock('@/lib/i18n', async () => {
  const { setupI18n } = await import('@lingui/core');
  return { translatorFor: (locale: string) => setupI18n({ locale, messages: { [locale]: {} } }) };
});

const canServerRenderTableRowsMock = vi.fn(() => true);
const readServerUatNamesMock = vi.fn(async () => [['1001', 'Alba', 'Alba']]);
vi.mock('@/features/map-viewer/model/use-map-viewer-data', () => ({ canServerRenderTableRows: canServerRenderTableRowsMock }));
vi.mock('@/features/map-viewer/model/map-viewer-uat-names', () => ({
  mapViewerUatNamesQueryOptions: (mapViewType: string) => ({ queryKey: ['map-viewer-uat-names', mapViewType], queryFn: readServerUatNamesMock }),
}));

// The server's path only: the browser's loader never imports the decoding hooks.
vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', () => ({
  advancedMapAnalyticsPublicMapQueryOptions: advancedMapAnalyticsPublicMapQueryOptionsMock,
  warmCountyBoundariesIfUsed: (queryClient: unknown, publicMap: { lastSnapshot?: { config?: { mapLayers?: { countyBoundaries?: boolean } } } } | undefined) => {
    if (publicMap?.lastSnapshot?.config?.mapLayers?.countyBoundaries) {
      void warmAdvancedAnalyticsMapResourcesMock({ queryClient, includeCountyGeoJson: true, preloadInteractiveMap: false });
    }
  },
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
  });

  it('starts the map\'s payload read and the base warm-up in the browser, leaving the decoding to the page', async () => {
    const queryClient = {
      getQueryData: vi.fn(),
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
    expect(warmAdvancedAnalyticsMapResourcesMock).toHaveBeenCalledTimes(1);
    expect(warmAdvancedAnalyticsMapResourcesMock).toHaveBeenCalledWith({
      queryClient,
    });
  });

  it('waits for the base warm-up on a hover preload only, so its code arrives inside the quiet preload', async () => {
    let settle: () => void = () => undefined;
    warmAdvancedAnalyticsMapResourcesMock.mockReturnValue(
      new Promise<void>((resolve) => {
        settle = resolve;
      }),
    );
    const queryClient = {
      getQueryData: vi.fn(),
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
      ensureQueryData: vi.fn(() => new Promise(() => {})),
    };
    const loader = await importLoader();

    // No read under way (offline, or the page's query already fetching): nothing to name the head with.
    await expect(
      loader({ context: { queryClient }, params: { mapId: 'public-map-3' } }),
    ).resolves.toEqual({ requestSiteUrl: 'https://transparenta.eu', head: undefined });
    // The request starts at click time; the decoding query is never run by the route.
    expect(startPublicMapReadMock).toHaveBeenCalledTimes(1);
    expect(queryClient.ensureQueryData).not.toHaveBeenCalled();
    expect(warmAdvancedAnalyticsMapResourcesMock).toHaveBeenCalledWith({
      queryClient,
    });
  });

  it('does await the map while server-rendering', async () => {
    let settle: (value: unknown) => void = () => {};
    const queryClient = {
      getQueryData: vi.fn(),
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
    await vi.waitFor(() => expect(queryClient.ensureQueryData).toHaveBeenCalledWith({ queryKey: ['advanced-map-analytics', 'public', 'public-map-4'] }));
    expect(finished).toBe(false);

    settle({ lastSnapshot: { config: { mapLayers: { countyBoundaries: true } } } });
    await pending;
    expect(finished).toBe(true);
    expect(warmAdvancedAnalyticsMapResourcesMock).toHaveBeenNthCalledWith(2, {
      queryClient,
      includeCountyGeoJson: true,
      preloadInteractiveMap: false,
    });
  });

  it('does not let a failed map fetch reject the client navigation', async () => {
    const queryClient = {
      getQueryData: vi.fn(),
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
  ])('keeps %s as the original error while server-rendering', async (_label, failure) => {
    const queryClient = {
      getQueryData: vi.fn(),
      ensureQueryData: vi.fn().mockRejectedValue(failure),
    };
    const loader = await importLoader();

    await expect(
      asServerRender(() => loader({ context: { queryClient }, params: { mapId: 'public-map-6' } })),
    ).rejects.toBe(failure);
    expect(notFoundMock).not.toHaveBeenCalled();
  });
});

describe('maps public route: server-rendered head and table names', () => {
  beforeEach(() => {
    vi.resetModules()
    canServerRenderTableRowsMock.mockReset().mockReturnValue(true)
    pendingPublicMapPayloadMock.mockReset().mockReturnValue(undefined)
    readServerUatNamesMock.mockClear()
    advancedMapAnalyticsPublicMapQueryOptionsMock.mockImplementation((publicId: string) => ({ queryKey: ['advanced-map-analytics', 'public', publicId] }))
  })

  const publicMap = {
    title: 'Titlu publicat',
    description: '**Cheltuieli** pe zone metropolitane',
    lastSnapshot: { config: { mapName: 'Cheltuieli pe zone', mapViewType: 'UAT', mapLayers: { countyBoundaries: false } } },
  }

  async function serverLoad(search: Record<string, unknown>) {
    const queryClient = {
      getQueryData: vi.fn(),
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
    expect(data).toEqual({ requestSiteUrl: 'https://transparenta.eu', head: { title: 'Cheltuieli pe zone', description: 'Cheltuieli pe zone metropolitane' } })
    const { Route } = await import('./$mapId')
    const { head } = Route as unknown as { head: (input: Record<string, unknown>) => { meta: unknown[]; links: { rel: string; href: string }[] } }
    const built = head({ match: { loaderData: data, context: { locale: 'ro' } }, params: { mapId: '73dyMJXG1FLg' } })
    expect(built.meta).toContainEqual({ title: 'Cheltuieli pe zone — Transparenta.eu' })
    expect(built.meta).toContainEqual({ name: 'description', content: 'Cheltuieli pe zone metropolitane' })
    expect(built.links.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/maps/public/73dyMJXG1FLg' }])
  })

  it('keeps the root’s head for a not-found match and for a map the browser has not read yet', async () => {
    const { Route } = await import('./$mapId')
    const { head } = Route as unknown as { head: (input: Record<string, unknown>) => unknown }
    expect(head({ match: { loaderData: undefined, context: { locale: 'ro' } }, params: { mapId: 'x' } })).toEqual({})
    expect(head({ match: { loaderData: { requestSiteUrl: undefined, head: undefined }, context: { locale: 'ro' } }, params: { mapId: 'x' } })).toEqual({})
  })

  it('reads the rows’ names only for the Table view, and only when the bundle serves every value', async () => {
    await serverLoad({})
    expect(readServerUatNamesMock).not.toHaveBeenCalled()
    await serverLoad({ view: 'analysis' })
    expect(readServerUatNamesMock).not.toHaveBeenCalled()
    canServerRenderTableRowsMock.mockReturnValue(false)
    await serverLoad({ view: 'table' })
    expect(readServerUatNamesMock).not.toHaveBeenCalled()
    canServerRenderTableRowsMock.mockReturnValue(true)
    await serverLoad({ view: 'table' })
    expect(readServerUatNamesMock).toHaveBeenCalledTimes(1)
  })

  it('names the map after a client navigation with an empty cache, from the answer of the read it started', async () => {
    pendingPublicMapPayloadMock.mockReturnValue(
      Promise.resolve({ title: 'Titlu publicat', description: '**Cheltuieli** pe zone metropolitane', snapshot: { state: { mapName: 'Cheltuieli pe zone' } } }),
    )
    const queryClient = { getQueryData: vi.fn(() => undefined), ensureQueryData: vi.fn() }
    const { Route } = await import('./$mapId')
    const { loader, head } = Route as unknown as {
      loader: (input: Record<string, unknown>) => Promise<unknown>
      head: (input: Record<string, unknown>) => { meta: unknown[]; links: { rel: string; href: string }[] }
    }
    const data = await loader({ context: { queryClient }, params: { mapId: '73dyMJXG1FLg' }, location: { search: {} } })
    expect(pendingPublicMapPayloadMock).toHaveBeenCalledWith('73dyMJXG1FLg')
    expect(queryClient.ensureQueryData).not.toHaveBeenCalled()
    // head() reads the loader's data only: the cache is still empty.
    const built = head({ match: { loaderData: data, context: { locale: 'ro' } }, params: { mapId: '73dyMJXG1FLg' } })
    expect(built.meta).toContainEqual({ title: 'Cheltuieli pe zone — Transparenta.eu' })
    expect(built.meta).toContainEqual({ name: 'description', content: 'Cheltuieli pe zone metropolitane' })
    expect(built.links.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/maps/public/73dyMJXG1FLg' }])
  })

  it('keeps the root\'s head after a client navigation to a map that cannot be read', async () => {
    pendingPublicMapPayloadMock.mockReturnValue(Promise.reject(new Error('Public map not found')))
    const queryClient = { getQueryData: vi.fn(() => undefined), ensureQueryData: vi.fn() }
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

  it('names the map in the browser from the cache, without waiting for a read', async () => {
    const queryClient = { getQueryData: vi.fn(() => publicMap), ensureQueryData: vi.fn() }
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
