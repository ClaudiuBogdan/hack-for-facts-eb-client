"""Finding 1's morph map (the studies prototype d01-places-and-people): writes a
light frame module (outline, landmarks), a lazy dots module (coordinates,
residents, county borders) and a lazy names module for the tooltip; lines are
simplified for the size the figure is drawn at. The CSV comes from the scrapper
repo's experimental/romania-commuting-study, read only. Run with python3 -I.

usage: python3 -I scripts/build-study-d01-morph.py <rank-size.csv> <uat-map-geometry.json> <out-dir>
"""
import csv
import json
import re
import sys

csv_path, geo_path, out_dir = sys.argv[1:4]
geo = json.load(open(geo_path))
at = {s: i for i, s in enumerate(geo['siruta'])}
rows = sorted((r for r in csv.DictReader(open(csv_path)) if r['measure'] == 'resident_2021'), key=lambda r: int(r['rank']))
assert len(rows) == 3181 and [int(r['rank']) for r in rows] == list(range(1, 3182))

xs, ys, pop = [], [], []
for r in rows:
    i = at[r['siruta']]
    xs.append(geo['labels'][3 * i])
    ys.append(geo['labels'][3 * i + 1])
    pop.append(int(r['population']))

# The groups are rank ranges; the client takes their sizes from the PS.* claims.
TOP, MIDDLE = 204, 476
assert sum(pop) == 19053815
assert sum(pop[:TOP]) == 9529215 and sum(pop[TOP:TOP + MIDDLE]) == 3209301 and sum(pop[TOP + MIDDLE:]) == 6315299
assert min(pop[:TOP]) > max(pop[TOP:]), 'the top group must be strictly the most populous'
assert pop[TOP + MIDDLE - 1] >= 5000 > pop[TOP + MIDDLE], 'the middle group must end at 5,000'
assert all(isinstance(v, int) for v in xs + ys)

TOLERANCE = 2.5  # grid units; the grid is 4,000 wide and drawn at most ~900 px, so about half a pixel


def polylines(path):
    """Parses 'M x y l dx dy ...' runs into absolute point lists."""
    lines = []
    for run in path.split('M')[1:]:
        head, _, rest = run.partition('l')
        x, y = (int(v) for v in re.findall(r'-?\d+', head))
        points = [(x, y)]
        deltas = [int(v) for v in re.findall(r'-?\d+', rest)]
        assert len(deltas) % 2 == 0
        for k in range(0, len(deltas), 2):
            x += deltas[k]
            y += deltas[k + 1]
            points.append((x, y))
        lines.append(points)
    return lines


def distance(p, a, b):
    (px, py), (ax, ay), (bx, by) = p, a, b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
    return abs(dy * px - dx * py + bx * ay - by * ax) / (dx * dx + dy * dy) ** 0.5


def simplify(points):
    """Douglas-Peucker, iterative; keeps both ends."""
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        worst, index = 0.0, -1
        for k in range(first + 1, last):
            d = distance(points[k], points[first], points[last])
            if d > worst:
                worst, index = d, k
        if worst > TOLERANCE:
            keep[index] = True
            stack.append((first, index))
            stack.append((index, last))
    return [p for p, k in zip(points, keep) if k]


def encode(lines):
    out = []
    for points in lines:
        (x, y), rest = points[0], points[1:]
        parts = [f'M{x} {y}l']
        px, py = x, y
        deltas = []
        for qx, qy in rest:
            deltas.append(f'{qx - px} {qy - py}')
            px, py = qx, qy
        out.append(parts[0] + ' '.join(deltas).replace(' -', '-'))
    return ''.join(out)


def chained(lines):
    """Joins runs that meet end to end (either way round), so a border is one run, not many."""
    lines = [list(p) for p in lines]
    changed = True
    while changed:
        changed = False
        ends = {}
        for k, p in enumerate(lines):
            ends.setdefault(p[0], []).append(k)
            ends.setdefault(p[-1], []).append(k)
        used = set()
        merged = []
        for k, p in enumerate(lines):
            if k in used:
                continue
            used.add(k)
            line = p
            grew = True
            while grew:
                grew = False
                for j in ends.get(line[-1], []):
                    if j in used:
                        continue
                    q = lines[j]
                    if q[0] == line[-1]:
                        line = line + q[1:]
                    elif q[-1] == line[-1]:
                        line = line + q[::-1][1:]
                    else:
                        continue
                    used.add(j)
                    grew = changed = True
                    break
            merged.append(line)
        lines = merged
    return lines


