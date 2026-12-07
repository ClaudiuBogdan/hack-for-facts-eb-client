import { describe, expect, it } from 'vitest';
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport';
import { isPublicMapGone, keepPublicMapGone } from './public-map-read';

describe('a public map gone (Astra r2 1)', () => {
  const notFound = () => new AdvancedMapAnalyticsApiError('Public map not found', 404);
  const down = () => new AdvancedMapAnalyticsApiError('Service unavailable', 503);

  it('is gone on the API’s 404 only, not on another failure', () => {
    expect(isPublicMapGone(notFound())).toBe(true);
    expect(isPublicMapGone(down())).toBe(false);
    expect(isPublicMapGone(new TypeError('Failed to fetch'))).toBe(false);
    expect(isPublicMapGone(null)).toBe(false);
  });

  it('stays gone through later failures of another kind, one after another', () => {
    const first = keepPublicMapGone(down(), notFound());
    expect(isPublicMapGone(first)).toBe(true);
    const second = keepPublicMapGone(new TypeError('Failed to fetch'), first);
    expect(isPublicMapGone(second)).toBe(true);
  });

  it('is not gone for a failure after a read that succeeded (no error before it)', () => {
    expect(isPublicMapGone(keepPublicMapGone(down(), null))).toBe(false);
  });
});
