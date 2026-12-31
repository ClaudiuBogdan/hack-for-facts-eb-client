"""Generate the Eurostat prototype's local SVG paths from world-atlas 2.0.2.

See docs/design/eurostat/design.md for the source and build instructions.
Only the resulting paths and country anchors are used in the browser.
"""

import gzip
import hashlib
import json
import subprocess
import sys
from pathlib import Path

from pyproj import Transformer
from shapely import (
    box,
    coverage_is_valid,
    coverage_simplify,
    set_precision,
    transform,
    union_all,
)
from shapely.affinity import affine_transform
from shapely.geometry import shape
from shapely.ops import polylabel

SOURCE_SHA256 = "04342cdc1e3016bcd7db1630de95684d67b79fe3c8c460321e87aef469502394"
TARGET = Path("src/development/prototypes/eurostat/atlas/geography.json")
# ISO 3166 numeric IDs in Natural Earth to Eurostat geography codes.
CODES = {
    "040": "AT",
    "056": "BE",
    "100": "BG",
    "196": "CY",
    "203": "CZ",
    "276": "DE",
    "208": "DK",
    "233": "EE",
    "300": "EL",
    "724": "ES",
    "246": "FI",
    "250": "FR",
    "191": "HR",
    "348": "HU",
    "372": "IE",
    "380": "IT",
    "440": "LT",
    "442": "LU",
    "428": "LV",
    "470": "MT",
    "528": "NL",
    "616": "PL",
    "620": "PT",
    "642": "RO",
    "752": "SE",
    "705": "SI",
    "703": "SK",
}
WIDTH, HEIGHT, PAD = 900, 800, 24


def projected_shapes(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected world-atlas 2.0.2 countries-50m.json")
    data = subprocess.check_output(
        [
            "ogr2ogr",
            "-f",
            "GeoJSON",
            "/vsistdout/",
            str(source),
            "countries",
            "-spat",
            "-24",
            "26",
            "60",
            "77",
        ]
    )
    project = Transformer.from_crs(4326, 3035, always_xy=True).transform
    frame = box(-24, 26, 60, 77)
    members, neighbors = {}, []
    for feature in json.loads(data)["features"]:
        props = feature["properties"]
        name = props["name"]
        region = shape(feature["geometry"]).buffer(0).intersection(frame)
        if region.is_empty:
            continue
        code = CODES.get(props.get("id")) or {"Åland": "FI", "N. Cyprus": "CY"}.get(
            name
        )
        # Focus on Europe. Distant Atlantic islands would shrink the mainland on phones.
        if code in {"PT", "ES"}:
            region = region.intersection(box(-12, 35, 40, 73))
        geometry = transform(region, project, interleaved=False)
        if code:
            members.setdefault(code, []).append(geometry)
        else:
            neighbors.append(geometry)
    if set(members) != set(CODES.values()):
        raise ValueError("Missing member geometry")
    return [union_all(members[key]) for key in CODES.values()], neighbors


def paths(geometry):
    # Small outlying rocks disappear at display size. Retain the main island of every state.
    parts = getattr(geometry, "geoms", [geometry])
    rings = []
    for part in parts:
        if part.area < 1:
            continue
        for ring in [part.exterior, *part.interiors]:
            points = ring.coords[:-1]
            rings.append("M" + " ".join(f"{x:g},{y:g}" for x, y in points) + "Z")
    return "".join(rings)


def main(source):
    countries, neighbors = projected_shapes(source)
    left, bottom, right, top = union_all(countries).bounds
    scale = min((WIDTH - 2 * PAD) / (right - left), (HEIGHT - 2 * PAD) / (top - bottom))
    matrix = [
        scale,
        0,
        0,
        -scale,
        (WIDTH - scale * (left + right)) / 2,
        (HEIGHT + scale * (top + bottom)) / 2,
    ]
    frame = box(0, 0, WIDTH, HEIGHT)

    def fit(region):
        return set_precision(affine_transform(region, matrix).intersection(frame), 1)

    # Simplify the shared edges together so adjacent states meet without slivers.
    regions = [affine_transform(region, matrix) for region in countries]
    if not coverage_is_valid(regions):
        raise ValueError("Overlapping borders in the input")
    regions = set_precision(coverage_simplify(regions, tolerance=1.35), 0.1)
    if not coverage_is_valid(regions):
        raise ValueError("Overlapping borders after simplification")
    land = fit(union_all(neighbors + countries)).simplify(1.7)
    output = {"width": WIDTH, "height": HEIGHT, "land": paths(land), "countries": {}}
    for code, region in zip(CODES.values(), regions, strict=True):
        largest = max(getattr(region, "geoms", [region]), key=lambda p: p.area)
        point = set_precision(polylabel(largest, tolerance=0.4), 0.1)
        path = paths(region)
        if not path or not largest.contains(point):
            raise ValueError(code)
        output["countries"][code] = {
            "d": path,
            "x": round(point.x, 1),
            "y": round(point.y, 1),
            "top": round(region.bounds[1], 1),
            "bottom": round(region.bounds[3], 1),
        }
    result = json.dumps(output, separators=(",", ":")) + "\n"
    TARGET.write_text(result)
    print(
        f"{len(regions)} members, {len(result)} bytes, {len(gzip.compress(result.encode()))} gzip"
    )


if __name__ == "__main__":
    main(Path(sys.argv[1]))
