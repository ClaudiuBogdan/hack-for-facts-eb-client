# Teritorii și mutări

### Cum am delimitat teritoriile metropolitane?

Pentru a compara populația de la un an la altul, folosim aceeași listă de localități pentru toți anii, inclusiv pentru cei dinaintea adoptării Legii nr. 246/2022. Astfel, o schimbare a limitelor teritoriului nu poate explica o creștere sau o scădere a populației în calculele noastre.

Dacă o localitate apare pe listele a două centre, o includem în analiza fiecărui teritoriu. În totalurile naționale o numărăm o singură dată. Dacă unul dintre cele 100 de centre apare și pe lista altui centru, îl numărăm la centre. În împrejurimi rămân 1.155 de comune, orașe și municipii, dintre care 1.074 sunt comune.

Am verificat listele din anexa 1 a legii în Monitorul Oficial nr. 745 din 25 iulie 2022, paginile 7–21, și în forma consolidată. Dosarul legii cuprinde verificarea fiecărui rând și diferențele de denumire. Prezența pe o listă nu ne spune dacă localitatea face parte dintr-o asociație metropolitană sau dacă locuitorii ei folosesc serviciile din centru.
> [Monitorul Oficial nr. 745 din 25 iulie 2022](https://monitoruloficial.ro/Monitorul-Oficial--PI--745--2022.html)
> [forma consolidată folosită](https://legislatie.just.ro/Public/DetaliiDocument/305509)
> [dosarul legii](law-audit/README.md)

### Cum citim harta localităților din jurul fiecărui oraș?

Pentru fiecare centru am comparat populația după domiciliu la 1 ianuarie 2021 și la 1 ianuarie 2026 în fiecare localitate din jur. Am scăzut valoarea inițială din cea finală. Numărăm separat localitățile cu diferențe pozitive, negative și nule. Centrul propriu nu intră în calcul. În 44 dintre cele 67 de teritorii cu scădere și în 32 dintre cele 33 cu creștere găsim ambele sensuri. Este suficientă o diferență de o persoană. Aceste variații nu măsoară mutările dinspre centru.
> [source](LAW)
> [source](POP107D)
> [Diferențele pe localități](istorie/metro-uat/apartenente.csv)
> [Totalurile pe teritorii](istorie/metro-uat/zone.csv)

Cinci centre apar și în împrejurimile altui oraș. Este cazul municipiilor Sighetu Marmației, Codlea, Turda, Orșova și Caransebeș. Dacă le scoatem și de pe listele vecinilor, găsim localități cu evoluții opuse în 43 dintre cele 66 de teritorii cu împrejurimi în scădere și în 33 dintre cele 34 cu împrejurimi în creștere.
> [source](LAW)
> [source](POP107D)
> [Verificarea fără alte centre](istorie/metro-uat/sensibilitate.csv)
> [Calculul pe localități](istorie/metro-uat/apartenente.csv)

Pentru 35 de centre am identificat după codul SIRUTA localitățile din ambele delimitări, păstrând listele fixe. Am folosit corespondențele Eurostat din 2021 pentru oraș și zona funcțională. Pentru celelalte 65 de centre afișăm numai lista din lege. La Ploiești, toate cele șapte localități din zona funcțională din afara centrului apar și în lege. La Timișoara, cele trei din zona funcțională sunt Giroc, Dumbrăvița și Ghiroda. Contururile desenate pe hartă sunt orientative. Apartenența provine din liste.
> [source](LAW)
> [source](FUA)
> [Eurostat, CITY–LAU 2021](https://ec.europa.eu/eurostat/documents/345175/501971/CITY-LAU-2021.xlsx)
> [Limite administrative ANCPI prin geo-spatial.org, OGL-ROU 1.0](https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_polygon.parquet)
> [Calculul reproductibil](istorie/metro_uat.py)
> [Cum comparăm locuințele cu populația](?v=metoda#locuințe-și-muncă)

### Ce parte din populația țării locuia în aceste teritorii?

La recensământul din 2021, România avea 19.053.815 rezidenți. Folosim acest total pentru toate cele trei comparații.

- În cele mai mari 20 de orașe locuiau 5.067.392 de persoane.
- Cu cele 440 de comune, orașe și municipii din jur, totalul ajunge la 7.874.815 (41,33%).
- În toate cele 100 de teritorii, cu centrele și împrejurimile lor, locuiau 13.032.593 de persoane (68,40%).

Când întrebăm ce parte din populația comunelor locuia într-un teritoriu metropolitan, împărțim cei 4.237.797 de rezidenți ai comunelor din aceste teritorii la cei 9.114.713 rezidenți ai tuturor comunelor din țară. Rezultatul este 46,49%.
> [source](R21)
> [source](LAW)
> [Tabelul ponderilor](metro100/shares.csv)
> [Populația din afara teritoriilor](outside/groups.csv)
> [Populația fiecărei localități](releases/v1/uat.csv)

### Unde a crescut populația după domiciliu?

Pentru comparația 16 din 20 și 17 din 80, ordonăm cele 319 orașe și municipii după populația rezidentă la recensământul din 2021 din tabelul național. Identificăm primele 20 prin codul SIRUTA al centrului în tabelul celor 100 de teritorii. Pentru fiecare grup numărăm teritoriile cu `outer_growth_2021_26` strict pozitiv, adică mai multe domicilii în împrejurimi la 1 ianuarie 2026 decât la 1 ianuarie 2021. Dăm fiecărui centru aceeași greutate. Diferența dintre efective nu indică originea persoanelor. Cele 80 de centre rămase nu cuprind toate orașele mai mici din țară.
> [source](R21)
> [source](POP107D)
> [Clasamentul după populația rezidentă](population-shares/rank-size.csv)
> [Comparația celor 100 de teritorii](expansion/100/areas.csv)

Pentru fiecare teritoriu calculăm ce parte din populația după domiciliu revine împrejurimilor. Împărțim numărul persoanelor cu domiciliul în împrejurimi la totalul din centru și împrejurimi, la 1 ianuarie 2021 și la 1 ianuarie 2026.

- În 33 de teritorii au crescut atât numărul persoanelor cu domiciliul în împrejurimi, cât și ponderea lor.
- În 62 de teritorii a crescut doar ponderea. De exemplu, la Slatina, municipiul a pierdut 5.027 de persoane, iar împrejurimile 1.747. Ponderea împrejurimilor a urcat de la 44,8% la 45,7%.
- În celelalte cinci au scăzut atât numărul, cât și ponderea.

În 66 de teritorii, atât centrul, cât și împrejurimile au pierdut populație după domiciliu. Comparăm variațiile procentuale, înainte de rotunjire. În 62 centrul a scăzut mai repede. În celelalte patru au scăzut mai repede împrejurimile municipiilor Bistrița, Alba Iulia, Tecuci și Huși.
> [Variația în centru și în împrejurimi](expansion/100/areas.csv)
> [source](POP107D)

În toate cele 33 de teritorii în care împrejurimile au câștigat populație după domiciliu, centrul a pierdut. În nouă, creșterea din jur a depășit pierderea centrului. În celelalte 24, totalul a scăzut. Al zecelea teritoriu care a crescut în ansamblu a fost cel al municipiului Câmpulung Moldovenesc. Centrul a câștigat 1.080 de persoane, iar împrejurimile au pierdut 477. În total, zece teritorii au crescut și 90 au scăzut.
> [source](POP107D)
> [source](LAW)
> [Schimbările din fiecare teritoriu](expansion/100/areas.csv)

La nivel național, în cele 1.155 de localități din împrejurimi erau cu 193.910 mai multe persoane cu domiciliul înregistrat la începutul lui 2026 decât la începutul lui 2021. Ilfovul (+81.675), împrejurimile Timișoarei (+38.760) și cele ale Iașiului (+29.501) însumează 149.936. Raportăm suma la creșterea netă, care include și scăderile din alte locuri. Obținem 77,32%.
> [source](POP107D)
> [Datele fiecărui centru](expansion/100/areas.csv)
> [Totalurile fără dublă numărare](expansion/100/totals.csv)

### De ce verificăm separat domiciliul și locuințele?

Între 1 ianuarie 2021 și 1 ianuarie 2026, două comune din jurul municipiului Vaslui, Bogdana și Ferești, au înregistrat împreună o creștere de 4.122 de persoane după domiciliu, aproximativ 70% din creșterea de 5.862 din cele 24 de localități analizate. În aceleași două comune, numărul locuințelor a crescut în total cu 18 între sfârșitul lui 2021 și sfârșitul lui 2025. Perioadele diferă. Aceste date nu ne spun câte persoane s-au mutat efectiv acolo.
> [source](POP107D)
> [source](H7.stock)
> [Populația și locuințele pe localități](registration/uat.csv)

Am verificat cât se schimbă rezultatul dacă excludem localitățile în care populația după domiciliu este mult mai mare decât cea recenzată în 2021. La pragul de 150% (populația după domiciliu în ianuarie 2026 împărțită la populația rezidentă la recensământul din 2021), în jurul municipiului Vaslui rămân 21 de localități, cu o creștere de 1.687 de persoane. La 140% rămân 18, cu o scădere de 1.221. La nivel național, numărul teritoriilor în care cresc împrejurimile trece de la 33 la 32 în acest ultim test. Sunt praguri de verificare, nu o corectare a cifrelor INS. Comparația folosește ani diferiți. Aceste praguri pot exclude și localități în care numărul rezidenților a crescut rapid. Ele nu identifică înregistrări nelegitime.
> [tabelul național](releases/v1/uat.csv)
> [tabelul celor 100 de teritorii](expansion/100/areas.csv)
> [source](R21)
> [source](POP107D)
> [source](LOC101B)
> [source](LAW)
> [Rezultate la praguri diferite](registration/sensitivity.csv)
> [Populația și locuințele pe localități](registration/uat.csv)

### Cum se leagă mutările între orașe și comune de bilanțul fiecărei comune?

În 2025, INS a înregistrat 124.161 de schimbări de domiciliu din orașe spre comune și 84.316 în sens invers. Diferența este de 39.845. Seria POP311A nu identifică localitățile de plecare și de destinație.

Pentru a calcula bilanțul fiecărei comune, din totalul stabilirilor de domiciliu scădem sosirile din străinătate, iar din totalul plecărilor scădem emigrările definitive. Scădem apoi plecările interne din sosirile interne. O mutare între două comune apare în ambele evidențe și se anulează în totalul național al comunelor.

Pentru cele 1.074 de comune din teritoriile metropolitane rezultă un câștig net de 43.045. Pentru celelalte 1.788 rezultă o pierdere netă de 3.200. Împreună obținem aceeași diferență de 39.845. Nu putem atribui toate sosirile în comunele metropolitane orașelor din apropiere. Pentru 2025 folosim datele disponibile la data ediției. Nu am putut confirma dacă sunt definitive.
> [source](POP311A)
> [INS, TEMPO POP307A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP307A&lang=ro&page=tempo3)
> [INS, TEMPO POP310E](http://statistici.insse.ro/tempoins/index.jsp?ind=POP310E&lang=ro&page=tempo3)
> [INS, TEMPO POP308A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP308A&lang=ro&page=tempo3)
> [INS, TEMPO POP309E](http://statistici.insse.ro/tempoins/index.jsp?ind=POP309E&lang=ro&page=tempo3)
> [Calculul pe localități](round1/METHOD.md)
> [Bilanțul pe categorii de localități](national/distribution.csv)
> [Verificarea anuală](national/movement-checks.csv)

### Cum numărăm sosirile și plecările dintr-un teritoriu metropolitan?

Pentru fiecare localitate și fiecare an din 2021 până în 2025 calculăm separat cele două direcții. Din stabilirile de domiciliu (POP307A) scădem stabilirile din străinătate (POP310E). Din plecările cu domiciliul (POP308A) scădem emigrările definitive (POP309E). Diferența dintre sosirile și plecările interne este soldul intern. Pe hartă, plusul indică mai multe sosiri, iar minusul, mai multe plecări.
> [source](POP307A)
> [source](POP310E)
> [source](POP308A)
> [source](POP309E)
> [Înregistrările locale](current/uat-movements.csv)
> [Componenta internațională](national/international-registrations.csv)

Am verificat ambele direcții pentru fiecare județ și pentru București. Din 420 de comparații, 418 coincid. Excepția este Bucureștiul în 2021. Seria locală dă, după scăderea componentei externe, 116.337 de sosiri și 102.127 de plecări. Pentru acest singur caz folosim direct seriile interne ale Capitalei, 51.383 de sosiri și 48.411 plecări, adică un sold de +2.972. Nu cunoaștem cauza discrepanței. Cu această alegere, totalurile naționale din ambele direcții coincid în fiecare an cu POP311A.
> [source](POP301B)
> [source](POP302B)
> [source](POP311A)
> [Diferențele pentru București](national/conflicts.csv)
> [Verificarea anuală](national/movement-checks.csv)

Adunăm soldurile celor cinci ani pentru centru și pentru localitățile din jur. În 76 de teritorii, împrejurimile au un sold pozitiv. În 62 dintre acestea, centrul pierde mai mult decât câștigă împrejurimile. În restul de 14, teritoriul are un sold pozitiv. În celelalte 24 de teritorii, atât împrejurimile, cât și zona în ansamblu au sold negativ.
> [Harta și tabelul celor 100 de teritorii](?v=vizual#sold)
> [Calculul pe teritorii](expansion/100/areas.csv)
> [Componența teritoriilor](metro100/membership.csv)

### Câte mutări au trecut granița acestor teritorii?

În cele 1.255 de localități, numărate o singură dată, însumăm 1.565.642 de sosiri și 1.540.364 de plecări interne. Aici intră și mutările între localitățile grupului, inclusiv între sectoarele Capitalei. Aceste mutări se anulează în diferență. Aflăm astfel cu cât au depășit intrările ieșirile (+25.278). Pentru a număra separat trecerile în fiecare sens, am avea nevoie de localitatea de plecare și de cea de destinație pentru aceeași mutare. O persoană își poate schimba domiciliul de mai multe ori.
> [Metodă și verificări](round4/METHODS.md)
> [Totaluri fără suprapuneri](expansion/100/totals.csv)

Cele 100 de centre au împreună un sold de −263.800, iar cele 1.155 de localități din jur, de +289.078. Putem împărți același total și altfel. Bucureștiul (−17.782) și Ilfovul (+79.460) au împreună +61.678. Pentru celelalte 99 de teritorii, fără dubluri, rămân 25.278 − 61.678 = −36.400. Nu adunăm rândurile hărții, fiindcă unele localități apar pe mai multe liste.
> [Verificare pe județe](national/counties.csv)
> [Totaluri pe grupuri](expansion/100/totals.csv)
> [Datele fiecărei localități](releases/v1/uat.csv)

Separat, în aceleași localități și în aceiași cinci ani, înregistrările de domiciliu dinspre străinătate au fost 132.983, iar cele spre străinătate, 193.598. Soldul extern al domiciliilor a fost −60.615. Adăugat celui intern, rezultă −35.337. Aceste serii privesc domiciliul cetățenilor români și includ stabiliri legate de dobândirea cetățeniei. Migrația internațională pe termen lung se măsoară după reședința obișnuită.
> [source](POP310E)
> [source](POP309E)
> [Date anuale](registration/annual.csv)
> [Definiții și limite](registration/METHOD.md)

### Cum comparăm mutările din cinci ani cu populația la două date?

Pentru fiecare teritoriu adunăm diferențele anuale dintre sosirile și plecările din interiorul țării din 2021 până în 2025, separat pentru centru și pentru restul listei. În 44 dintre cele 76 de teritorii cu sold pozitiv în împrejurimi, populația după domiciliu a împrejurimilor a scăzut. Dacă ne uităm și la direcția schimbărilor din centru, în 73 dintre cele 76 de teritorii centrul pierde prin mutări interne, iar împrejurimile câștigă. Dintre cele mai mari 20 de orașe, 19 se încadrează în acest tipar. În 42 dintre cele 73 de teritorii, populația după domiciliu a împrejurimilor a scăzut între 1 ianuarie 2021 și 1 ianuarie 2026. În celelalte 31 a crescut. Nu atribuim diferența unui singur factor.

Pentru teritoriile întregi comparăm soldul intern cumulat cu variația populației după domiciliu la aceleași două date. Dintre cele 14 cu sold pozitiv, opt au crescut și șase au scăzut. Dintre cele 86 cu sold negativ, două au crescut și 84 au scăzut. Datele nu leagă o plecare din centru de o sosire în împrejurimi.
> [source](POP107D)
> [Rezultatele celor 100 de comparații](expansion/100/areas.csv)
> [componența fiecărui teritoriu](metro100/membership.csv)
> [totalurile locale](releases/v1/uat.csv)
> [Recalculare pe localități](editorial/lectura-2026/verificare.py)

### Ce se schimbă dacă folosim delimitarea Eurostat?

Pentru 35 de centre comparăm numărul persoanelor cu domiciliul în împrejurimi la 1 ianuarie 2021 și la 1 ianuarie 2026. Excludem orașul central din ambele delimitări. În 12 cazuri, numărul a scăzut dacă folosim lista din lege și a crescut dacă folosim zona urbană funcțională Eurostat (FUA–LAU 2021). Dacă restrângem lista din lege la prima coroană și păstrăm Ilfovul pentru București, doar în două cazuri cele două delimitări mai dau rezultate de sens opus.
> [source](POP107D)
> [Eurostat FUA–LAU 2021](https://ec.europa.eu/eurostat/documents/345175/501971/FUA-LAU-2021.xlsx)
> [Calculul pentru cele 35 de centre](verification/perimeters.csv)

În ambele delimitări, 18 grupuri cresc și cinci scad. În toate cele 12 cazuri cu rezultate opuse, scăderea apare pe lista legală. Am repetat comparația folosind prima coroană și Ilfovul. Rămân Târgu Jiu (−555 față de +177) și Tulcea (−377 față de +182). La Slatina, prima coroană include Slătioara, singura comună din jur prezentă și în zona funcțională. Variația din Slătioara este deja inclusă în cea a primei coroane. Diferența de +93 − 196 = −103 reprezintă celelalte șase localități.
> [Listele pe centre și coduri SIRUTA](expansion/35/members.csv)
> [INS, populația după domiciliu](https://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3)
> [Metodologia Eurostat](https://ec.europa.eu/eurostat/web/cities/methodology)

### De ce apar două grupuri de câte 62 de teritorii?

În primul calcul comparăm populația după domiciliu la 1 ianuarie 2021 și la 1 ianuarie 2026. Selectăm teritoriile în care împrejurimile au pierdut oameni, dar ponderea lor în totalul format din centru și împrejurimi a crescut. Obținem 62 de teritorii din 100.

În al doilea calcul însumăm sosirile minus plecările prin schimbări de domiciliu în România pentru anii 2021–2025. Păstrăm teritoriile în care împrejurimile au un sold pozitiv, iar centrul și împrejurimile împreună au un sold negativ. Obținem 62 dintre cele 76 de teritorii cu un câștig în împrejurimi.

Când comparăm cele două liste după codul SIRUTA al centrului, găsim 40 de teritorii comune. Pentru verificare folosim rândurile core și outer, efectivele întregi domicile_2021 și domicile_2026 și soldul net_2021_25. Comparăm ponderile înainte de rotunjire. În cele șase teritorii cu sold intern pozitiv și mai puține domicilii la final, diferența poate include nașteri, decese și mutări internaționale. Nu putem izola cauza numai din aceste două măsuri.
> [source](POP107D)
> [source](LAW)
> [Efectivele și soldurile pentru fiecare centru și împrejurimile lui](expansion/100/profiles.csv)
> [Rezultatele pe teritorii](expansion/100/areas.csv)
