import { describe, expect, it } from 'vitest';
import { buildAdvancedMapDatasetUatDirectory } from './use-advanced-map-dataset-uat-directory';
import uatGeoJson from '../../../../public/geojson/uat-2026-10-28.json';

describe('advanced-map-dataset-uat-directory', () => {
  it('loads the editor directory from local geojson data', () => {
    const directory = buildAdvancedMapDatasetUatDirectory(uatGeoJson);

    expect(directory.rows.length).toBeGreaterThan(3000);
    expect(directory.rows[0]).toMatchObject({
      sirutaCode: expect.any(String),
      cui: expect.any(String),
      name: expect.any(String),
      countyName: expect.any(String),
    });

    const known = directory.bySirutaCode.get('153400');
    expect(known).toMatchObject({
      sirutaCode: '153400',
      cui: '4781141',
      name: 'Năsturelu',
      countyName: 'Teleorman',
      countyCode: 'TR',
    });

    const sibiu = directory.bySirutaCode.get('143450');
    expect(sibiu).toMatchObject({
      sirutaCode: '143450',
      name: 'Sibiu',
      countyName: 'Sibiu',
      levelName: 'Municipiu resedinta de judet',
    });
  });

  it('lists UATs by name, then county, so two of the same name keep one order', () => {
    const { rows } = buildAdvancedMapDatasetUatDirectory(uatGeoJson);
    const collator = new Intl.Collator('ro');
    const sameName = rows.filter((row, index) => rows[index + 1]?.name === row.name);

    expect(sameName.length).toBeGreaterThan(0);
    for (let index = 1; index < rows.length; index += 1) {
      const previous = rows[index - 1]!;
      const current = rows[index]!;
      const byName = collator.compare(previous.name, current.name);
      expect(byName < 0 || (byName === 0 && collator.compare(previous.countyName, current.countyName) <= 0)).toBe(true);
    }
  });
});
