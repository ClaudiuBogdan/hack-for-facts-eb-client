import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';

const useAdvancedMapAnalyticsPublicMapQueryMock = vi.fn();
const mapAnalyticsPublicViewMock = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: Readonly<{ to: string; children: ReactNode }>) => <a href={to}>{children}</a>,
  useCanGoBack: () => false,
}));

vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', () => ({
  useAdvancedMapAnalyticsPublicMapQuery: (...args: unknown[]) =>
    useAdvancedMapAnalyticsPublicMapQueryMock(...args),
}));

vi.mock('./map-analytics-public-view', () => ({
  MapAnalyticsPublicView: (props: unknown) => {
    mapAnalyticsPublicViewMock(props);
    return <div data-testid="map-analytics-public-view" />;
  },
}));

function createGroupedSeriesData(seriesId = 'series_1') {
  return {
    manifest: {
      generated_at: '2026-03-01T10:00:00.000Z',
      format: 'wide_matrix_v1' as const,
      granularity: 'UAT' as const,
      series: [
        {
          series_id: seriesId,
          unit: 'RON',
          defined_value_count: 1,
        },
      ],
    },
    payload: {
      mime: 'text/csv' as const,
      compression: 'none' as const,
      data: `siruta_code,${seriesId}\n1001,10`,
    },
    warnings: [],
  };
}

describe('MapAnalyticsPublicPage', () => {
  beforeEach(() => {
    useAdvancedMapAnalyticsPublicMapQueryMock.mockReset();
    mapAnalyticsPublicViewMock.mockReset();
  });

  it('shows loading state while fetching', async () => {
    useAdvancedMapAnalyticsPublicMapQueryMock.mockReturnValue({
      isLoading: true,
      data: null,
      error: null,
    });

    const { MapAnalyticsPublicPage } = await import('./map-analytics-public-page');
    render(<MapAnalyticsPublicPage publicId="map1" />);

    expect(screen.getByText('Loading public map...')).toBeInTheDocument();
  });

  it('renders the public view with API-loaded state', async () => {
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Public map' });
    const groupedSeriesData = createGroupedSeriesData();

    useAdvancedMapAnalyticsPublicMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        description: '# Public description',
        groupedSeriesData,
        lastSnapshot: {
          config: mapState,
        },
      },
    });

    const { MapAnalyticsPublicPage } = await import('./map-analytics-public-page');
    render(<MapAnalyticsPublicPage publicId="map1" />);

    await waitFor(() => {
      expect(screen.getByTestId('map-analytics-public-view')).toBeInTheDocument();
    });

    expect(mapAnalyticsPublicViewMock).toHaveBeenCalledWith(
      expect.objectContaining({
        mapDescription: '# Public description',
        bundledGroupedSeriesData: groupedSeriesData,
        bundledRemoteBaseSeriesHash: expect.any(String),
        mapState: expect.objectContaining({ mapName: 'Public map' }),
        setMapState: expect.any(Function),
      })
    );
  });

  it('passes map viewport overrides to the public view without mutating state', async () => {
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Public map',
      mapZoom: 7,
      mapCenter: [45.5, 24.2],
    });
    const groupedSeriesData = createGroupedSeriesData();

    useAdvancedMapAnalyticsPublicMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        description: '# Public description',
        groupedSeriesData,
        lastSnapshot: {
          config: mapState,
        },
      },
    });

    const { MapAnalyticsPublicPage } = await import('./map-analytics-public-page');
    render(
      <MapAnalyticsPublicPage
        publicId="map1"
        mapZoomOverride={9.3}
        mapCenterOverride={[46.7, 25.1]}
      />
    );

    await waitFor(() => {
      expect(mapAnalyticsPublicViewMock).toHaveBeenCalledWith(
        expect.objectContaining({
          mapZoomOverride: 9.3,
          mapCenterOverride: [46.7, 25.1],
          mapState: expect.objectContaining({
            mapZoom: 7,
            mapCenter: [45.5, 24.2],
          }),
        })
      );
    });
  });

  it('forwards viewport change callback to the public view', async () => {
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Public map' });
    const groupedSeriesData = createGroupedSeriesData();
    const onMapViewportChange = vi.fn();

    useAdvancedMapAnalyticsPublicMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        description: '# Public description',
        groupedSeriesData,
        lastSnapshot: {
          config: mapState,
        },
      },
    });

    const { MapAnalyticsPublicPage } = await import('./map-analytics-public-page');
    render(<MapAnalyticsPublicPage publicId="map1" onMapViewportChange={onMapViewportChange} />);

    await waitFor(() => {
      expect(screen.getByTestId('map-analytics-public-view')).toBeInTheDocument();
    });

    expect(getLatestPublicViewProps()).toEqual(
      expect.objectContaining({
        onMapViewportChange,
      })
    );
    expect(onMapViewportChange).not.toHaveBeenCalled();
  });

  it('shows a generic sentence, not the raw message, when the read fails for another reason', async () => {
    useAdvancedMapAnalyticsPublicMapQueryMock.mockReturnValue({
      isLoading: false,
      data: null,
      error: new Error('Public map detail response missing grouped-series bundled data.'),
    });

    const { MapAnalyticsPublicPage } = await import('./map-analytics-public-page');
    render(<MapAnalyticsPublicPage publicId="map1" />);

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the map" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(
      screen.queryByText('Public map detail response missing grouped-series bundled data.')
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mergi la prima pagină' })).toHaveAttribute('href', '/');
  });

  it('shows the not-found card, without the API message, when the read answers 404', async () => {
    useAdvancedMapAnalyticsPublicMapQueryMock.mockReturnValue({
      isLoading: false,
      data: null,
      error: new AdvancedMapAnalyticsApiError(
        'Public map not found. The provided ID looks like an internal map ID (ama_...). Use the map public ID from a published map URL.',
        404
      ),
    });

    const { MapAnalyticsPublicPage } = await import('./map-analytics-public-page');
    render(<MapAnalyticsPublicPage publicId="map1" />);

    expect(screen.getByRole('heading', { level: 1, name: "This map isn't public (or no longer is)" })).toBeInTheDocument();
    expect(screen.queryByText(/internal map ID/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mergi la prima pagină' })).toHaveAttribute('href', '/');
  });
});

function getLatestPublicViewProps(): {
  onMapViewportChange?: (nextViewport: { mapZoom?: number; mapCenter?: [number, number] }) => void;
  setMapState: (
    updater:
      | AdvancedMapAnalyticsUrlState
      | ((previousState: AdvancedMapAnalyticsUrlState) => AdvancedMapAnalyticsUrlState)
  ) => void;
} {
  const latestCallIndex = mapAnalyticsPublicViewMock.mock.calls.length - 1;
  const latestCall = mapAnalyticsPublicViewMock.mock.calls[latestCallIndex]?.[0] as
    | {
        onMapViewportChange?: (nextViewport: { mapZoom?: number; mapCenter?: [number, number] }) => void;
        setMapState: (
          updater:
            | AdvancedMapAnalyticsUrlState
            | ((previousState: AdvancedMapAnalyticsUrlState) => AdvancedMapAnalyticsUrlState)
        ) => void;
      }
    | undefined;

  if (!latestCall) {
    throw new Error('Missing MapAnalyticsPublicView props.');
  }

  return latestCall;
}
