import { describe, expect, it } from 'vitest';
import {
  evaluateGroupedValueSeries,
  projectGroupedValuesToSiruta,
  resolveSeriesDisplayValueForSiruta,
} from '@/lib/map-series/grouping';
import { MapGroupedValueSeriesConfigurationSchema, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics';
import type { MapSeriesDomainCache, MapSeriesVectorCache } from '@/lib/map-series/interfaces';

describe('map series grouping helpers', () => {
  const partialGrouping: MapGroupWorkspace = {
    id: 'manual',
    key: 'manual',
    label: 'Manual groups',
    groups: [{ id: 'grp_1', memberSirutaCodes: ['1001', '1002', '1003'] }],
  };
  const groupedSeries = MapGroupedValueSeriesConfigurationSchema.parse({
    id: 'grouped',
    type: 'map-grouped-value-series',
    sourceSeriesId: 'source',
    groupWorkspaceId: 'manual',
    aggregation: 'sum',
  });
  const partialSourceValues = new Map([['1001', '10'], ['1002', undefined], ['1003', '5']]);

  it('sums the members of a grouped series that have a value', () => {
    const vector = evaluateGroupedValueSeries({ series: groupedSeries, grouping: partialGrouping, sourceValues: partialSourceValues });
    expect(vector.get('grp_1')).toBe('15');
  });

  it('never sums a grouped series whose source cannot be added', () => {
    const vector = evaluateGroupedValueSeries({
      series: groupedSeries,
      grouping: partialGrouping,
      sourceValues: new Map([['1001', '10'], ['1002', '2'], ['1003', '5']]),
      aggregation: 'not_additive',
    });
    expect(vector.has('grp_1')).toBe(true);
    expect(vector.get('grp_1')).toBeUndefined();
  });

  it('projects group-domain values to member UAT polygons for map rendering', () => {
    const groupWorkspaces: MapGroupWorkspace[] = [
      {
        id: 'manual',
        key: 'manual',
        label: 'Manual groups',
        groups: [
          {
            id: 'grp_1',
            memberSirutaCodes: ['1001', '1002'],
          },
        ],
      },
    ];

    const projected = projectGroupedValuesToSiruta({
      valuesBySeriesId: new Map([['grouped', new Map([['grp_1', "25"]])]]),
      domainsBySeriesId: new Map([['grouped', { type: 'group', groupWorkspaceId: 'manual' }]]),
      groupWorkspaces,
    });

    expect(projected.get('grouped')?.get('1001')).toBe("25");
    expect(projected.get('grouped')?.get('1002')).toBe("25");
    expect(projected.get('grouped')?.has('grp_1')).toBe(false);
  });

  it('resolves grouped display values from the group id instead of member UAT ids', () => {
    const valuesBySeriesId: MapSeriesVectorCache = new Map([
      [
        'grouped',
        new Map([
          ['grp_1', "25"],
          ['1001', "10"],
        ]),
      ],
    ]);
    const domainsBySeriesId: MapSeriesDomainCache = new Map([
      ['grouped', { type: 'group', groupWorkspaceId: 'manual' }],
    ]);
    const groupValuesBySirutaCode = new Map([
      ['1001', { manual: 'grp_1' }],
      ['1002', { manual: 'grp_1' }],
    ]);

    expect(
      resolveSeriesDisplayValueForSiruta({
        seriesId: 'grouped',
        sirutaCode: '1001',
        valuesBySeriesId,
        domainsBySeriesId,
        groupValuesBySirutaCode,
      })
    ).toBe('25');
    expect(
      resolveSeriesDisplayValueForSiruta({
        seriesId: 'grouped',
        sirutaCode: '1002',
        valuesBySeriesId,
        domainsBySeriesId,
        groupValuesBySirutaCode,
      })
    ).toBe('25');
  });
});
