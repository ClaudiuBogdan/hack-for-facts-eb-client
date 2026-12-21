import { insTempoDatasetUrl } from '@/features/statistics/lib/ins-tempo'
import type { StudyClaim, StudySource } from '../../registry/study-types'
import { editorialReuse } from './source-reuse'
import { investigationClaims } from './investigation-claims'

// editorial/lectura-2026/{SELECTIE,METODA}.md, 12 December. Each group below
// names the source extract and the population to which the counts refer.
const ins = 'Institutul Național de Statistică'
function source(id: string, publisher: string, title: string, edition: string, url: string): StudySource {
  return { id, publisher, title: { ro: title }, edition, url, reuse: editorialReuse(id) }
}

// Open the study period in our explorer. Single-year citations mark the
// observation in context. The methodology also links to the publisher.
export function tempoSource(code: string, title: string, edition: string, from: number, to = from): StudySource {
  const period = from === to ? `perioada=${from}` : `din=${from}&pana=${to}`
  return {
    ...source(code, ins, title, edition, `/ins/seturi/${code}?${period}`),
    original: { label: `INS TEMPO · ${code}`, url: insTempoDatasetUrl(code, 'ro') },
  }
}

// catalog/investigations/transport-access/sources.tsv. Keep each operator's
// attribution with the timetable rather than crediting just one of the feeds.
const schedules = [
  source('RAIL.astra', 'Infofer', 'Mersul trenurilor · astra', '2025–2026', 'https://data.gov.ro/dataset/1d057a43-3eaa-4fed-a349-4106f3ad0e49'),
  source('RAIL.cfr', 'Infofer', 'Mersul trenurilor · cfr', '2025–2026', 'https://data.gov.ro/dataset/c4f71dbb-de39-49b2-b697-5b60a5f299a2'),
  source('RAIL.ferotrafic', 'Infofer', 'Mersul trenurilor · ferotrafic', '2025–2026', 'https://data.gov.ro/dataset/019ecd94-b7ce-46e5-a003-7e4db3180147'),
  source('RAIL.interregional', 'Infofer', 'Mersul trenurilor · interregional', '2025–2026', 'https://data.gov.ro/dataset/b4e2ce0b-6935-44b1-8e9d-f3999123358a'),
  source('RAIL.regio', 'Infofer', 'Mersul trenurilor · regio', '2025–2026', 'https://data.gov.ro/dataset/1da1018d-df38-4b5f-9667-88e4521abfb3'),
  source('RAIL.softrans', 'Infofer', 'Mersul trenurilor · softrans', '2025–2026', 'https://data.gov.ro/dataset/e4ba7432-2904-4cc4-9588-2afbf021756e'),
  source('RAIL.transferoviar', 'Infofer', 'Mersul trenurilor · transferoviar', '2025–2026', 'https://data.gov.ro/dataset/9d4adc7b-d407-46c2-9003-5aa87cd16fb7'),
  source('BUS.1', 'Ali Trans Com Călărași', 'Orar GTFS · Ali Trans Com Călărași', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-calarasi.zip'),
  source('BUS.2', 'Meditur Mediaș', 'Orar GTFS · Meditur Mediaș', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-medias.zip'),
  source('BUS.3', 'Servicii Publice Municipale Targoviste', 'Orar GTFS · Servicii Publice Municipale Targoviste', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-306.zip'),
  source('BUS.4', 'TRANSMIXT SA Bistrița and EXMITIANI ANI Tour Năsăud', 'Orar GTFS · TRANSMIXT SA Bistrița and EXMITIANI ANI Tour Năsăud', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-bistrita.zip'),
  source('BUS.5', 'Transport Public Focsani', 'Orar GTFS · Transport Public Focsani', '9 decembrie 2026', 'https://tpfocsani.ro/images/gtfs/GTFS.zip'),
  source('BUS.6', 'TRANSPORT PUBLIC LOCAL SA Suceava', 'Orar GTFS · TRANSPORT PUBLIC LOCAL SA Suceava', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-328.zip'),
  source('BUS.7', 'TRANSPORT PUBLIC SA Tulcea', 'Orar GTFS · TRANSPORT PUBLIC SA Tulcea', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-tulcea.zip'),
  source('BUS.8', 'Transport Urban de Călători S.A. Râmnicu Sărat', 'Orar GTFS · Transport Urban de Călători S.A. Râmnicu Sărat', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-322.zip'),
  source('BUS.9', 'TUR', 'Orar GTFS · TUR', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-300.zip'),
  source('BUS.10', 'Transport Urban Sinaia', 'Orar GTFS · Transport Urban Sinaia', '9 decembrie 2026', 'https://external.gtfs.ro/sinaia/SINAIA.zip'),
  source('BUS.11', 'Transurb Dej', 'Orar GTFS · Transurb Dej', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-dej.zip'),
  source('BUS.12', 'Transurban S.A.', 'Orar GTFS · Transurban S.A.', '9 decembrie 2026', 'https://external.gtfs.ro/satumare/SATUMARE.zip'),
  source('BUS.13', 'SC TRANSURBIS SA', 'Orar GTFS · SC TRANSURBIS SA', '9 decembrie 2026', 'https://external.gtfs.ro/zalau/ZALAU.zip'),
  source('BUS.14', 'Urbana SA', 'Orar GTFS · Urbana SA', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-320.zip'),
  source('BUS.15', 'Braicar Brăila', 'Orar GTFS · Braicar Brăila', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-braila.zip'),
  source('BUS.16', 'CTP Arad', 'Orar GTFS · CTP Arad', '9 decembrie 2026', 'https://external.gtfs.ro/cities/ro-arad.zip'),
  source('BUS.17', 'SCTP Iasi', 'Orar GTFS · SCTP Iasi', '9 decembrie 2026', 'https://external.gtfs.ro/iasi/IASI.zip'),
  source('BUS.18', 'Consiliul Județean Buzău - Transport județean', 'Orar GTFS · Consiliul Județean Buzău - Transport județean', '9 decembrie 2026', 'https://github.com/Andrei7506238/Buzau-Transit-Open-GTFS/releases/download/gtfs-latest/buzau-gtfs.zip'),
  source('BUS.19', 'CT BUS SA', 'Orar GTFS · CT BUS SA', '9 decembrie 2026', 'https://external.gtfs.ro/constanta/CONSTANTA.zip'),
  source('BUS.20', 'S.C. OTL S.A.', 'Orar GTFS · S.C. OTL S.A.', '9 decembrie 2026', 'https://external.gtfs.ro/oradea/ORADEA.zip'),
  source('BUS.21', 'RAT Craiova', 'Orar GTFS · RAT Craiova', '9 decembrie 2026', 'https://external.gtfs.ro/craiova/CRAIOVA.zip'),
  source('BUS.22', 'RATBV S.A.', 'Orar GTFS · RATBV S.A.', '9 decembrie 2026', 'https://github.com/szjozsef/osm2gtfs/raw/refs/heads/master/output/gtfs/ro-ratbv.zip'),
  source('BUS.23', 'TRANSBUSBUZAU', 'Orar GTFS · TRANSBUSBUZAU', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-301.zip'),
  source('BUS.24', 'S.C. „Transport Călători Express” S.A Ploiești', 'Orar GTFS · S.C. „Transport Călători Express” S.A Ploiești', '9 decembrie 2026', 'https://gtfs.opendev.ro/GTFS-305.zip'),
  source('BUS.25', 'TRANSURB S.A. Galati', 'Orar GTFS · TRANSURB S.A. Galati', '9 decembrie 2026', 'https://github.com/Steinhagen/gtfs-galati/releases/download/gtfs-latest/gtfs-transurb.zip'),
  source('BUS.26', 'CTP Cluj', 'Orar GTFS · CTP Cluj', '9 decembrie 2026', 'https://external.gtfs.ro/cluj/CLUJ.zip'),
  source('BUS.27', 'Tursib', 'Orar GTFS · Tursib', '9 decembrie 2026', 'https://www.tursib.ro/documents/gtfs/tursib.gtfs_2026-12-v4.10.zip'),
  source('BUS.28', 'SMTT Timișoara', 'Orar GTFS · SMTT Timișoara', '9 decembrie 2026', 'https://smtt.ro/transit/gtfs/maps/smtt-timisoara-ro.zip'),
  source('BUS.29', 'Consiliul Județean Vrancea', 'Orar GTFS · Consiliul Județean Vrancea', '9 decembrie 2026', 'https://cjvrancea.ro/gtfs.zip'),
  source('BUS.30', 'TPBI (Transport Public București-Ilfov)', 'Orar GTFS · TPBI (Transport Public București-Ilfov)', '9 decembrie 2026', 'https://gtfs.tpbi.ro/regional-next/BUCHAREST-REGION.zip'),
]

export const NATIONAL_SOURCES = [
  ...schedules,
  tempoSource('FOM104B', 'Numărul mediu al salariaților după forma de proprietate și județ', '2025', 2025),
  tempoSource('SAN101B', 'Unități sanitare pe localități', '2025', 2025),
  tempoSource('SAN102C', 'Paturi în unități sanitare pe localități', '2025', 2025),
  tempoSource('GOS106B', 'Lungimea rețelei de distribuție a apei potabile', '2011–2025', 2011, 2025),
  tempoSource('GOS108A', 'Cantitatea de apă potabilă distribuită consumatorilor', '2025', 2025),
  tempoSource('GOS110A', 'Lungimea conductelor de canalizare', '2011–2025', 2011, 2025),
  tempoSource('GOS116A', 'Lungimea conductelor de distribuție a gazelor naturale', '2011–2025', 2011, 2025),
  tempoSource('GOS118A', 'Gaze naturale distribuite, inclusiv pentru uz casnic', '2019–2025', 2019, 2025),
  source('FXB.history', 'Ministerul Finanțelor / ANAF', 'Execuții bugetare locale, FXB-EXB-901', '2021–2025', 'https://mfinante.gov.ro/transparenta-bugetara'),
  source('HICP', 'Eurostat', 'Indicele armonizat al prețurilor de consum, România, medii anuale', '2023–2025', 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_aind?geo=RO&coicop=CP00&unit=INX_A_AVG&sinceTimePeriod=2023&lang=en'),
  source('MAI', 'Ministerul Afacerilor Interne', 'Ghișee active pentru cartea electronică de identitate', '2026', 'https://carteadeidentitate.gov.ro/ghisee/'),
  source('MAI.rule', 'Ministerul Afacerilor Interne', 'Depunerea cererilor pentru CEI indiferent de domiciliu', '1 august 2025', 'https://www.mai.gov.ro/cererile-pentru-cei-pot-fi-depuse-la-orice-serviciu-de-evidenta-a-persoanelor-indiferent-de-domiciliu/'),
  source('MS', 'Ministerul Sănătății', 'Unități sanitare', '2026', 'https://www.ms.ro/ro/unitati-sanitare/'),
  source('GISCO.edu', 'Eurostat GISCO', 'Localizarea unităților de învățământ din România', '2026', 'https://gisco-services.ec.europa.eu/pub/education/2026/csv/RO.csv'),
  source('GRID', 'Eurostat GISCO', 'Grila populației de la recensământ, 1 km', '2021, versiunea 2.2', 'https://gisco-services.ec.europa.eu/census/2021/Eurostat_Census-GRID_2021_V2.2.zip'),
  source('OSRM', 'Project OSRM', 'Calculul rutelor auto', 'Model rutier 2026', 'https://project-osrm.org/'),
  source('VALHALLA', 'Valhalla', 'Calculul rutelor auto', 'Model rutier 2026', 'https://valhalla.github.io/valhalla/'),
  source('AIR', 'Aeroportul Internațional Cluj', 'Traficul aeroporturilor din România, raport de activitate, p. 6', '2025', 'https://www.airportcluj.ro/wp-content/uploads/2026/04/Raport-activitate-AN_2025-2.pdf#page=6'),
  source('GEO.lau', 'geo-spatial.org / ANCPI', 'Limitele simplificate ale UAT-urilor', '2025', 'https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_simplified_polygon.parquet'),
  source('GEO.rail', 'Marius Comper', 'Poziția stațiilor feroviare, GTFS', '2025–2026', 'https://mariuscomper.uk/gtfs-feroviar/downloads/gtfs-romania-feroviar.zip'),
  source('TFC', 'Transferoviar Călători', 'Anulări de trenuri începând cu 5 decembrie', '2026', 'https://transferoviarcalatori.ro/ro/noutati/anulari-de-trenuri-incepand-cu-data-de-5-decembrie-2026'),
  source('ADM.border', 'geo-spatial.org, pe baza datelor ANCPI', 'Limitele unităților administrativ-teritoriale', '2025', 'https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_polygon.parquet'),
  source('ADM.sites', 'Eurostat GISCO', 'Localizarea spitalelor, România', '2023', 'https://gisco-services.ec.europa.eu/pub/healthcare/2023/csv/RO.csv'),
  source('R33', ins, 'Locul de muncă după localitatea de recenzare, vol. III, tabelul 33', '2011', 'https://www.recensamantromania.ro/wp-content/uploads/2021/11/vol3_t33.xls'),
  source('R32', ins, 'Locul de muncă după statutul profesional, vol. III, tabelul 32', '2011', 'https://www.recensamantromania.ro/wp-content/uploads/2021/11/vol3_t32.xls'),
  source('EU.time', 'Eurostat', 'Durata drumului la serviciu, lfso_19plwk28', '2019', 'https://ec.europa.eu/eurostat/databrowser/view/lfso_19plwk28/default/table?lang=en'),
  source('EU.access', 'Eurostat', 'Acces la serviciu sau la studii într-o oră, ilc_enevt_02a', '2025', 'https://ec.europa.eu/eurostat/databrowser/view/ilc_enevt_02a/default/table?lang=en'),
  source('EU.mode', 'Eurostat', 'Principalul mod de deplasare, ilc_enevt_01a', '2025', 'https://ec.europa.eu/eurostat/databrowser/view/ilc_enevt_01a/default/table?lang=en'),
  source('EU.cars', 'Eurostat', 'Autoturisme la mia de locuitori, road_eqs_carhab', '2015 și 2025', 'https://ec.europa.eu/eurostat/databrowser/view/road_eqs_carhab/default/table?lang=en'),
  tempoSource('POP310E', 'Imigranți definitivi pe localități', '2021–2025', 2021, 2025),
  tempoSource('POP309E', 'Emigranți definitivi pe localități', '2021–2025', 2021, 2025),
  tempoSource('POP301B', 'Stabiliri de domiciliu în țară pe județe', '2021–2025', 2021, 2025),
  tempoSource('POP302B', 'Plecări cu domiciliul în țară pe județe', '2021–2025', 2021, 2025),
  tempoSource('POP307A', 'Stabiliri cu domiciliul, inclusiv migrația internațională', '2012–2025', 2012, 2025),
  tempoSource('POP308A', 'Plecări cu domiciliul, inclusiv migrația internațională', '2012–2025', 2012, 2025),
  source('RU30.housing', ins, 'Locuințe existente la sfârșitul anului, LOC101B', '2011 și 2021', insTempoDatasetUrl('LOC101B', 'ro')),
  source('RU30.jobs', ins, 'Numărul mediu al salariaților, FOM104D', '2011 și 2021', insTempoDatasetUrl('FOM104D', 'ro')),
  source(
    'RU30.age',
    ins,
    'Recensământul 2021, tabelul 1.03.2, populația rezidentă pe grupe de vârstă',
    '1 decembrie 2021',
    'https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.03_1.3.1-si-1.03.2.xls',
  ),
  source(
    'BALANCE',
    ins,
    'Populația rezidentă la 1 ianuarie 2026',
    '2025, date provizorii',
    'https://insse.ro/cms/sites/default/files/com_presa/com_pdf/poprez_ian2026r.pdf',
  ),
  source(
    'SILC',
    'Eurostat',
    'Riscul de sărăcie sau excluziune socială după gradul de urbanizare',
    'EU-SILC 2025',
    'https://ec.europa.eu/eurostat/databrowser/view/ilc_peps13n/default/table?lang=ro',
  ),
  tempoSource('POP201K', 'Născuți-vii după reședința obișnuită', '2021–2025', 2021, 2025),
  tempoSource('POP108D', 'Populația după domiciliu la 1 iulie, pe vârste și localități', '2021–2025', 2021, 2025),
  tempoSource('SCL103D', 'Populația școlară pe niveluri și localități (SCL103D)', '2021–2025', 2021, 2025),
  tempoSource('SCL105B', 'Săli de clasă pe niveluri și localități', '2021–2025', 2021, 2025),
  source(
    'FRATE',
    'Eurostat',
    'România, rate de fertilitate la fiecare vârstă împlinită',
    'demo_frate, 1975–2024',
    'https://ec.europa.eu/eurostat/databrowser/view/demo_frate/default/table?lang=ro',
  ),
  tempoSource('POP206J', 'Decese după reședința obișnuită', '2022–2025', 2022, 2025),
  tempoSource('POP321C', 'Imigranți de lungă durată', '2022–2025', 2022, 2025),
  tempoSource('POP320C', 'Emigranți de lungă durată', '2022–2025', 2022, 2025),
  tempoSource('POP201J', 'Născuți-vii după vârsta mamei și rangul nașterii', '2022–2025', 2022, 2025),
  tempoSource('POP201M', 'Vârsta medie a mamei la prima naștere, după reședința obișnuită', '2014–2025', 2014, 2025),
  tempoSource('POP106A', 'Populația rezidentă la 1 iulie, pe vârste și sexe', '2022–2025', 2022, 2025),
  tempoSource('POP218A', 'Rata totală de fertilitate pe județe', '2022–2025', 2022, 2025),
  tempoSource('POP311A', 'Schimbări de domiciliu între medii', '2011–2025', 2011, 2025),
  source(
    'R101',
    ins,
    'Recensăminte, tabelul 1.01',
    '1966, 2011 și 2021',
    'https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.01.xls',
  ),
  source(
    'R41',
    ins,
    'INS, recensământ 2021, tabelul 4.1',
    'Reședința obișnuită și ultima reședință anterioară, 1 decembrie 2021',
    'https://www.recensamantromania.ro/wp-content/uploads/2023/09/Tabel-4.1.xlsx',
  ),
  source(
    'FXB',
    'Ministerul Finanțelor / ANAF',
    'Execuția bugetelor locale, FXB-EXB-901',
    '31 decembrie 2024 și 2025',
    'https://mfinante.gov.ro/transparenta-bugetara',
  ),
  source(
    'R11DATA',
    'Dorin Spoaller',
    'Prelucrarea recensământului din 2011',
    '2026, CC BY 4.0',
    'https://github.com/dorinspoaller/recensamant-ro-2011-2021/tree/66acf0bd5ad5ddbd89ac3cceb8a16057609e812b',
  ),
  source(
    'R11',
    ins,
    'Recensământul 2011, tabelul 50',
    'RPL 2011',
    'https://www.recensamantromania.ro/wp-content/uploads/2021/11/vol1_t50.xls',
  ),
  source(
    'LY.vicovu',
    'Google Maps',
    'Voitinel – Vicovu de Sus, traseu cu mașina',
    'Consultat la 16 decembrie 2026',
    'https://www.google.com/maps/dir/?api=1&origin=47.8836552,25.7573498&destination=47.9243533,25.6711233&travelmode=driving',
  ),
  source(
    'LY.radauti',
    'Google Maps',
    'Voitinel – Rădăuți, traseu cu mașina',
    'Consultat la 16 decembrie 2026',
    'https://www.google.com/maps/dir/?api=1&origin=47.8836552,25.7573498&destination=47.8461055,25.9181822&travelmode=driving',
  ),
  source(
    'ADM26',
    'Ministerul Educației și Cercetării',
    'Repartizarea computerizată la liceu',
    'iulie 2026',
    'https://static.admitere.edu.ro/2026/repartizare/index.html',
  ),
  source(
    'R516',
    ins,
    'Locul de muncă, tabelul 5.16',
    'RPL 2021',
    'https://www.recensamantromania.ro/wp-content/uploads/2023/11/Tabel_5.16.xlsx',
  ),
  source(
    'R519',
    ins,
    'Locul de muncă, tabelul 5.19',
    'RPL 2021',
    'https://www.recensamantromania.ro/wp-content/uploads/2023/11/Tabel_5.19.xlsx',
  ),
  tempoSource('LOC104B', 'Locuințe terminate', '2024', 2024),
  { ...tempoSource('LOC104B', 'Locuințe terminate', '2021–2025', 2021, 2025), id: 'H7.build' },
  { ...tempoSource('LOC101B', 'Locuințe existente la sfârșitul anului', '2021–2025', 2021, 2025), id: 'H7.stock' },
  { ...tempoSource('FOM104D', 'Numărul mediu al salariaților', '2015–2024', 2015, 2024), id: 'H7.staff' },
  tempoSource('TUR102C', 'Capacitatea de cazare turistică existentă', '2025', 2025),
  source('H7.edu', 'Ministerul Educației și Cercetării', 'SIIIR, plan de școlarizare și efective', '2025–2026', 'https://data.gov.ro/dataset/5c5a2c88-57fb-42c8-8d3a-a2d8666d6a55/resource/81cbf141-9c6a-45a3-86d6-22803ee65fb7/download/2026.02.11_18.00_siiir_date-deschise_plan-de-colarizare.xlsx'),
  source('H7.network', 'Ministerul Educației și Cercetării', 'Rețeaua școlară', '2025–2026', 'https://data.gov.ro/dataset/retea-scolara-2025-2026'),
  source('H7.jobs', ins, 'Recensământ, tabelul 5.29', '2021', 'https://www.recensamantromania.ro/wp-content/uploads/2024/08/Tabel_5.29.xlsx'),
  source('H7.sectors', ins, 'Recensământ, tabelul 5.30', '2021', 'https://www.recensamantromania.ro/wp-content/uploads/2024/08/Tabel_5.30.xlsx'),
  source('H7.filings', 'ANAF', 'Bilanțuri anuale, I20, numărul mediu de salariați', '2024 și 2025', 'https://www.anaf.ro/anaf/internet/ANAF/servicii_online/servicii_web_anaf/'),
  source('H7.office', 'ONRC', 'Profesioniști înregistrați în registrul comerțului, sediile sociale', '2 septembrie 2026', 'https://data.gov.ro/dataset/firme-02-09-2026'),
  source(
    'FUA',
    'Eurostat',
    'Zone urbane funcționale, FUA–LAU',
    '2021',
    'https://ec.europa.eu/eurostat/documents/345175/501971/FUA-LAU-2021.xlsx',
  ),
  source(
    'NOTE',
    'Nota de fundamentare',
    'Criteriul de populație, pagina 2',
    '2026',
    'https://cdn.edupedu.ro/wp-content/uploads/2026/11/6b002865676af825873510.pdf#page=2',
  ),
  source('OSM', 'Contribuitorii OpenStreetMap', 'Date rutiere, ODbL', '2026', 'https://www.openstreetmap.org/copyright'),
] as const

function counts(
  reference: string,
  geography: string,
  sourceIds: string[],
  rows: readonly [string, number, string][],
  limitation: string,
): StudyClaim[] {
  return rows.map(([id, value, measure]) => ({
    id,
    value,
    unit: 'count',
    reference: { ro: reference },
    geography: { ro: geography },
    sourceIds,
    measure: { ro: measure },
    limitations: { ro: limitation },
  }))
}

// INS RPL 2021, table 5.16 row 10, checked against 5.19 row 10.
// D and G are totals. The four destination subcolumns must not be added again.
const workplaceCategories: [string, number, string][] = [
  ['local', 5_443_548, 'în localitatea de recenzare'],
  ['within', 1_230_778, 'în altă localitate din același județ'],
  ['outside', 590_513, 'în alt județ'],
  ['abroad', 313_460, 'în altă țară'],
  ['mobile', 110_872, 'fără loc de muncă fix'],
  ['total', 7_689_171, 'în total'],
]

function workplaceBreakdown(): StudyClaim[] {
  return workplaceCategories.flatMap(([key, numerator, label]) => {
    const denominator = 7_689_171
    const [count] = counts('1 decembrie 2021', 'România', ['R516', 'R519'], [
      ['R516.' + key, numerator, 'persoane ocupate ' + label],
    ], 'Localitatea de recenzare poate fi un sat. Nu cunoaștem frecvența deplasărilor.')
    const share: StudyClaim = {
      ...count,
      id: count.id + 'Share',
      measure: { ro: 'Pondere în populația ocupată, ' + label },
      numerator,
      denominator,
      unit: 'percent',
      value: Number(((100 * numerator) / denominator).toFixed(2)),
    }
    return [count, share]
  })
}

function workplace(area: 'rural' | 'urban', numerator: number, denominator: number, value: number): StudyClaim {
  return {
    id: `R516.${area}`,
    value,
    unit: 'percent',
    numerator,
    denominator,
    geography: { ro: `România, mediul ${area}` },
    reference: { ro: 'recensământul din 2021' },
    measure: {
      ro: 'persoane ocupate care lucrau în altă localitate din țară, din toate persoanele ocupate din mediul de recenzare',
    },
    sourceIds: ['R516', 'R519'],
    limitations: { ro: 'Nu cunoaștem frecvența deplasărilor.' },
  }
}

const period = '1 ianuarie 2021 – 1 ianuarie 2026'

// verification/perimeters.csv, opposite_full = 1. Stable SIRUTA keys
// keep each pair attached to its centre even after reordering.
const reversals = [
  { core: 77812, city: 'Târgu Jiu', legal: -2867, functional: 177 },
  { core: 159614, city: 'Tulcea', legal: -2538, functional: 182 },
  { core: 174744, city: 'Focșani', legal: -1889, functional: 442 },
  { core: 125347, city: 'Slatina', legal: -1747, functional: 196 },
  { core: 120726, city: 'Piatra-Neamț', legal: -1684, functional: 257 },
  { core: 65342, city: 'Târgoviște', legal: -1414, functional: 297 },
  { core: 32394, city: 'Bistrița', legal: -1380, functional: 319 },
  { core: 109773, city: 'Drobeta-Turnu Severin', legal: -838, functional: 365 },
  { core: 44818, city: 'Buzău', legal: -812, functional: 690 },
  { core: 42682, city: 'Brăila', legal: -339, functional: 209 },
  { core: 167473, city: 'Râmnicu Vâlcea', legal: -132, functional: 1009 },
  { core: 130534, city: 'Ploiești', legal: -91, functional: 3023 },
] as const

export const BOUNDARY_CENTRES = reversals.map(({ core, city }) => ({ core, city }))

// round1/directions.csv, cross-checked with POP311A codes 27830 and 27827.
const directions = [
  [2011, 97_013, 66_784],
  [2012, 118_383, 74_470],
  [2013, 102_710, 74_023],
  [2014, 110_658, 78_411],
  [2015, 106_647, 77_878],
  [2016, 120_950, 82_612],
  [2017, 109_403, 87_097],
  [2018, 109_155, 89_990],
  [2019, 113_785, 94_306],
  [2020, 116_491, 77_825],
  [2021, 111_888, 84_169],
  [2022, 144_674, 98_414],
  [2023, 150_299, 87_598],
  [2024, 166_102, 92_601],
  [2025, 124_161, 84_316],
] as const
export const DIRECTION_YEARS = directions.map(([year]) => year)

function poverty(id: string, value: number, area: string): StudyClaim {
  return {
    id,
    value,
    unit: 'percent',
    sourceIds: ['SILC'],
    reference: { ro: '2025' },
    geography: { ro: `România, ${area}` },
    measure: {
      ro: 'ponderea persoanelor în risc de sărăcie sau excluziune socială în populația din gospodăriile private din această categorie',
    },
    limitations: { ro: 'Estimare EU-SILC pe categorii de densitate DEGURBA, fără rate pentru comune individuale.' },
  }
}

export const NATIONAL_CLAIMS: readonly StudyClaim[] = [
  ...investigationClaims(schedules),
  ...counts(
    '2011 și 2021, drumuri din 2026',
    '1.261 de comune cu majoritatea populației la cel mult 45 de minute de un oraș de cel puțin 50.000 de locuitori',
    ['R11', 'R21', 'OSM', 'OSRM'],
    [['RURAL.nearLoss', 809, 'comune în care a scăzut populația rezidentă']],
    'Comparația nu reconstituie drumurile din 2011.',
  ),
  ...counts(
    'Populație 2021, drumuri și admitere 2026',
    '138 de sate la peste o oră de oraș în ambele modele',
    ['OSM', 'OSRM', 'VALHALLA', 'ADM26', 'R21'],
    [
      ['RURAL.knownSchool', 136, 'sate pentru care există o estimare până la un liceu'],
      ['RURAL.nearSchool', 76, 'sate cu un traseu de cel mult o oră până la un liceu'],
      ['RURAL.communeSchool', 73, 'sate din cele 76 pentru care liceul este într-o comună'],
    ],
    'Calcul cu mașina în OSRM. Oferta de admitere nu descrie traseul efectiv al elevului.',
  ),
  {
    id: 'MET.threeShare',
    value: 77.32,
    unit: 'percent',
    numerator: 149_936,
    denominator: 193_910,
    reference: { ro: '1 ianuarie 2021 – 1 ianuarie 2026' },
    geography: { ro: 'Ilfov și împrejurimile municipiilor Timișoara și Iași' },
    measure: { ro: 'contribuția comună la creșterea netă a populației după domiciliu din împrejurimile celor 100 de centre' },
    sourceIds: ['POP107D', 'LAW'],
    limitations: { ro: 'În totalul național fiecare UAT intră o singură dată. Sunt incluse și scăderile.' },
  },
  // Annual domestic domicile balances, reconciled by SIRUTA with expansion/100/areas.csv.
  ...counts(
    '2021–2025',
    '100 de teritorii metropolitane din anexa 1 a Legii 246/2022',
    ['POP307A', 'POP308A', 'POP310E', 'POP309E', 'POP301B', 'POP302B', 'LAW', 'POP107D'],
    [
      ['MET.rings', 76, 'teritorii în care împrejurimile au avut mai multe sosiri decât plecări'],
      ['MET.positive', 14, 'teritorii cu sold intern pozitiv'],
      ['MET.overlap', 40, 'teritorii în care numărul persoanelor cu domiciliul în împrejurimi scade procentual mai lent decât în centru, iar împrejurimile câștigă prin mutări interne mai puțin decât pierde centrul'],
      ['MET.offset', 62, 'teritorii în care deficitul centrului depășește câștigul din împrejurimi'],
      ['MET.negative', 86, 'teritorii cu sold intern negativ'],
      ['MET.falling', 6, 'teritorii cu sold intern pozitiv și scădere a populației după domiciliu între 1 ianuarie 2021 și 1 ianuarie 2026'],
      ['MET.slatinaRing', 1_558, 'excedent de sosiri în împrejurimile Slatinei'],
      ['MET.slatinaCore', 4_276, 'excedent de plecări în municipiul Slatina'],
      ['MET.slatinaLoss', 2_718, 'excedent de plecări în teritoriul Slatinei'],
      ['MET.capital', 61_678, 'excedent de sosiri în București și Ilfov'],
      ['MET.rest', 36_400, 'excedent de plecări în celelalte 99 de teritorii, fără dubluri'],
      ['MET.all', 25_278, 'excedent de sosiri în toate teritoriile, fără dubluri'],
    ],
    'Schimbări de domiciliu în țară. Nu cunoaștem traseele individuale. Pentru București în 2021 folosim seriile județene.',
  ),
  // istorie/comune30/calcul.py ranks the fixed 2021 commune list by absolute resident gain.
  ...counts(
    'Recensămintele din 2011 și 2021',
    'Cele 1.074 de comune din teritoriile metropolitane',
    ['R11', 'R21', 'LAW'],
    [
      ['RU30.gain', 228_922, 'creșterea cumulată a populației primelor 30 de comune'],
      ['RU30.rest', 1_044, 'comune metropolitane din afara primelor 30'],
      ['RU30.loss', 375, 'scăderea netă a populației celorlalte 1.044 de comune'],
    ],
    'Primele 30 sunt alese după creșterea în persoane. În restul grupului au existat și creșteri.',
  ),
  ...counts(
    '2012–2025, fiecare dintre cei 14 ani',
    '1.042 dintre celelalte 1.044 de comune metropolitane',
    ['POP307A', 'POP308A', 'R11', 'R21', 'LAW'],
    [
      ['RU30.complete', 1_042, 'comune cu serii complete, în afara primelor 30'],
      ['RU30.persistent', 170, 'comune cu mai multe stabiliri de domiciliu decât plecări în fiecare an'],
    ],
    'Două serii incomplete. Schimbările de domiciliu includ migrația internațională.',
  ),
  ...counts(
    'Sfârșitul anilor 2011 și 2021',
    'Primele 30 de comune metropolitane după creșterea populației rezidente',
    ['RU30.housing', 'R11', 'R21', 'LAW'],
    [['RU30.doubled', 17, 'comune în care numărul locuințelor a ajuns la cel puțin dublu']],
    'Stocul total include și locuințe neocupate.',
  ),
  ...counts(
    'Recensământul din 1 decembrie 2021',
    'Rezidenți ai județului Ilfov',
    ['R41'],
    [
      ['ILFOV.capital', 144_390, 'ultima reședință anterioară în București'],
      ['ILFOV.counties', 100_745, 'ultima reședință anterioară în celelalte 40 de județe'],
    ],
    'Tabelul 4.1 nu indică anul mutării. Excludem mutările în interiorul Ilfovului și sosirile din străinătate.',
  ),
  // Method notes 07 and 08. Differences are magnitudes where the sentence supplies the direction.
  ...counts(
    '2022–2025',
    'România, populația rezidentă',
    ['POP201K', 'POP206J'],
    [
      ['BAL.naturalLoss', 379_523, 'decese în plus față de nașteri'],
      ['BAL.births2022', 182_890, 'născuți-vii în 2022'],
    ],
    'Seriile se revizuiesc pentru înregistrările tardive.',
  ),
  ...counts(
    '2022–2025',
    'România',
    ['POP105A', 'POP201K', 'POP206J', 'POP321C', 'POP320C'],
    [['BAL.combinedLoss', 30_367, 'scăderea rezultată din suma soldurilor natural și migrator'], ['BAL.adjustment', 28_591, 'diferența dintre variația populației rezidente și suma soldurilor natural și migrator']],
    'Rezultat prin diferență. Seriile se revizuiesc la momente diferite. Nu putem atribui întregul rest unei singure cauze.',
  ),
  ...counts(
    '2022–2025',
    'România',
    ['POP321C', 'POP320C'],
    [['BAL.net', 349_156, 'sosiri în plus față de plecări']],
    'Soldul fluxurilor de lungă durată exclude ajustarea statistică din bilanțul Eurostat.',
  ),
  ...counts(
    '1 ianuarie 2022 și 1 ianuarie 2026',
    'România, ambele sexe',
    ['POP105A'],
    [
      ['AGE.exit', 888_102, 'rezidenți de 11–14 ani în 2022'],
      ['AGE.entry', 622_697, 'rezidenți de 0–3 ani în 2026'],
      ['AGE.under17Loss', 211_086, 'scăderea numărului de rezidenți de 0–16 ani'],
    ],
    'Comparație între două estimări, fără urmărirea individuală a copiilor. Datele pentru 2026 sunt provizorii.',
  ),
  ...counts(
    '1 ianuarie 2026',
    'România, ambele sexe',
    ['POP105A'],
    [['AGE.under5Count2026', 806_302, 'copii rezidenți de 0–4 ani']],
    'Estimare provizorie.',
  ),
  {
    id: 'AGE.under5ShareOfLoss',
    value: 76.14,
    unit: 'percent',
    numerator: 166_445,
    denominator: 218_609,
    reference: { ro: '1 ianuarie 2022 – 1 ianuarie 2026' },
    geography: { ro: 'România, ambele sexe' },
    measure: { ro: 'ponderea scăderii la 0–4 ani în scăderea netă a populației rezidente de 0–14 ani' },
    sourceIds: ['POP105A'],
    limitations: { ro: 'Comparăm efective pe grupe de vârstă. Estimarea pentru 2026 este provizorie.' },
  },
  {
    id: 'AGE.under5Decline',
    value: 17.11,
    unit: 'percent',
    numerator: 166_445,
    denominator: 972_747,
    reference: { ro: '1 ianuarie 2022 – 1 ianuarie 2026' },
    geography: { ro: 'România' },
    measure: { ro: 'scăderea numărului de rezidenți sub cinci ani față de 2022' },
    sourceIds: ['POP105A'],
    limitations: { ro: 'Estimarea pentru 2026 este provizorie.' },
  },
  {
    id: 'AGE.under17Decline',
    value: 5.99,
    unit: 'percent',
    numerator: 211_086,
    denominator: 3_526_701,
    reference: { ro: '1 ianuarie 2022 – 1 ianuarie 2026' },
    geography: { ro: 'România' },
    measure: { ro: 'scăderea numărului de rezidenți sub 17 ani față de 2022' },
    sourceIds: ['POP105A'],
    limitations: { ro: 'Estimarea pentru 2026 este provizorie.' },
  },
  ...counts(
    '2022 și 2025',
    'România, femei rezidente de 25–29 de ani',
    ['POP201J', 'POP106A'],
    [
      ['FERT.rate2022', 105, 'născuți-vii la o mie de femei în 2022'],
      ['FERT.rate2025', 79, 'născuți-vii la o mie de femei în 2025'],
    ],
    'Raport anual rotunjit, calculat cu populația de la 1 iulie. Nu măsoară numărul final de copii.',
  ),
  ...counts(
    '2022 și 2025',
    'România, după reședința obișnuită a mamei',
    ['POP201J'],
    [
      ['FIRST.allAgesDrop', 30_319, 'scăderea numărului de primi născuți la toate vârstele'],
      ['FIRST.totalBirthsDrop', 48_652, 'scăderea numărului total de născuți-vii'],
      ['FIRST.count2022', 95_422, 'primul născut viu al mamei în 2022'],
      ['FIRST.count2025', 65_103, 'primul născut viu al mamei în 2025'],
    ],
    'Rangul se referă la născuții-vii ai mamei. Datele pentru 2025 sunt provizorii.',
  ),
  {
    id: 'FIRST.shareOfLoss',
    value: 62.32,
    unit: 'percent',
    numerator: 30_319,
    denominator: 48_652,
    reference: { ro: '2022 și 2025' },
    geography: { ro: 'România, după reședința obișnuită a mamei' },
    measure: { ro: 'ponderea scăderii la primul copil în scăderea totală a numărului de născuți-vii' },
    sourceIds: ['POP201J', 'POP201K'],
    limitations: { ro: 'Diferența între doi ani nu măsoară amânările. Datele pentru 2025 sunt provizorii.' },
  },
  ...counts(
    '2022 și 2025',
    'România, primul născut viu al mamei, vârste 15–49 de ani',
    ['POP201J', 'POP106A'],
    [
      ['FIRST.mixDrop', 873, 'scădere estimată cu ratele din 2022, rotunjită la unități'],
      ['FIRST.dropObserved', 30_055, 'scăderea observată a numărului de primi născuți'],
    ],
    'Șapte grupe de vârstă. Datele din 2025 sunt provizorii. Calculul nu identifică motive.',
  ),
  ...counts(
    'Între aniversările de 30 și 40 de ani',
    'România, estimări la 100 de femei, toate rangurile',
    ['FRATE'],
    [
      ['COHORT.later80', 57, 'copii născuți vii, generațiile 1980–1984'],
      ['COHORT.later70', 35, 'copii născuți vii, generațiile 1970–1974'],
    ],
    'Suma ratelor pe vârste, rotunjită. Populația observată se poate schimba prin migrație.',
  ),
  ...counts(
    '2025–2026',
    'România, unități administrative cu înscrieri raportate la creșă',
    ['SCL103D'],
    [
      ['CARE.communes', 88, 'comune din 2.862'],
      ['CARE.towns', 157, 'orașe și municipii din 319'],
    ],
    'Raportarea înscrierilor nu indică locurile disponibile.',
  ),
  ...counts(
    '2021–2025',
    'Cele 50 de comune în care fondul de locuințe a crescut cu cel puțin 10%',
    ['LOC101B', 'POP108D', 'POP201K', 'SCL105B'],
    [
      ['LOCAL.fewer', 33, 'comune cu mai puține nașteri în 2025 față de 2021'],
      ['LOCAL.young', 19_421, 'copii de 0–2 ani după domiciliu la 1 iulie 2022'],
      ['LOCAL.older', 23_451, 'copii de 3–5 ani după domiciliu la 1 iulie 2025'],
      ['LOCAL.rooms', 41, 'comune cu mai multe săli la nivel preșcolar în 2025 față de 2021'],
    ],
    'Nașterile sunt după reședința obișnuită, copiii după domiciliu, sălile după locul școlii.',
  ),
  // round1/resident-balance.csv, RO. POP201K, POP206J, POP321C, POP320C.
  ...counts(
    '2025, date provizorii',
    'România',
    ['BALANCE', 'POP105A', 'POP201K', 'POP206J', 'POP321C', 'POP320C'],
    [
      ['D05.births', 134_238, 'născuți-vii'],
      ['D05.deaths', 238_316, 'decese'],
      ['D05.natural', -104_078, 'spor natural'],
      ['D05.arrivals', 307_592, 'imigrări'],
      ['D05.departures', 205_343, 'emigrări'],
      ['D05.net', 102_249, 'soldul migrației internaționale'],
      ['D05.change', -1_829, 'schimbarea populației rezidente'],
    ],
    'Migrația privește reședința obișnuită. Nu cunoaștem câți dintre cei sosiți sunt români reveniți.',
  ),
  // EU-SILC ilc_peps13n, RO, 2025, PC. Preserve the published single decimal.
  poverty('SILC.DEG1', 13.7, 'zone urbane dense'),
  poverty('SILC.DEG2', 24.3, 'orașe mici și suburbii'),
  poverty('SILC.DEG3', 39.8, 'zone rurale'),
  ...directions.flatMap(([year, toRural, toUrban]) =>
    counts(
      String(year),
      'România',
      ['POP311A'],
      [
        [`POP311A.${year}.toRural`, toRural, 'schimbări de domiciliu din urban în rural'],
        [`POP311A.${year}.toUrban`, toUrban, 'schimbări de domiciliu din rural în urban'],
      ],
      'Nu identifică mutări dintr-un oraș în propriile împrejurimi.',
    ),
  ),
  ...counts(
    '2025',
    'România',
    ['POP311A'],
    [['POP311A.total', 380_601, 'schimbări de domiciliu în toate direcțiile']],
    'Totalul include și schimbările în cadrul aceluiași mediu.',
  ),
  // Tabel-1.01.xls, TAB.1.1_RPL2021, D and I, rows 9, 62 and 115.
  ...counts(
    'recensământul din 1966',
    'România',
    ['R101'],
    [
      ['R101.1966.total', 19_103_163, 'populația recenzată'],
      ['R101.1966.urban', 7_305_714, 'populația urbană'],
      ['R101.1966.rural', 11_797_449, 'populația rurală'],
    ],
    'Metodele și încadrarea localităților au evoluat.',
  ),
  ...counts(
    'recensământul din 2021',
    'România',
    ['R101'],
    [
      ['R101.2021.total', 19_053_815, 'populația recenzată'],
      ['R101.2021.urban', 9_939_102, 'populația urbană'],
      ['R101.2021.rural', 9_114_713, 'populația rurală'],
    ],
    'Metodele și încadrarea localităților au evoluat.',
  ),
  // pre-v7/fiscal.csv joined to releases/v5/communes.csv by SIRUTA.
  // economy-budget/volatility.csv, at_least_double. Each series uses its own base.
  ...counts(
    'execuțiile anuale din 2024 și 2025',
    'toate comunele României',
    ['FXB'],
    [
      ['D20.total', 2_862, 'comune comparate'],
      ['D20.double', 187, 'comune în care plățile totale cel puțin s-au dublat'],
      ['D20.operating', 0, 'comune în care plățile de funcționare cel puțin s-au dublat'],
      ['D20.development', 181, 'dintre comunele cu dublare, cele în care dezvoltarea explică peste patru cincimi din creștere'],
    ],
    'Plăți nominale ale ordonatorului principal, sector 02. Nu măsoară eficiența.',
  ),
  // expansion/100/areas.csv, outer_gains_share, outer_growth_2021_26, core_growth_2021_26
  ...counts(
    period,
    'teritoriile metropolitane din anexa 1',
    ['POP107D', 'LAW'],
    [
      ['D09.total', 100, 'teritorii analizate'],
      ['D09.share', 95, 'teritorii în care a crescut ponderea populației cu domiciliul în împrejurimi'],
      ['D09.both', 33, 'teritorii în care au crescut și ponderea, și numărul'],
      ['D09.relative', 62, 'teritorii în care ponderea a crescut, dar numărul a scăzut'],
      ['D09.bothLost', 66, 'teritorii în care au pierdut populație după domiciliu atât centrul, cât și împrejurimile'],
      ['D09.decline', 5, 'teritorii în care au scăzut și ponderea, și numărul'],
    ],
    'Domiciliul din acte nu stabilește traseul unei mutări.',
  ),
  ...counts(
    '16 decembrie 2026, plecare la momentul consultării',
    'Din Voitinel spre Vicovu de Sus și spre Rădăuți, între reperele localităților',
    ['LY.vicovu', 'LY.radauti'],
    [['LY.drive', 19, 'minute estimate cu mașina pentru fiecare dintre cele două trasee recomandate']],
    'Estimare punctuală. Traseul spre Vicovu de Sus ocolea podul închis. Duratele pot varia și nu descriu naveta elevilor.',
  ),
  // Chapter 6, rural-access/followup/allocations-2026.csv, rows communes and focus.
  ...counts(
    'iulie 2026',
    'România, școli de proveniență din comune',
    ['ADM26', 'R21'],
    [
      ['LY.cutoff', 50_000, 'pragul de populație folosit pentru gruparea orașelor'],
      ['LY.all', 46_785, 'elevi care au primit loc la liceu în repartizarea computerizată'],
      ['LY.commune', 6_828, 'repartizări la licee din comune'],
      ['LY.small', 20_163, 'repartizări la licee din orașe sub 50.000 de locuitori'],
      ['LY.large', 19_794, 'repartizări la licee din orașe de cel puțin 50.000 de locuitori'],
    ],
    'Orașele includ municipiile. Populația este cea de la recensământul din 2021. Școala de proveniență nu indică domiciliul elevului.',
  ),
  ...counts(
    'iulie 2026',
    'Școli din satele comunelor la cel mult 30 de minute de un oraș și la peste 45 de minute de unul cu cel puțin 50.000 de locuitori',
    ['ADM26', 'R21', 'OSM'],
    [
      ['LY.elsewhere', 7_404, 'repartizări în altă localitate decât orașul cu timpul estimat cel mai scurt'],
      ['LY.sameCommune', 1_320, 'repartizări în comuna școlii de proveniență, dintre cele în afara orașului de referință'],
      ['LY.missing', 5_091, 'dintre acestea, repartizări la programe care lipseau din oferta inițială a orașului de referință'],
    ],
    'Timp calculat cu mașina de la reperul satului. Comparăm oferta inițială cu rezultatul, fără să cunoaștem preferințele sau traseul elevului.',
  ),
  // editorial/lectura-2026/admiteri.csv, unit = towns
  ...counts(
    'recensămintele din 2011 și 2021, repartizarea din iulie 2026',
    'orașele din afara teritoriilor metropolitane',
    ['R11', 'R11DATA', 'R21', 'LAW', 'ADM26'],
    [
      ['D16.towns', 138, 'orașe comparabile'],
      ['D16.decline', 120, 'orașe care au pierdut rezidenți'],
      ['LY.offer', 112, 'orașe care au pierdut rezidenți și aveau locuri la liceu'],
      ['D16.receive', 110, 'orașe cu scădere și cel puțin o repartizare de la o școală dintr-o comună din afara teritoriilor'],
      ['D16.majority', 45, 'orașe cu scădere în care aceste repartizări depășesc jumătate din repartizările la liceele orașului'],
    ],
    'Școala de proveniență nu indică domiciliul elevului. Repartizarea nu confirmă înscrierea.',
  ),
  ...counts(
    '2019',
    'România, persoane ocupate de 15–74 de ani cu o durată declarată de cel puțin un minut',
    ['EU.time'],
    [
      ['TR.minutes', 27, 'minute în medie până la serviciu'],
      ['TR.rural', 25, 'minute în medie până la serviciu în zonele rurale'],
      ['TR.dense', 30, 'minute în medie până la serviciu în zonele dens populate'],
    ],
    'Un singur sens, înainte de pandemie. Zone după densitate Eurostat.',
  ),
  ...counts(
    '2015 și 2025',
    'România',
    ['EU.cars'],
    [
      ['TR.cars15', 261, 'autoturisme la mia de locuitori în 2015'],
      ['TR.cars25', 461, 'autoturisme la mia de locuitori în 2025'],
    ],
    'Valoarea din 2025 este o estimare. Indicatorul nu măsoară utilizarea.',
  ),
  // RPL 5.16 (D + G) / B, rows 422 and 216, checked against 5.19
  ...counts('recensământul din 2021', 'România', ['R21'], [
    ['PS.smallLimit', 5_000, 'Pragul de populație folosit pentru comunitățile mici'],
  ], 'Prag ales pentru analiză. Sunt incluse doar unitățile strict sub prag.'),
  ...workplaceBreakdown(),
  workplace('rural', 1_279_035, 3_235_256, 39.53),
  workplace('urban', 542_256, 4_453_915, 12.17),
  // istorie/metro_uat.py • per-centre lists retain shared localities.
  ...counts('1 ianuarie 2021–1 ianuarie 2026', 'Cele 100 de teritorii legale, fără centrul propriu', ['LAW', 'POP107D'], [
    ['Local.lossPH', 91, 'scădere netă în împrejurimile Ploieștiului'],
    ['Local.upPH', 3_456, 'creștere însumată în cinci comune din jurul Ploieștiului'],
    ['Local.downPH', 3_547, 'scădere însumată în 17 localități din jurul Ploieștiului'],
    ['Local.mixedLoss', 44, 'zone cu împrejurimi în scădere și cel puțin o localitate în creștere'],
    ['Local.mixedGain', 32, 'zone cu împrejurimi în creștere și cel puțin o localitate în scădere'],
  ], 'Populație după domiciliu. Nu măsurăm fluxuri de persoane.'),
  ...counts('Domiciliu 1 ian. 2022–1 ian. 2026, locuințe dec. 2021–dec. 2025', 'Împrejurimi, 1.155 de localități distincte', ['LAW', 'POP107D', 'H7.stock'], [
    ['Local.both', 445, 'localități cu mai multe locuințe și persoane după domiciliu'],
    ['Local.fast', 13, 'comune cu cel puțin 20% creștere la ambii indicatori'],
    ['Local.hCJ', 6_349, 'creșterea fondului locativ în Florești, Cluj'],
    ['Local.hSB', 3_575, 'creșterea fondului locativ în Șelimbăr, Sibiu'],
    ['Local.dSB', 4_823, 'creșterea populației după domiciliu în Șelimbăr, Sibiu'],
  ], 'Sfârșitul anilor 2021 și 2025 pentru locuințe, 1 ianuarie 2022 și 2026 pentru domiciliu.'),
  ...counts('1 ianuarie 2021–1 ianuarie 2026', 'Ploiești și Timișoara, împrejurimi', ['LAW', 'FUA', 'POP107D'], [
    ['Local.fuaPH', 3_023, 'creștere după domiciliu în împrejurimile funcționale ale Ploieștiului'],
    ['Local.restPH', 3_114, 'scădere după domiciliu în restul împrejurimilor legale ale Ploieștiului'],
    ['Local.mosnita', 9_473, 'creștere după domiciliu în Moșnița Nouă'],
  ], 'Delimitări fixe, ediția Eurostat 2021.'),
  // editorial/lectura-2026/LOCUINTE.md and istorie/cap7.
  ...counts('2025', 'Împrejurimile celor 100 de centre', ['H7.build', 'LAW'], [
    ['H7.top', 20, 'localități cu cele mai multe locuințe terminate în împrejurimi'],
    ['H7.built', 14_987, 'locuințe terminate în primele 20 de localități din împrejurimi'],
  ], 'Clasamentul exclude centrele. Nu cunoaștem ocuparea locuințelor.'),
  ...counts('2021–2022 și 2025–2026', 'Împrejurimi, 1.148 de localități comparabile', ['SCL103D', 'LAW', 'H7.build'], [
    ['H7.net', 295, 'creștere netă a numărului de elevi la primar și gimnaziu'],
    ['H7.gain', 8_402, 'creștere a numărului de elevi în primele 20'],
    ['H7.peers', 1_128, 'alte localități cu date în ambii ani'],
    ['H7.loss', 8_107, 'scădere a numărului de elevi în restul localităților comparabile'],
  ], 'Localitatea școlii. Nu urmărim transferuri individuale.'),
  ...counts('2022–2025', 'Năvodari și Florești (Cluj)', ['H7.build'], [
    ['H7.navHomes', 8_780, 'locuințe terminate la Năvodari'],
    ['H7.floHomes', 6_384, 'locuințe terminate la Florești'],
  ], 'Suma celor patru ani, indiferent de ocupare.'),
  ...counts('1 ianuarie 2022 – 1 ianuarie 2026', 'Năvodari și Florești (Cluj)', ['POP107D'], [
    ['H7.navPeople', 1_021, 'creșterea populației după domiciliu la Năvodari'],
    ['H7.floPeople', 11_026, 'creșterea populației după domiciliu la Florești'],
  ], 'Domiciliul poate diferi de reședința obișnuită.'),
  ...counts('2025', 'Năvodari și Florești (Cluj)', ['TUR102C'], [
    ['H7.navBeds', 12_245, 'locuri de cazare turistică la Năvodari'],
    ['H7.floBeds', 464, 'locuri de cazare turistică la Florești'],
  ], 'Capacitatea de cazare nu identifică destinația construcțiilor noi.'),
  ...counts('2024 și 2025', 'România', ['H7.filings', 'H7.office'], [
    ['H7.persistent', 119, 'localități cu aceeași firmă peste jumătate în ambii ani'],
    ['H7.eligible', 1_784, 'localități eligibile în ambii ani'],
  ], 'După sediu, minimum zece firme cu salariați și o sută de salariați în total.'),
  ...counts('2024', 'Cele 119 localități cu aceeași firmă majoritară în 2024 și 2025', ['H7.filings', 'H7.office', 'FOM104D'], [
    ['H7.exceed', 18, 'localități în care firma depășește totalul INS'],
  ], 'Bilanțurile și INS folosesc geografii și acoperiri diferite.'),
  // pre-v7/controls.csv. Pair with M03.employees.surroundings for 2024.
  {
    id: 'D12.homes',
    unit: 'percent',
    numerator: 28_759,
    denominator: 60_978,
    value: 47.16,
    measure: { ro: 'locuințe terminate în împrejurimi, din totalul național' },
    reference: { ro: '2024' },
    geography: { ro: 'localitățile din împrejurimile municipiilor din anexa 1, numărate o singură dată' },
    sourceIds: ['LOC104B', 'LAW'],
  },
  ...counts(
    'anexa 1, forma din 24 decembrie 2025',
    'România',
    ['LAW'],
    [['D12.units', 1_155, 'localități distincte din împrejurimi, fără centre']],
    'O localitate comună mai multor teritorii intră o singură dată.',
  ),
  // verification/perimeters.csv, sign(listed_change) × sign(functional_change)
  ...counts(
    period,
    'împrejurimile centrelor comparabile în ambele delimitări',
    ['POP107D', 'LAW', 'FUA'],
    [
      ['D10.total', 35, 'centre comparabile'],
      ['D10.reverse', 12, 'centre cu scădere în delimitarea legală și creștere în cea funcțională'],
      ['D10.rise', 18, 'centre cu creștere în ambele delimitări'],
      ['D10.fall', 5, 'centre cu scădere în ambele delimitări'],
    ],
    'Comparația exclude centrele și privește doar populația după domiciliu.',
  ),
  ...reversals.flatMap(({ core, city, legal, functional }) =>
    counts(
      period,
      `împrejurimile municipiului ${city}`,
      ['POP107D', 'LAW', 'FUA'],
      [
        [`D10.${core}.legal`, legal, 'variația populației după domiciliu în delimitarea din lege'],
        [`D10.${core}.functional`, functional, 'variația populației după domiciliu în delimitarea funcțională'],
      ],
      'Orașul central este exclus.',
    ),
  ),
  // Article and synthesis use January 2025. ACCESS below preserves the historical 2023 check.
  ...counts(
    '1 ianuarie 2025',
    'România, comune cu cel mult 1.500 de persoane după domiciliu',
    ['POP107D'],
    [
      ['ADM.limit', 1_500, 'pragul inclusiv de persoane după domiciliu'],
      ['ADM.small', 441, 'comune din grupul analizat'],
    ],
    'Selecție după domiciliu, cu prag inclusiv.',
  ),
  ...counts(
    '1 ianuarie 2025',
    'România, cele 441 de comune selectate',
    ['POP107D', 'ADM.border'],
    [
      ['ADM.pair', 102, 'comune care ajung la 2.500 cu o comună mică vecină'],
      ['ADM.larger', 326, 'comune care ajung la 2.500 numai cu un vecin mai mare'],
      ['ADM.none', 13, 'comune care nu ajung la 2.500 cu un singur vecin'],
    ],
    'Numărăm fiecare comună o dată, cu vecini din același județ. Nu formăm perechi exclusive.',
  ),
  ...counts(
    'selecție din 2025, rezidenți din 2021, drumuri din 2026',
    'România, cele 441 de comune selectate',
    ['R21', 'POP107D', 'OSM'],
    [
      ['ADM.villages', 1_873, 'sate în comunele selectate'],
      ['ADM.minutes', 30, 'pragul în minute de mers cu mașina până la un oraș'],
      ['ADM.near', 276, 'comune cu majoritatea rezidenților la cel mult 30 de minute de oraș'],
      ['ADM.far', 153, 'comune cu majoritatea rezidenților la peste 30 de minute de oraș'],
      ['ADM.unknown', 12, 'comune fără majoritate determinată pentru acces la oraș'],
    ],
    'Domiciliul selectează comunele, rezidenții dau ponderile.',
  ),
  ...counts(
    'selecție din 2025, rezidenți din 2021, drumuri din 2026',
    'România, 276 de comune cu un oraș la cel mult 30 de minute pentru majoritatea rezidenților',
    ['R21', 'POP107D', 'OSM', 'ADM.sites'],
    [
      ['ADM.hospital', 68, 'comune din cele 276 cu majoritatea rezidenților la peste 30 de minute de spital'],
    ],
    'Estimări rutiere separate pentru oraș și spital. Domiciliul selectează comunele, rezidenții dau ponderile.',
  ),
  // METODA.md, Pragul de 1.500 de locuitori, row totals of the village × grid check.
  ...counts(
    '1 ianuarie 2023',
    'comunele din România',
    ['POP107D', 'NOTE'],
    [
      ['ACCESS.limit', 1_500, 'pragul inclusiv de persoane după domiciliu'],
      ['ACCESS.total', 429, 'comune reconstituite după criteriul din nota de fundamentare'],
      ['ACCESS.difference', 499, 'diferența de persoane între totalul reconstituit și cel din notă'],
    ],
    'Nu avem lista oficială de comune sau explicația diferenței.',
  ),
  ...counts(
    'populația din 2021, criteriul din 2023, drumurile din 2026',
    'comunele reconstituite după criteriul din notă',
    ['R21', 'POP107D', 'OSM', 'NOTE'],
    [
      ['ACCESS.minutes', 30, 'pragul în minute de mers cu mașina până la un oraș'],
      ['ACCESS.near', 267, 'comune unde majoritatea populației se încadrează în prag'],
      ['ACCESS.far', 150, 'comune unde majoritatea populației depășește pragul'],
      ['ACCESS.unknown', 12, 'comune fără o majoritate stabilită de aceeași parte a pragului'],
    ],
    'Estimare de la un reper din fiecare sat, nu durate observate.',
  ),
]
