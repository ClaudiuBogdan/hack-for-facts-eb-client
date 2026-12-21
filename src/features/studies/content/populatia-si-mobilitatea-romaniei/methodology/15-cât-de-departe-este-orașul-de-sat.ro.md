# Cât de departe este orașul de sat?

Pentru comparația celor 2.862 de comune, folosim grila de populație Eurostat GISCO 2021 (© Uniunea Europeană) și drumuri din 2026. Pe fiecare celulă locuită, OSRM testează 16 repere urbane, iar Valhalla până la șase. Adunăm populația celulelor în care ambele rezultate sunt de aceeași parte a pragului de 30 de minute și împărțim la toată populația reprezentată în grila comunei. Cerem strict peste jumătate. În 1.953 de comune majoritatea este la cel mult 30 de minute, în 532 la peste 30 de minute, iar în 377 nu avem o majoritate confirmată în niciun sens. Lipsa unui traseu nu dovedește izolarea. Ambele modele folosesc date OpenStreetMap și pot avea erori comune.
<br />
Pentru cele 12.328 de sate cu populație publicată și rute complete, testăm separat accesul din punctul satului și distribuția populației pe grila Eurostat. Păstrăm limitele de 30 și 45 de minute în aceeași celulă. Intervalul de 34,01–39,61% se referă la repartizarea populației sub ipotezele modelului, fără a acoperi erorile rețelei sau ale timpilor de drum.
> [cele 12.328 de sate cu populație publicată și rute complete](rural-access/sate-grila/README.md)
> [Eurostat, grila de populație 2021](https://gisco-services.ec.europa.eu/census/2021/Eurostat_Census-GRID_2021_V2.2.zip)
> [Date rutiere © contribuitorii OpenStreetMap, ODbL](https://www.openstreetmap.org/copyright)
> [Acordul dintre modelele rutiere](rural-access/isolation/README.md)

Pentru drumurile de peste o oră păstrăm cele 12.328 de sate cu populație publicată și ambele comparații urbane complete în OSRM. Dintre acestea, 440 aparțin unor orașe sau municipii. Am retestat în Valhalla toate cele 765 de sate peste 45 de minute în OSRM, cu aceleași 16 repere urbane pe sat. Dintre cele 170 de sate la peste o oră în OSRM, 138 depășesc pragul și în Valhalla. Toate 138 aparțin comunelor. Cele două modele folosesc date de la contribuitorii OpenStreetMap. Am folosit doar OSRM pentru comparația la 30 de minute și pentru licee. Nu știm dacă Valhalla ar clasifica aceleași sate la fel.
> [drumurile de peste o oră](rural-access/sate-izolate/README.md)
> [contribuitorii OpenStreetMap](https://www.openstreetmap.org/copyright)

Pentru evoluția satelor din aceeași comună legăm 12.187 dintre cele 12.491 de sate ale comunelor de populațiile publicate la ambele recensăminte. Avem și timp auto complet până la oraș pentru 11.805. În 560 de comune există sate comparabile de ambele părți ale pragului de 30 de minute în OSRM. Împărțim schimbarea populației fiecărui grup la totalul său din 2011. Verificarea pe 225 de perechi exclude reședințele și cere un raport de cel mult 1,25 între populațiile inițiale. Accesul la servicii se calculează separat pe cele 138 de sate la peste o oră de oraș în ambele modele. Nu interpretăm traseele actuale drept cauze ale schimbărilor trecute.
> [evoluția satelor din aceeași comună](rural-access/evolutie-sate/README.md)
> [Verificarea pe 225 de perechi](rural-access/evolutie-sate/perechi25.csv)
> [Accesul la servicii](rural-access/evolutie-sate/servicii.csv)

În comparația dintre sate, cele 1.845 de sate la cel mult 30 de minute au trecut de la 1.138.038 la 1.094.032 de rezidenți. Cele 1.411 de peste prag au trecut de la 616.352 la 555.258. În 363 de comune variația procentuală a fost mai mică în grupul îndepărtat, în 197 a fost mai mare. În selecția de 225 de perechi, cele două schimbări agregate sunt −6,39% și −10,52%.
> [comparația dintre sate](rural-access/evolutie-sate/teste.csv)
> [INS 2011, populația pe localități](https://www.recensamantromania.ro/wp-content/uploads/2021/11/rpl_2011_populatia-pe-categorii-de-localitati.xls)
> [INS 2021, tabelul 1.22](https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.22.xlsx)

Am separat apoi cele 560 de comune și cele 225 de perechi după apartenența la listele metropolitane. Legăm coloana `uat` de `siruta` în tabelul administrativ, folosind `law_role` pentru grupare. Păstrăm aceeași delimitare pentru ambele recensăminte. Comparăm sumele coloanelor a_p11 și a_p21 pentru grupul apropiat, b_p11 și b_p21 pentru cel îndepărtat.
> [cele 560 de comune](rural-access/evolutie-sate/principal.csv)
> [cele 225 de perechi](rural-access/evolutie-sate/perechi25.csv)
> [tabelul administrativ](releases/v1/uat.csv)

| Selecție | Comune | Cel mult 30 min, 2011 → 2021 | Peste 30 min, 2011 → 2021 |
|---|---:|---:|---:|
| În teritoriile metropolitane | 169 | 405.719 → 409.385 (+0,90%) | 166.753 → 151.624 (−9,07%) |
| În afara lor | 391 | 732.319 → 684.647 (−6,51%) | 449.599 → 403.634 (−10,22%) |
| Perechi în teritoriile metropolitane | 80 | 34.577 → 33.704 (−2,52%) | 35.138 → 31.549 (−10,21%) |
| Perechi în afara lor | 145 | 55.571 → 50.685 (−8,79%) | 56.238 → 50.215 (−10,71%) |

Ultimele două rânduri sunt subgrupuri din primele două. În 138 dintre cele 225 de perechi evoluția procentuală a fost mai slabă în satul îndepărtat, în 86 în cel apropiat și într-una egală. În 63 de perechi timpii diferă cu mai puțin de cinci minute, iar în 43 modelul alege orașe diferite. Testele cu alte praguri arată cât depinde comparația de selecția satelor.
> [Testele cu alte praguri](rural-access/evolutie-sate/teste.csv)

Pentru licee, modelul OSRM caută traseul cel mai rapid între reperul satului și 12 puncte apropiate cu locuri în oferta de repartizare computerizată din iulie 2026. Răicani și Sfârcea au calcule parțiale. Dintre cele 136 de sate rămase, 76 sunt la cel mult 60 de minute de un liceu. Cu un prag de 55 de minute sunt 73, iar la 65 de minute sunt 90. Numărăm sate de plecare, nu elevi.
> [modelul OSRM](rural-access/villages/METODA.md)
> [oferta de repartizare computerizată din iulie 2026](https://static.admitere.edu.ro/2026/repartizare/index.html)

Am verificat codurile celor 14 licee distincte în oferta de admitere și în rețeaua școlară. Am comparat codul SIRUTA al fiecărei destinații cu statutul UAT și cu cel al satului de plecare din matrice. Dintre cele 76 de trasee, 73 duc la 12 licee din comune. În cinci cazuri liceul se află în comuna satului, în 68 în altă comună. Celelalte trei trasee duc la două licee din municipii. Un liceu și reperul ales pentru oraș sunt puncte diferite. Pentru aceste trei sate modelul estimează între 58,8 și 59,5 minute până la liceu, deși drumul până la cel mai rapid de atins reper urban testat trece de 60 de minute. Nu interpretăm traseul ca alegere efectivă a școlii.
> [rețeaua școlară](round7/inputs/units.csv)
> [fiecărei destinații](rural-access/villages/destinations.csv)
> [statutul UAT](releases/v1/uat.csv)
> [matrice](rural-access/villages/matrix.csv)

Pentru cele 14 sate de pe rutele Navrom Delta am exclus orașele Tulcea și Sulina și am numărat Crișan o singură dată. În matricea rutieră, Ceatalchioi, Plauru, Chilia Veche, Mahmudia și Pardina au o rută calculată până la Tulcea, cod 159614, dar comparația între cele 16 repere urbane este incompletă. Pentru alte șase sate cel puțin un capăt al unei rute depășește toleranța de 500 m față de rețea, iar pentru trei nu am confirmat punctul de plecare. Niciuna dintre aceste situații nu demonstrează lipsa accesului pe șosea. Traseele operatorului nu stabilesc frecvența curselor.
> [cele 14 sate de pe rutele Navrom Delta](rural-access/evolutie-sate/delta.csv)
> [matricea rutieră](rural-access/villages/matrix.csv)
> [Traseele operatorului](https://www.navromdelta.ro/trasee-acoperite/)

### Ce înseamnă apropierea de oraș în comparațiile demografice?

Pentru 1.261 de comune, peste jumătate din populația reprezentată se află la cel mult 45 de minute cu mașina de un oraș de cel puțin 50.000 de locuitori. Populația grupului trece de la 4.618.145 la 4.810.959 între recensăminte. Din cele 1.261 de comune, 809 pierd locuitori, 451 câștigă și una rămâne la fel. În afara listelor metropolitane comparăm 514 comune apropiate și 1.262 mai îndepărtate. Din cele 16 comune fără încadrare sigură la nivel național, 12 sunt în afara listelor.
> [source](R11)
> [source](R21)
> [Populația și numărul comunelor pe grupuri](istorie/revizie/populatie.csv)
> [Încadrarea fiecărei comune](rural-access/villages/communes.csv)

Pentru cele 138 de sate cu peste o oră până la oraș atât în OSRM, cât și în Valhalla, populația a scăzut de la 44.762 la 39.628. Au crescut 21, au scăzut 116 și unul a rămas la fel. Cele zece sate din Vrancea au câștigat 485 din cele 590 de persoane în plus în satele care au crescut. Am comparat separat reședințele de comună (8 din 17 în creștere) cu celelalte sate (13 din 121). Gruparea după distanță folosește rețeaua rutieră din 2026.
<br />
Ca reper, în grupele de 30–45 și 45–60 de minute din calculul cu un singur model au crescut 376 din 2.495 și respectiv 85 din 594 de sate. Criteriul de selecție diferă, deci comparația este orientativă. Separat, în 136 dintre cele 138 de sate putem estima drumul până la liceu cu OSRM. În 76 de cazuri timpul este de cel mult o oră. În 73 dintre acestea destinația este într-o comună. Cele două cazuri neacoperite rămân necunoscute.
> [source](R11)
> [source](R21)
> [source](OSRM)
> [source](VALHALLA)
> [Comparația pe grupe de timp](rural-access/evolutie-sate/grupe.csv)
> [Cele 138 de sate](catalog/investigations/growing-remote-villages/all_138_remote_villages.csv)
> [Accesul la liceu](rural-access/evolutie-sate/servicii.csv)
