"""Refresh local geography and chart data only. Editorial files are maintained by hand. Pass the research directory and the client root."""
import csv, hashlib, json, re, sys
from pathlib import Path
src,client=(Path(p).resolve() for p in sys.argv[1:])
out=Path(__file__).parent
digests={}
def read(path):
    data=(src/path).read_bytes()
    digests[str((src/path).relative_to(src))]=hashlib.sha256(data).hexdigest()
    return data.decode('utf-8-sig')
def csvdata(path):
    return csv.DictReader(read(path).splitlines())
def save(path,data):
    (out/path).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
units={}
for row in csvdata('releases/v1/uat.csv'):
    i=row['siruta']
    assert i not in units
    units[i]={'id':i,'name':re.sub('^(Municipiul |Orașul |Comuna )','',row['uat']),'kind':row['type_2021'],'county':row['county'],
        'p11':int(row['resident_2011']),'p21':int(row['resident_2021']),'d21':int(row['domicile_2021']),'d26':int(row['domicile_2026']),'work':int(row['employees_2024']),'homes':int(row['dwellings_2025']),'metro':[], 'near':[]}
for row in csvdata('metro100/membership.csv'):
    r=units[row['siruta']]
    assert r['p21']==int(row['resident_2021'])
    r['metro']=row['heading_codes'].split()
for row in csvdata('releases/v5/borders.csv'):
    if row['border']=='1':
        a,b=row['a'],row['b']
        assert a!=b and float(row['metres'])>0 and b not in units[a]['near']
        units[a]['near'].append(b)
        units[b]['near'].append(a)
assert sum(len(r['near'])for r in units.values())==2*9280
assert '83428' in units['65121']['near']
assert len(units)==3181 and len({u['county'] for u in units.values()})==42
assert {k:sum(r[k] for r in units.values())for k in ('p11','p21','d21','d26','work','homes')}==dict(p11=20121641,p21=19053815,d21=22138604,d26=21646220,work=5453155,homes=10177161)
geo=json.loads((client/'public/geojson/uat-2026-10-28.json').read_text())['features']
sectors={'179150','179141','179187','179169','179178','179196'}
codes={f['properties']['natcode']for f in geo}
assert codes-units.keys()==sectors and units.keys()-codes=={'179132'}
assert len({k for r in units.values()for k in r['metro']})==100
assert sum(r['p21'] for r in units.values() if r['metro'])==13032593
print(len(units),'UATs,',sum(len(r['near'])for r in units.values())//2,'edges,',sum(not r['near']for r in units.values()),'no neighbours')
save('places.json',list(units.values()))
small=[r for r in units.values() if r['p21']<5000]
large={r['id'] for r in sorted([r for r in units.values() if r['kind']!='comună'],key=lambda x:-x['p21'])[:20]}
centres=set(k for r in units.values() for k in r['metro'])
def growing(c):
    return sum(u['d26']-u['d21'] for u in units.values() if c in u['metro'] and u['id']!=c)>0
assert large<=centres
wins=[sum(map(growing,x)) for x in [large,centres-large]]
assert wins==[16,17]
def bar(label,n,total,ratio=False):
    pct=n/total*100
    return dict(label=label,pct=pct,value=(f'{n} din {total}' if ratio else f'{pct:.2f}%'.replace('.',',')))
save('comparisons.json',dict(pop=dict(title="Comunități cu mai puțin de 5.000 de locuitori",source="INS · Recensământul din 2021",rows=[bar("Din toate comunele și orașele",len(small),len(units)),bar("Din populația României",sum(r['p21'] for r in small),sum(r['p21']for r in units.values()))]),metro=dict(title="În câte zone a crescut populația după domiciliu din împrejurimi?",source="INS · POP107D · ianuarie 2021 – ianuarie 2026 · Legea 246/2022, anexa 1",rows=[bar("Cele mai mari orașe",wins[0],len(large),True),bar("Celelalte centre metropolitane",wins[1],len(centres-large),True)])))
save('fingerprints.json',digests)