def simplified(path):
    lines = polylines(path)
    runs = len(lines)
    lines = chained(lines)
    print(f'  {runs} runs -> {len(lines)}')
    before = sum(len(p) for p in lines)
    lines = [simplify(p) for p in lines]
    after = sum(len(p) for p in lines)
    print(f'  {before} points -> {after}')
    return encode(lines)


print('outline'); outline = simplified(geo['outline'])
print('counties'); counties = simplified(geo['countyBorders'])

HEADER = (
    '// Generated by scripts/build-study-d01-morph.py from population-shares/rank-size.csv (resident_2021) and the\n'
    '// ANCPI UAT label points in features/statistics/data/uat-map-geometry.json; lines simplified to\n'
    f'// {TOLERANCE} grid units. Group sums were checked against the PS.* claims. Do not edit by hand.\n\n'
)

landmarks = [
    {'name': rows[k]['uat'].replace('Municipiul ', ''), 'x': xs[k], 'y': ys[k], 'residents': pop[k]}
    for k in range(7)
]
with open(f'{out_dir}/d01.morph.frame.ts', 'w') as f:
    f.write(HEADER)
    f.write('/** What the page needs before the dots arrive: the grid, the country, the seven largest by rank. */\n\n')
    f.write(f"export const FRAME_GRID = {{ width: {geo['width']}, height: {geo['height']} }} as const\n\n")
    f.write(f'export const FRAME_OUTLINE = {json.dumps(outline)}\n\n')
    f.write('export interface Landmark {\n  readonly name: string\n  readonly x: number\n  readonly y: number\n  readonly residents: number\n}\n\n')
    f.write(f'export const FRAME_LANDMARKS: readonly Landmark[] = {json.dumps(landmarks, ensure_ascii=False)}\n')

with open(f'{out_dir}/d01.morph.dots.ts', 'w') as f:
    f.write(HEADER)
    f.write('/** Loaded when the map nears the screen. */\n\n')
    f.write('/** The borders between counties, as open lines. */\n')
    f.write(f'export const DOTS_COUNTY_BORDERS = {json.dumps(counties)}\n\n')
    f.write('/** Per locality, by rank: x, y on the grid. */\n')
    f.write(f"export const DOTS_XY: readonly number[] = {json.dumps([v for pair in zip(xs, ys) for v in pair], separators=(',', ':'))}\n\n")
    f.write('/** Per locality, by rank: residents at the 2021 census. */\n')
    f.write(f"export const DOTS_RESIDENTS: readonly number[] = {json.dumps(pop, separators=(',', ':'))}\n")

# For the tooltip, loaded on the first hover: the name without its kind prefix,
# the kind from the ANCPI geometry, the county from the CSV.
KIND_CODE = {'comuna': 'c', 'oras': 'o', 'municipiu': 'm', 'resedinta': 'r', 'capitala': 'b'}
names, kinds, county_of = [], [], []
counties_list = sorted({r['county'] for r in rows})
for r in rows:
    name = r['uat']
    for prefix in ('Municipiul ', 'Orașul '):
        if name.startswith(prefix):
            name = name[len(prefix):]
    assert '|' not in name
    names.append(name)
    kinds.append(KIND_CODE[geo['kind'][at[r['siruta']]]])
    county_of.append(counties_list.index(r['county']))
print('kinds', {k: kinds.count(k) for k in sorted(set(kinds))})
print('sample', [(names[k], kinds[k], counties_list[county_of[k]]) for k in (0, 1, 22, 300, 301, 302, 3000)])
with open(f'{out_dir}/d01.morph.names.ts', 'w') as f:
    f.write(HEADER)
    f.write('/** Loaded on the first hover over the map. Per locality, by rank. */\n\n')
    f.write('/** Names without the „Municipiul”/„Orașul” prefix, joined by |. */\n')
    f.write(f'export const NAMES = {json.dumps("|".join(names), ensure_ascii=False)}\n\n')
    f.write('/** Kind, one letter per locality: c comună, o oraș, m municipiu, r county seat, b the capital. */\n')
    f.write(f'export const NAME_KINDS = {json.dumps("".join(kinds))}\n\n')
    f.write(f'export const NAME_COUNTIES: readonly string[] = {json.dumps(counties_list, ensure_ascii=False)}\n\n')
    f.write('/** Per locality, its index in NAME_COUNTIES. */\n')
    f.write(f"export const NAME_COUNTY_OF: readonly number[] = {json.dumps(county_of, separators=(',', ':'))}\n")
print('ok', len(pop))
