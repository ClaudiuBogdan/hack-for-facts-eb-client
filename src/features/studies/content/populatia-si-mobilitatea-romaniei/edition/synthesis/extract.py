"""Rebuild the visual edition. From the client root run python3 <this script> <study root> (requires xlrd)."""
import csv
import json
import sys
from pathlib import Path
import xlrd

study = Path(sys.argv[1])
edition = study / 'editorial/lectura-2026'
def rows(name, sep=','):
    with (study / (name+'.csv')).open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f, delimiter=sep))

def index(name):
    data = rows(name)
    result = {r['siruta']: r for r in data}
    assert len(result) == len(data)
    return result

units = index('releases/v1/uat')
changes = index('istorie/schimbari')
assert len(units) == 3181 and units.keys() == changes.keys()
# Census change uses all twelve repaired historical correspondences, never the older 'pending' flag.
loss = [changes[k] for k,r in units.items() if int(r['resident_2021']) < int(r['resident_2011'])]
staff = [r for r in loss if int(r['staff'])>0]
both = [r for r in staff if int(r['homes'])>0]
employment = dict(total=len(units), decline=len(loss), staff=len(staff), both=len(both),
                  fewer=sum(int(r['pupils14_21'])<0 for r in both))
assert list(employment.values()) == [3181,2434,1526,1245,1124]
rural = []
for role in ['satellite_only','outside']:
    group = [r for r in units.values() if r['type_2021']=='comună' and r['law_role']==role]
    diff = [int(r['resident_2021'])-int(r['resident_2011']) for r in group]
    rural.append(dict(n=len(group), lost=sum(d<0 for d in diff), gain=sum(d>0 for d in diff),
                      change=sum(diff), base=sum(int(r['resident_2011']) for r in group)))
assert sum(r['n'] for r in rural)==2862
members=index('metro100/membership')
geo=json.loads(Path('src/features/statistics/data/uat-map-geometry.json').read_text())
metro=[]
for row in rows('expansion/100/areas'):
    c=row['core']
    ring=[k for k,r in members.items() if c in r['heading_codes'].split() and k!=c]
    def pop(keys,year):
        return sum(int(units[k]['domicile_'+year]) for k in keys)
    i=geo['siruta'].index(c)*3
    x,y=geo['labels'][i:i+2]
    core=pop([c],'2021')
    outer=pop(ring,'2021')
    dc=pop([c],'2026')-core
    dr=pop(ring,'2026')-outer
    assert (dc,dr,dc+dr)==tuple(int(row[p+'_growth_2021_26']) for p in ['core','outer','combined'])
    # Fixed legal lists. Shared municipalities enter each local comparison, never a sum over areas.
    net_core=int(units[c]['net_2021_25'])
    net_ring=sum(int(units[k]['net_2021_25']) for k in ring)
    assert (net_core,net_ring,net_core+net_ring)==tuple(int(row[p+'_net_2021_25']) for p in ['core','outer','combined'])
    metro.append(dict(id=c,name=row['name'].removeprefix('Municipiul '),x=x,y=y,core=core,outer=outer,dc=dc,dr=dr,
                      netCore=net_core,netRing=net_ring))
assert len(metro)==100 and sum(r['dc']+r['dr']<0 for r in metro)==90
tab=xlrd.open_workbook(str(edition/'surse/Tabel-1.01.xls')).sheet_by_index(0)
census=[]
for i in range(3,9):
    year,total,urban,villages=[int(tab.cell_value(j,i)) for j in (5,8,61,114)]
    assert total==urban+villages
    census.append(dict(year=year,total=total,urban=urban,rural=villages))
kids=[dict(year=int(r['year']),area=r['area'],n=int(r['age0_14'])) for r in rows('demography/residents')
      if r['code']=='RO' and r['area'] in ('urban','rural') and 2022<=int(r['year'])<=2026]
directions=[dict(year=int(r['year']),inward=int(r['rural_to_urban']),outward=int(r['urban_to_rural'])) for r in rows('istorie/directii')]
assert len(directions)==58 and all((r['outward']>r['inward'])==(r['year']>=1997) for r in directions)
v=rows('rural-access/evolutie-sate/principal',';')
village=dict(n=len(v),reverse=sum(int(r['a_p21'])*int(r['b_p11'])<int(r['b_p21'])*int(r['a_p11']) for r in v),
             **{k:sum(int(r[k]) for r in v) for k in ('a_p11','a_p21','b_p11','b_p21')})
schools=[dict(id=r['siruta'],name=r['commune'],county=r['county'],homes=int(r['stock_25'])-int(r['stock_21']),
              children=int(r['age6_14_26'])-int(r['age6_14_22']),students=int(r['pupils_2025'])-int(r['pupils_2021']))
         for r in rows('services-delivered/growth-communes')]
assert len(schools)==50 and all(s['children']>0 for s in schools)
small=[r for r in rows('editorial/lectura-2026/comune-reforma') if int(r['jan25_mic'])]
near=[r for r in small if r['town30']=='near']
access=dict(n=len(small), close=len(near), unknown=sum(r['town30']=='unknown' for r in small),
            hospital=sum(r['hospital30']=='far' for r in near), missing=sum(r['hospital30']=='unknown' for r in near),
            pair=sum(int(r['jan25_vecini_mici'])>0 for r in small), alone=sum(int(r['jan25_vecini_total'])==0 for r in small))
clusters=rows('editorial/lectura-2026/grupari-reforma')
above=[r for r in clusters if int(r['jan25'])>=2500]
finance=dict(groups=len(clusters), above=len(above), covered=sum(r['categorie_fc_2025']=='viabil' for r in above))
snapshot=dict(metro=metro,census=census,kids=kids,directions=directions,rural=rural,employment=employment,
              village=village,schools=schools,access=access,finance=finance)
Path(__file__).with_name('data.json').write_text(json.dumps(snapshot,ensure_ascii=False,indent=2)+'\n')
