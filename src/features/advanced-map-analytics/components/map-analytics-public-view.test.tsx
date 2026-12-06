import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';

let latestInteractiveMapProps: Record<string, unknown> | undefined;

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => true,
}));

vi.mock('@/lib/hooks/useUserCurrency', () => ({
  useUserCurrency: () => ['RON'],
}));

vi.mock('@/lib/hooks/useUserInflationAdjusted', () => ({
  useUserInflationAdjusted: () => [false],
}));

vi.mock('@/lib/hooks/useEntityDetails', () => ({
  useEntityProfile: () => ({ data: null, isLoading: false, error: null }),
}));

vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: () => ({
    data: { type: 'FeatureCollection', features: [] },
    isLoading: false,
    isPending: false,
    error: null,
  }),
}));

vi.mock('@/hooks/useAdvancedMapAnalyticsSeriesData', () => ({
  useAdvancedMapAnalyticsSeriesData: () => ({
    valuesBySeriesId: new Map(),
    mapValuesBySeriesId: new Map(),
    domainsBySeriesId: new Map(),
    unitsBySeriesId: new Map(),
    warnings: [],
    activeSeriesId: undefined,
    activeValues: undefined,
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/hooks/useAdvancedMapAnalyticsBins', () => ({
  useAdvancedMapAnalyticsBins: () => ({
    activeBinsPreset: undefined,
    binsClassification: { groupsBySiruta: new Map(), palette: [] },
    binsCanApply: false,
    activeNoDataConfig: undefined,
  }),
}));

vi.mock('@/hooks/useAdvancedMapAnalyticsTableBinsFilter', () => ({
  useAdvancedMapAnalyticsTableBinsFilter: () => ({
    filteredRows: [],
    binsFilterSections: [],
    hasActiveBinFilters: false,
  }),
}));

vi.mock('@/components/ssr/ClientOnly', () => ({
  ClientOnly: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/maps/InteractiveMap', () => ({
  InteractiveMap: (props: Record<string, unknown>) => {
    latestInteractiveMapProps = props;
    return <div data-testid="interactive-map" />;
  },
}));

vi.mock('./map-analytics-quick-actions', () => ({
  MapAnalyticsQuickActions: () => null,
}));

describe('MapAnalyticsPublicView', () => {
  it('lets the map zoom out to minimum zoom 4.5', async () => {
    const { MapAnalyticsPublicView } = await import('./map-analytics-public-view');

    render(
      <MapAnalyticsPublicView
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({ activeView: 'map', mapName: 'Public Map' })}
        setMapState={vi.fn()}
        mapDescription=""
      />
    );

    await screen.findByTestId('interactive-map');
    expect(latestInteractiveMapProps?.minZoom).toBe(4.5);
  });
});
