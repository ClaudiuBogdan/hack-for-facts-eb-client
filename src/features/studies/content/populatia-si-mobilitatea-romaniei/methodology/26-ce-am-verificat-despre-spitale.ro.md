# Ce am verificat despre spitale

### Verificarea notei ministerului pentru 2023

Pe cele 429 de coduri din 2023 folosim populațiile și timpii pe sate și centralizarea pe comună. Reședința obișnuită la recensământul din 2021 dă ponderile, în total 465.263 de rezidenți. Modelul rutier din 2026 folosește OSRM și date © OpenStreetMap contributors. Pentru satele cu un punct de plecare confirmat se testează 16 repere urbane apropiate și separat 16 puncte din 310 de pe lista de spitale, seria hospital.
> [populațiile și timpii pe sate](rural-access/villages/METODA.md)
> [centralizarea pe comună](rural-access/villages/communes.csv)
> [GISCO România](https://gisco-services.ec.europa.eu/pub/healthcare/2023/csv/RO.csv)
> [Ministerul Sănătății](https://www.ms.ro/ro/unitati-sanitare/)

Pentru fiecare destinație cerem ca peste jumătate din populația integrală a comunei să fie pe aceeași parte a pragului. Exact 30 de minute intră la near. Peste prag înseamnă far. Restul rămâne unknown, inclusiv când lipsesc rute decisive. Dintre cele 267 cu town30 apropiat, hospital30 este apropiat în 193, îndepărtat în 68 și incert în șase. În 52 dintre cele 68 și controlul pe grilă confirmă apropierea de oraș. Acest control nu validează și accesul la spital. Cele două majorități nu identifică aceiași oameni. Nu măsurăm transportul public, urgențele, personalul medical, destinația efectivă sau efectul unei comasări.

### Articolul și sinteza vizuală pentru cele 441 de comune cu populația după domiciliu din 2025

Selectăm cele 441 de comune cu jan25_mic egal cu 1 și folosim codul SIRUTA pentru a regăsi cele 1.873 de sate și cei 483.697 de rezidenți din 2021. În 31 de sate nu avem un punct de plecare confirmat, iar în 46 nu avem un efectiv public pentru 2021. Două sate apar în ambele categorii. Avem ambele informații pentru 1.798 de sate. Chiar și acolo, o rută poate lipsi. Păstrăm la numitor toți rezidenții comunei.
> [Punctele de plecare și disponibilitatea populației pe sate](rural-access/villages/villages.csv)
> [Selecția comunelor](editorial/lectura-2026/comune-reforma.csv)
> [Rezidenții pe comune](rural-access/villages/communes.csv)

Față de comparația pentru 2023 se schimbă anul selecției. Rețeaua rutieră din 2026 și populația folosită pentru ponderare rămân aceleași. În 276 de comune, majoritatea rezidenților sunt la cel mult 30 de minute de oraș, în 153 la peste 30 de minute, iar în 12 rezultatul rămâne incert. Dintre cele 276, pentru spital găsim 201, 68 și respectiv șapte în aceleași categorii. Numărul 68 coincide cu cel obținut pe lista din 2023. Numitorii diferă.
> [Selecția comunelor](editorial/lectura-2026/comune-reforma.csv)
> [Satele, rezidenții și accesul pe comune](rural-access/villages/communes.csv)
> [Metoda rutieră și limitele localizării](rural-access/villages/METODA.md)
> [Date rutiere © contribuitorii OpenStreetMap, ODbL](https://www.openstreetmap.org/copyright)

### Al doilea spital și alternativa din județul propriu

Pentru fiecare celulă locuită din grila de 1 km am testat șase puncte candidate. Păstrăm traseele auto valide în ambele modele și luăm timpul mai mare dintre OSRM și Valhalla pentru fiecare destinație. Ordonăm punctele după acest timp și cerem minimum două valide. Populația reprezentată este de 18.736.861 de persoane (98,34% din rezidenții din 2021). Folosim drumuri modelate în 2026, fără informații despre internări.
> [source](GRID)
> [source](OSM)
> [source](OSRM)
> [source](VALHALLA)
> [Criteriile pentru trasee](catalog/investigations/cross-border-access/analyze.py)

Dintre cei 14.949.015 rezidenți la cel mult 30 de minute de primul punct, pentru 2.126.326 al doilea este la peste 45 de minute. Subgrupul la peste 60 de minute numără 615.701 de persoane. Acceptăm și un al doilea punct din aceeași localitate. Pentru clasamentul orașelor, cerem ca alternativa să fie în alt UAT decât primul spital. Dintre cei 14.949.015, avem o astfel de alternativă în cele șase opțiuni pentru 11.759.060 de persoane. Pentru 678.757 dintre ele, timpul până la aceasta depășește o oră. Grupăm după UAT-ul primului spital și ordonăm descrescător după numărul acestor persoane. Primele șase valori sunt 78.122, 75.096, 54.730, 36.749, 30.115 și 29.729. Nu însumăm cele două teste. Separat, pentru exemplele de orașe am verificat spitalele publice și private în SAN101B, anul 2025. Punctele GISCO, instituțiile și specialitățile medicale nu se suprapun întotdeauna.
> [source](SAN101B)
> [source](ADM.sites)
> [source](MS)
> [Inventarul pe orașe](catalog/investigations/cross-border-access/hospital_resilience_anchors.csv)

Pentru 1.614.164 de rezidenți primul punct valid este în alt județ. Eliminând numai din numărător traseele dintre București și Ilfov, rămân 1.170.593 din 18.736.861 (6,25%). Pentru 965.816 avem un punct valid și în județul propriu. Scădem timpul minim până la primul punct din timpul minim până la cel din județ. Dintre aceștia, 393.340 au un avantaj de cel puțin 15 minute, inclusiv 268.473 cu cel puțin 20. Pentru 204.777 lipsesc termenii comparației în cele șase opțiuni. Nu le atribuim nici economie zero, nici o durată minimă.
> [Timpi, praguri și numitori](catalog/investigations/cross-border-access/hospital_cross_county_and_resilience.csv)

Separat, în testul pe sate, dacă restrângem cele 310 puncte la 155 coroborate în evidențe CNAS, MS și GISCO, proporția celor cu primul punct în alt județ trece de la 14,02% la 25,58% (2.376.061 din 9.287.450). Se schimbă atât lista, cât și acoperirea. Nu putem interpreta diferența ca acces la îngrijire mai specializată.
> [Variantele inventarului pe sate](catalog/investigations/cross-border-access/village_cross_county_ladder.csv)
