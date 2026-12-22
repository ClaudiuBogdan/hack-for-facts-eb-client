"""Verify the demographic appendix against the study CSVs. Only --write replaces the curve data."""
import argparse
import csv
import json
from itertools import accumulate
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("study", type=Path)
parser.add_argument("--write", action="store_true", help="rebuild lorenz.json after checking the tables")
args = parser.parse_args()
here = Path(__file__).parent
tables = (here / "demography.ro.md").read_text(encoding="utf-8").splitlines()


def rows(name):
    with (args.study / name).open(encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def indexed(name, year=None):
    data = [r for r in rows(name) if year is None or r["year"] == year]
    by_code = {r["siruta"]: r for r in data}
    assert len(by_code) == len(data) == 3181
    return by_code


def number(x, digits=0):
    return f"{x:,.{digits}f}".translate(str.maketrans(",.", ".,"))


def share(n, total):
    return number(100 * n / total, 2) + "%"


def verify(*cells):
    line = "| " + " | ".join(cells) + " |"
    assert tables.count(line) == 1, line


uat = indexed("releases/v1/uat.csv")
age = indexed("demography/census2021.csv")
home = indexed("demography/local.csv", "2022")
assert uat.keys() == age.keys() == home.keys()
ranked = sorted(uat, key=lambda k: int(uat[k]["resident_2021"]), reverse=True)
assert ranked[0] == "179132"
assert uat[ranked[203]]["resident_2021"] != uat[ranked[204]]["resident_2021"]
assert uat[ranked[-1591]]["resident_2021"] != uat[ranked[-1590]]["resident_2021"]

curves = {}
ranks = {i: [] for i in [1, 19, 204, 335, 1591]}
for key, label in [
    ("resident_2021", "Rezidenți 2021"),
    ("employees_2021", "Salariați 2021"),
    ("employees_2024", "Salariați 2024"),
    ("age75plus", "Rezidenți 75+ în 2021"),
]:
    source = age if key == "age75plus" else uat
    data = {k: int(r[key]) for k, r in source.items() if r[key].isdigit()}
    values = sorted(data.values())
    n, total = len(values), sum(values)
    assert n == (3179 if key == "age75plus" else 3181)
    assert (uat.keys() - data.keys()).issubset(ranked[-1590:])
    # Gini from the full Lorenz polygon, Hoover from its greatest vertical gap.
    cumulative = [0, *accumulate(values)]
    gini = 1 - (2 * sum(cumulative) - total) / (n * total)
    hoover = max(i / n - value / total for i, value in enumerate(cumulative))
    halfway = next(i for i in range(1, n + 1) if cumulative[n - i] * 2 <= total)
    verify(label, number(n), number(total), number(gini, 4), number(hoover, 4), str(halfway))
    verify(label, share(sum(data[k] for k in ranked[:204]), total),
           share(sum(data[k] for k in ranked[1:204]), total - data[ranked[0]]),
           share(sum(data[k] for k in ranked[-1590:] if k in data), total))
    if key == "employees_2021":
        continue
    for i, row in ranks.items():
        row.append(number(values[-i]))
    points = []
    for percentile in range(101):
        i, fraction = divmod(n * percentile, 100)
        partial = values[i] * fraction if fraction else 0
        points.append(round((100 * cumulative[i] + partial) / total, 3))
    curves[key] = points

for i, row in ranks.items():
    verify(number(i), *row)


def territory(row):
    if row["type_2021"] == "comună":
        return "Comune din afara lor" if row["law_role"] == "outside" else "Comune din teritorii"
    if row["law_role"] in {"core_only", "both"}:
        return "Centre metropolitane"
    return "Orașe din afara lor" if row["law_role"] == "outside" else "Alte orașe din teritorii"


groups = {}
for code, row in uat.items():
    groups.setdefault(territory(row), []).append(code)
assert sorted(map(len, groups.values())) == [81, 100, 138, 1074, 1788]
for label, codes in {**groups, "România": ranked}.items():
    residents = sum(int(uat[k]["resident_2021"]) for k in codes)
    registered = sum(int(home[k]["total"]) for k in codes)
    latest = sum(int(uat[k]["domicile_2026"]) for k in codes)
    gap = registered - residents
    verify(label, number(residents), number(registered), "+" + number(gap),
           "+" + share(gap, residents), number(latest))
    shares = []
    for key in ["age0_14", "age65plus", "age75plus"]:
        known = [int(age[k][key]) for k in codes if age[k][key].isdigit()]
        shares.append(share(sum(known), residents))
    verify(label, number(len(codes)), number(residents), *shares)

target = here / "lorenz.json"
if args.write:
    target.write_text(json.dumps(curves) + "\n", encoding="utf-8")
assert curves == json.loads(target.read_text(encoding="utf-8"))
print("Checked 3,181 UATs, 25 table rows and 303 Lorenz points.")
