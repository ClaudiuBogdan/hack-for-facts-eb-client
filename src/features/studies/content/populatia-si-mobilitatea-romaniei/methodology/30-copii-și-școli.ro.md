# Copii și școli

La 1 decembrie 2021, 546 de valori distincte ale populației apar fiecare la cel puțin două comune. Cele 1.227 de comune din aceste grupuri dau 849 de comparații, câte n × (n − 1) / 2 pentru fiecare grup de n comune. Dintre ele, 408 îndeplinesc condiția 4 × numărul mai mare de copii ≥ 5 × numărul mai mic. Dacă păstrăm numai grupurile cu exact două comune, rămân 207 din 438.
> [Tabelele INS, grupele de vârstă și limitele comparației](?v=metoda#comune-cu-aceeași-populație)

Am comparat stocul de locuințe la sfârșitul lui 2021 și 2025 pentru toate cele 2.862 de comune. Aplicăm pragul înainte de rotunjire. Pentru o creștere de cel puțin 5%, 10% sau 15%, găsim respectiv 117, 50 sau 25 de comune. Grupurile se includ unul în altul. Dintre cele 117, în 103 crește numărul copiilor cu domiciliul aici, în 78 crește numărul elevilor școlilor locale. Aceste două numărători sunt separate. La pragul de 10% cresc copiii în toate cele 50 și înscrierile în 43. Această coincidență în toate comunele dispare când coborâm pragul.

INS, LOC101B · POP107D · SCL103D · Date pe localități · Cele trei praguri. Domiciliul la 6–14 ani la 1 ianuarie 2022 și 2026 și înscrierile la primar și gimnaziu în 2021–2022 și 2025–2026 descriu populații diferite. Pentru a înțelege cele șapte scăderi ne-ar trebui reședința elevilor legată de școala frecventată. Nu am calculat câți copii fac naveta sau câte clase lipsesc.
> [INS, LOC101B](http://statistici.insse.ro/tempoins/index.jsp?ind=LOC101B&lang=ro&page=tempo3)
> [POP107D](http://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3)
> [SCL103D](http://statistici.insse.ro/tempoins/index.jsp?ind=SCL103D&lang=ro&page=tempo3)
> [Date pe localități](registration/uat.csv)
> [Cele trei praguri](istorie/revizie/scoli.csv)

### Câți copii din aceleași generații au domiciliul în cele 50 de comune?

În cele 50 de comune, nașterile după reședința obișnuită a mamei sau a reprezentantului legal au scăzut de la 6.029 în 2021 la 5.670 în 2025, date provizorii. În 33 au scăzut, în 17 au crescut. Comparând câte doi ani, 2021–2022 cu 2024–2025, în 37 din 50 au scăzut.
> [INS, fondul de locuințe la sfârșitul anului, LOC101B](https://api-ins.gov2.ro/api/datasets/LOC101B)
> [source](POP201K)

Separat, am însumat pentru ambele sexe copiii de 0–2 ani la 1 iulie 2022 și pe cei de 3–5 ani la 1 iulie 2025, după domiciliu. Cele 50 de comune au date pentru toate vârstele analizate. În total, efectivul a crescut de la 19.421 la 23.451. În țară, aceleași generații au trecut de la 619.288 la 617.434. Am verificat sumele pe județe cu POP108B. Seriile de domiciliu includ cetățenii români cu domiciliul în țară. Nu urmărim persoane individuale și nu putem identifica mutările dintr-un oraș anume.
> [source](POP108D)
> [INS, control pe județe, POP108B](https://api-ins.gov2.ro/api/datasets/POP108B)

### Cum se schimbă înscrierile la grădiniță?

De data aceasta comparăm aceeași vârstă, 3–5 ani, în iulie 2021 și iulie 2025. În 47 de comune a crescut numărul copiilor cu domiciliul acolo. În 41 dintre acestea au crescut și înscrierile la grădinițele locale, în șase au scăzut. În total, în cele 50 de comune, înscrierile au crescut de la 12.277 la 16.848, iar sălile raportate la nivel preșcolar de la 544 la 817. Numărul sălilor a crescut în 41 de comune și a rămas același în nouă. Înscrierile și sălile se referă la anii școlari 2021–2022 și 2025–2026. Nu cunoaștem adresa fiecărui copil înscris.
> [source](POP108D)
> [source](SCL103D)
> [source](SCL105B)

### Ce știm despre creșe?

Am numărat comunele, orașele și municipiile unde INS raportează copii înscriși la creșă în 2025–2026. Pentru fiecare mediu am calculat ce pondere au copiii sub trei ani cu domiciliul la 1 iulie 2025 în acele unități administrative, din totalul copiilor de aceeași vârstă și din același mediu. Bucureștiul este numărat o singură dată.

| Mediu | Unități cu înscrieri raportate | Copii sub trei ani cu domiciliul acolo | Total copii sub trei ani | Pondere |
|---|---:|---:|---:|---:|
| Rural | 88 din 2.862 | 20.047 | 239.500 | 8,37% |
| Urban | 157 din 319 | 189.925 | 231.862 | 81,91% |

Am verificat totalul național de 38.568 de înscrieri cu SCL103A. Lipsa unei raportări locale nu dovedește absența unui serviciu. Procentele nu măsoară înscrierea copiilor, distanța până la creșă sau locurile disponibile.
> [source](SCL103D)
> [source](POP108D)
> [INS, control pe vârste, SCL103A](https://api-ins.gov2.ro/api/datasets/SCL103A)

### Ce diferă între cele două evidențe școlare?

În cele 50 de comune în care fondul de locuințe a crescut cu cel puțin 10% între sfârșitul lui 2021 și sfârșitul lui 2025, comparăm clasele primare și gimnaziale după localitatea școlii. Sunt incluse toate cele 13 comune cu creșteri de cel puțin 20% la ambii indicatori. Clasamentul celor 20 după locuințe terminate în 2025 răspunde altei întrebări.

În cele șapte comune (Moșoaia, Malu Mare, Chinteni, Cazasu, Ștefăneștii de Jos, Cristian din Sibiu și Săbăreni), efectivele INS au scăzut de la 1.786 la 1.629. Pentru 2025–2026, însumarea pe școli în Sistemul Informatic Integrat al Învățământului din România (SIIIR) dă 1.788 în aceleași comune. La Ștefăneștii de Jos găsim 707 față de 597 în INS (+18,43%).

Rediu (Iași) face parte din cele 50 de comune, dar nu din cele șapte cu scădere. La INS, numărul elevilor crește de la 209 în 2021–2022 la 313 în 2025–2026. În ultimul an SIIIR raportează 679, față de 313 la INS (+116,93%). Calculăm diferența față de INS. Nu înlocuim efectivul INS de la sfârșitul seriei cu cel din alt registru.
<br />
Împărțind numărul de elevi raportat la INS la numărul sălilor raportate în 2025, obținem o mediană de 17,2 în cele șapte comune și de 22,1 în celelalte 43. Ștefăneștii de Jos ajunge la 39,8. Raportul nu este mărimea clasei și nu arată câte locuri sunt disponibile. Nu avem o explicație comună a scăderilor. Ar trebui verificate unitățile incluse, momentul raportării și localitatea în care trăiesc elevii.
> [source](SCL103D)
> [source](H7.edu)
> [source](H7.network)
> [INS, săli de clasă, SCL105B](https://statistici.insse.ro/tempoins/index.jsp?ind=SCL105B&lang=ro&page=tempo3)
> [Cele două registre, populația și sălile](catalog/investigations/divergent-growth-schools/all_50_growth_communes_enriched.csv)

| Comună și județ | INS 2021–2022 | INS 2025–2026 | SIIIR 2025–2026 |
| --- | ---: | ---: | ---: |
| Bradu (Argeș) | 218 | 288 | 304 |
| Moșoaia (Argeș) | 121 | 103 | 112 |
| Hemeiuș (Bacău) | 319 | 350 | 376 |
| Oșorhei (Bihor) | 449 | 527 | 536 |
| Sântandrei (Bihor) | 353 | 496 | 502 |
| Cristian (Brașov) | 391 | 496 | 512 |
| Sânpetru (Brașov) | 402 | 808 | 829 |
| Tărlungeni (Brașov) | 1.231 | 1.349 | 1.380 |
| Cazasu (Brăila) | 153 | 123 | 136 |
| Apahida (Cluj) | 912 | 1.077 | 1.108 |
| Baciu (Cluj) | 549 | 611 | 635 |
| Chinteni (Cluj) | 126 | 121 | 126 |
| Florești (Cluj) | 1.889 | 3.189 | 3.295 |
| Jucu (Cluj) | 237 | 299 | 313 |
| Agigea (Constanța) | 429 | 502 | 510 |
| Cârcea (Dolj) | 76 | 134 | 136 |
| Malu Mare (Dolj) | 176 | 142 | 150 |
| Șimnicu de Sus (Dolj) | 220 | 235 | 250 |
| Crevedia (Dâmbovița) | 430 | 508 | 515 |
| Săbăreni (Giurgiu) | 240 | 233 | 243 |
| Bârnova (Iași) | 282 | 299 | 307 |
| Ciurea (Iași) | 999 | 1.464 | 1.497 |
| Miroslava (Iași) | 854 | 1.762 | 1.786 |
| Rediu (Iași) | 209 | 313 | 679 |
| Balotești (Ilfov) | 695 | 838 | 865 |
| Berceni (Ilfov) | 1.011 | 1.544 | 1.594 |
| Clinceni (Ilfov) | 717 | 825 | 833 |
| Corbeanca (Ilfov) | 506 | 796 | 941 |
| Dobroești (Ilfov) | 570 | 1.089 | 1.119 |
| Domnești (Ilfov) | 760 | 996 | 1.010 |
| Mogoșoaia (Ilfov) | 460 | 480 | 497 |
| Tunari (Ilfov) | 347 | 566 | 607 |
| Ștefăneștii de Jos (Ilfov) | 648 | 597 | 707 |
| Groși (Maramureș) | 112 | 156 | 162 |
| Blejoi (Prahova) | 522 | 543 | 555 |
| Păulești (Prahova) | 403 | 513 | 529 |
| Odoreu (Satu Mare) | 325 | 331 | 334 |
| Cristian (Sibiu) | 322 | 310 | 314 |
| Șelimbăr (Sibiu) | 488 | 812 | 841 |
| Bucovăț (Timiș) | 115 | 216 | 229 |
| Dumbrăvița (Timiș) | 1.151 | 2.208 | 2.256 |
| Ghiroda (Timiș) | 208 | 420 | 424 |
| Giarmata (Timiș) | 475 | 643 | 664 |
| Giroc (Timiș) | 1.116 | 1.853 | 1.906 |
| Moșnița Nouă (Timiș) | 609 | 1.074 | 1.110 |
| Parța (Timiș) | 184 | 247 | 250 |
| Remetea Mare (Timiș) | 173 | 204 | 218 |
| Sânandrei (Timiș) | 436 | 534 | 542 |
| Săcălaz (Timiș) | 563 | 679 | 718 |
| Șag (Timiș) | 224 | 339 | 349 |
