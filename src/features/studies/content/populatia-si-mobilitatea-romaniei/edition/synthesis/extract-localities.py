"""Run with the path to the study's istorie/metro-uat/date.json after metro_uat.py."""
import json
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
data = json.loads(Path(sys.argv[1]).read_text())
places = {}
groups = {}
rows = []
fields = ('uat', 'judet', 'domiciliu_2021', 'domiciliu_2022', 'domiciliu_2026',
          'locuinte_2021', 'locuinte_2025', 'terminate_2025')
for r in data['localitati']:
    code = r['siruta']
    assert code not in places
    places[code] = [r[k] for k in fields]
    if r['rol'] == 'Împrejurimi' and r['lege'] and r['ambele_min_20']:
        rows.append([r['uat'] + ' · ' + r['judet'], *[format(r[k], ',').replace(',', '.')
                     for k in (*fields[3:7], 'terminate_2022_25')]])
for r in data['apartenente']:
    c, i = r['cod_centru'], r['siruta']
    g = groups.setdefault(c, dict(law=[], fua=None if r['in_fua'] is None else []))
    assert i != c and c in places and i in places
    assert (r['in_fua'] is None) == (g['fua'] is None)
    for key, flag in [('law', 'in_lege'), ('fua', 'in_fua')]:
        if r[flag]:
            assert i not in g[key]
            g[key].append(i)
assert (len(rows), len(places), len(groups)) == (13, 1258, 100)
assert sum(len(g['law']) for g in groups.values()) == 1193
assert sum(g['fua'] is not None for g in groups.values()) == 35


def save(path, value):
    path.write_text(json.dumps(value, separators=(',', ':'), ensure_ascii=False))


save(here / 'localities.json', dict(places=places, groups=groups, rows=rows))
# Refresh the static table snapshot via vitest run .../edition/chart-tables.test.tsx -u.
