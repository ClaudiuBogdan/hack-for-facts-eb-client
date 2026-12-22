# Generații

INS, POP105A pentru vârste, sexe și medii de rezidență. La fiecare 1 ianuarie am însumat vârstele de la 0 la 14 ani, ambele sexe. Seria nu urmărește aceiași copii. Datele calculate și verificările pe județe permit refacerea sumei. Împărțim numărul persoanelor de cel puțin 65 de ani la numărul copiilor sub 15 ani și înmulțim cu 100. În ianuarie 2026 avem 3.903.242 de rezidenți de cel puțin 65 de ani și 2.871.139 de copii sub 15 ani (135,95 la 100). În iulie 2026, după domiciliu, efectivele sunt 4.097.710 și 2.944.126 (139,18 la 100). În seria de la 1 iulie, folosim POP112A până în 1991 și POP108B din 1992, cu schimbarea metodologiei INS.
> [INS, POP105A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP105A&lang=ro&page=tempo3)
> [Datele calculate](demography/residents.csv)
> [verificările pe județe](demography/METHOD.md)
> [INS, TEMPO POP108B](http://statistici.insse.ro/tempoins/index.jsp?ind=POP108B&lang=ro&page=tempo3)
> [INS, TEMPO POP112A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP112A&lang=ro&page=tempo3)

Numărul copiilor sub 15 ani după mediul de reședință

| 1 ianuarie | Urban | Rural | Rural minus urban |
|---|---:|---:|---:|
| 2022 | 1.569.722 | 1.520.026 | −49.696 |
| 2023 | 1.567.929 | 1.520.414 | −47.515 |
| 2024 | 1.533.358 | 1.501.996 | −31.362 |
| 2025, provizoriu | 1.470.363 | 1.470.623 | +260 |
| 2026, provizoriu | 1.429.850 | 1.441.289 | +11.439 |

Diferența din 2025 este foarte mică și poate fi sensibilă la revizuiri. În 2022–2026, schimbările pentru 0–14, 15–64 și 65+ sunt −218.609, +19.875 și +196.958. Suma lor este −1.776. Singurele județe cu mai mulți copii decât persoane de cel puțin 65 de ani în 2026 sunt Iași, Ilfov și Suceava.

### Câți copii sunt în fiecare grupă?

Am însumat vârstele împlinite la 1 ianuarie, pentru ambele sexe, din urban și rural, în cele 41 de județe și în București. Am verificat rezultatul pe macroregiuni și, unde a fost posibil, pe grupe de cinci ani. Fiecare rând se citește separat. Copiii sub cinci ani sunt cuprinși și în grupele sub 15 și sub 17 ani.
> [INS, POP105A, vârste simple](https://api-ins.gov2.ro/api/datasets/POP105A_judete_varste)
> [INS, POP105A, grupe de vârstă](https://api-ins.gov2.ro/api/datasets/POP105A_judete_grupe)

| Vârsta | 2022 | 2026, provizoriu | Variație |
|---|---:|---:|---:|
| 0–4 ani | 972.747 | 806.302 | −17,11% |
| 5–9 ani | 1.023.525 | 1.032.983 | +0,92% |
| 10–14 ani | 1.093.476 | 1.031.854 | −5,64% |
| 0–14 ani | 3.089.748 | 2.871.139 | −7,08% |
| 0–16 ani | 3.526.701 | 3.315.615 | −5,99% |

### Ce înseamnă „puțin peste trei sferturi”?

Cele două procente răspund la întrebări diferite. Între 1 ianuarie 2022 și 1 ianuarie 2026, numărul copiilor sub cinci ani a scăzut cu 166.445 (972.747 − 806.302). Raportată la numărul copiilor sub cinci ani din 2022, scăderea a fost de 17,11%.

Cât reprezintă această diferență din scăderea totală a numărului de copii sub 15 ani? În această grupă mai largă erau cu 218.609 copii mai puțini (3.089.748 − 2.871.139). Calculul este 166.445 ÷ 218.609 × 100 = 76,14%. Folosim scăderea netă, care ține cont și de creșterea numărului de copii de 5–9 ani. Pentru pragul de 17 ani, scăderea a fost de 211.086 de copii (5,99%).
> [source](POP105A)

### Cum se schimbă generațiile?

În patru ani, un copil de 11 ani împlinește 15 ani. El iese din grupa copiilor sub 15 ani chiar dacă locuiește în continuare în același loc. Pentru a înțelege cum s-a schimbat numărul copiilor din această grupă, am comparat două estimări INS pentru România.

La 1 ianuarie 2022, în România trăiau 888.102 copii de 11–14 ani. Patru ani mai târziu, toți ar fi avut cel puțin 15 ani. La 1 ianuarie 2026, cele patru generații noi, de la 0 la 3 ani, numărau 622.697 de copii. Diferența dintre cele două grupuri este de 265.405 copii în minus.

Ce s-a întâmplat cu generațiile care apar în ambele estimări? În 2022 erau 2.201.646 de copii de 0–10 ani. În 2026, la vârstele corespunzătoare de 4–14 ani, erau 2.248.442. Creșterea de 46.796 a compensat o parte din diferență. Așa ajungem la scăderea netă de 218.609 copii (265.405 − 46.796).

Comparăm efectivele generațiilor la două date, fără să urmărim fiecare copil în parte. Migrația, decesele și revizuirile estimărilor pot modifica aceste efective. Din același motiv, numărul copiilor de 0–3 ani la începutul lui 2026 poate diferi de totalul nașterilor din cei patru ani.
> [INS, POP105A, vârste simple](https://api-ins.gov2.ro/api/datasets/POP105A_judete_varste)

### Cât din scădere se vede la primul copil?

INS numără copiii născuți vii, în ordinea nașterii lor pentru fiecare mamă. Primul copil al mamei poate fi al doilea pentru partenerul ei. Din 2014, seria POP201J cuprinde nașterile înregistrate la starea civilă în România pentru mame cu reședința obișnuită în țară. Am însumat toate vârstele mamei, inclusiv sub 15 ani și de la 50 de ani în sus. Am verificat totalurile în POP201K.
> [source](POP201J)
> [source](POP201K)

| Născuți-vii după reședința mamei | 2022 | 2025, provizoriu | Diferență |
|---|---:|---:|---:|
| Primul copil | 95.422 | 65.103 | −30.319 |
| Al doilea copil | 55.109 | 40.735 | −14.374 |
| Al treilea copil sau următorii | 32.359 | 28.400 | −3.959 |
| Toți copiii | 182.890 | 134.238 | −48.652 |

Împărțim scăderea la primul copil la scăderea totală dintre cei doi ani. Obținem 30.319 ÷ 48.652 × 100 = 62,32%. Separat, față de propriul nivel din 2022, numărul primilor născuți a scăzut cu 31,77%. Pentru mamele sub 30 de ani a coborât de la 61.299 la 42.124, iar pentru cele de 30 de ani și peste, de la 34.123 la 22.979.

În Eurostat, seria demo_fordagec pentru România, toate vârstele, rangul 1, coincide cu INS în 2022 și 2024. În 2023 apar 79.913 față de 80.163 la INS. La verificare, seria europeană se oprea în 2024. Pentru comparația 2022–2025 folosim exclusiv INS.
> [Eurostat, născuți-vii după vârsta mamei și rang](https://ec.europa.eu/eurostat/databrowser/view/demo_fordagec/default/table?lang=ro)

### Cum a evoluat vârsta la prima naștere?

Folosim în POP201M vârsta medie a mamei la prima naștere, separat de media pentru toate nașterile. Urban și rural se referă la reședință, indiferent unde se află maternitatea. Media națională este cea publicată de INS. Fiecare medie descrie un alt grup de mame.
> [source](POP201M)
> [INS, definiția și acoperirea seriei POP201M](https://api-ins.gov2.ro/api/datasets/POP201M)

| An | România, ani | Urban, ani | Rural, ani |
|---|---:|---:|---:|
| 2014 | 26,8 | 28,3 | 24,3 |
| 2019 | 27,7 | 29,2 | 25,4 |
| 2020 | 27,8 | 29,3 | 25,6 |
| 2021 | 27,7 | 29,3 | 25,4 |
| 2022 | 27,6 | 29,2 | 25,4 |
| 2023 | 27,5 | 29,1 | 25,4 |
| 2024 | 27,6 | 29,4 | 25,5 |
| 2025, provizoriu | 27,7 | 29,5 | 25,6 |

În 2025, diferența dintre mediile urbană și rurală era de 3,9 ani. Media țării a crescut cu 0,9 ani între 2014 și 2025 și cu 0,1 ani între 2022 și 2025. Ea cuprinde doar mamele care au avut primul copil în anul respectiv. Nu ne arată câți au mai așteptat.

INS ponderează vârstele cu numărul de născuți-vii. Eurostat folosește ratele de fertilitate pe vârste, ceea ce reduce influența mărimii diferite a generațiilor. În 2024, valorile pentru România erau 27,6 ani la INS și 27,2 ani la Eurostat (estimare). Păstrăm seriile separate.
> [Eurostat, definiția mediei la primul copil](https://ec.europa.eu/eurostat/cache/metadata/en/demo_fer_esms.htm)
> [Eurostat, demo_find, AGEMOTH1](https://ec.europa.eu/eurostat/databrowser/view/demo_find/default/table?lang=ro)

### Ce aflăm din sondajele din România?

Centrul FILIA a întrebat despre experiența personală. Între 20 noiembrie 2023 și 12 ianuarie 2024, IPSOS a intervievat față în față 1.313 femei adulte din 59 de localități. La întrebarea A4, 17,4% au spus că nu au copii. Numai acest grup a primit întrebarea B1 despre motivul principal. Dintre ele, 43,2% au considerat că încă nu era momentul, 18,8% au indicat motive medicale, iar 8,3% au spus că nu și-au dorit niciodată copii. Lipsa banilor și cariera au primit fiecare câte 5,2% dintre răspunsuri. Procentele se referă la un subgrup de vârste diferite. Întrebarea nu stabilește dacă exista deja o dată planificată pentru o naștere.
> [FILIA, Grija pentru democrație, metodologie, p. 9](https://centrulfilia.ro/new/wp-content/uploads/2025/03/Grija-pentru-democratie-Interesele-Politice-ale-Femeilor-in-2024.pdf#page=10)
> [FILIA, întrebările A4 și B1, p. 101](https://centrulfilia.ro/new/wp-content/uploads/2025/03/Grija-pentru-democratie-Interesele-Politice-ale-Femeilor-in-2024.pdf#page=102)

Iulian Stănescu (ICCV) a comparat două sondaje telefonice naționale în rândul adulților, din octombrie 2014 (1.212 persoane) și noiembrie 2024 (1.200). Întrebarea deschisă privea obstacolele pe care respondenții le percep în calea celorlalți. Rezultatele preliminare indică cel mai des constrângeri materiale. Răspunsurile au fost clasificate după interviuri în 2014 și în timpul lor în 2024. Cele două cercetări, FILIA și ICCV, au întrebări și populații diferite. Niciuna nu poate stabili ce parte din scăderea nașterilor s-a datorat unei anumite cauze.
> [Iulian Stănescu, comparația 2014–2024, rezumat de conferință, p. 160](https://www.ince.md/wp-content/uploads/2026/09/EXTENDED_Programme_NIER-Conference-2026.pdf#page=161)

### Ce vedem când urmărim o generație?

O generație poate avea mai puțini copii la 30 de ani și să recupereze o parte din diferență până la 40 de ani. Estimăm câți copii s-au născut vii la fiecare 100 de femei, începând de la 15 ani și până la aniversarea indicată. O femeie poate avea mai mulți copii. Numitorul include și femeile fără copii.

| Anii nașterii femeilor | Până la 30 de ani | Până la 35 | Până la 40 | Până la 50 |
|---|---:|---:|---:|---:|
| 1960–1964 | 183 | 198 | 204 | 206 |
| 1970–1974 | 123 | 146 | 159 | 162 |
| 1980–1984 | 103 | 140 | 160 | — |

Folosim ratele anuale Eurostat pentru România la fiecare vârstă împlinită. De exemplu, o persoană născută în 1980 a avut 30 de ani o parte din 2010 și o parte din 2011. Pentru fiecare vârstă luăm media celor două rate anuale, presupunând aniversări distribuite uniform. Adunăm ratele până la vârsta dinaintea pragului și facem media simplă a celor cinci ani de naștere. Înmulțim cu 100 și rotunjim abia la final. Între 30 și 40 de ani, diferențele înainte de rotunjire sunt 56,67 și 35,20 copii la 100 de femei. Liniuța arată că seria disponibilă până în 2024 este incompletă pentru acea grupă. Eurostat marchează ratele din 2019–2024 ca estimări. Dacă ne oprim la aniversarea de 34 de ani, folosim numai date până în 2018. Între 30 și 34 de ani estimăm 31 de copii la 100 de femei pentru generațiile 1980–1984 și 20 pentru cele din 1970–1974.
> [source](FRATE)
> [Eurostat, definiții și limite](https://ec.europa.eu/eurostat/cache/metadata/en/demo_fer_esms.htm)

### De ce diferă estimarea de recensământ?

Ratele anuale se referă la populația din fiecare an. Recensământul numără copiii născuți de femeile care locuiau în România la data recenzării, inclusiv înainte de o eventuală mutare. Cele două calcule pot cuprinde persoane diferite.

La 1 decembrie 2021, INS a raportat 1.018.723 de copii născuți vii pentru 706.694 de femei de 40–44 de ani. Rezultă 144 de copii la 100 de femei. Dacă aplicăm ratele anuale pentru aceleași vârste până la data recensământului, estimăm aproximativ 165. Am împărțit fiecare vârstă pe luni de naștere în proporții egale și am ponderat rezultatele cu numărul de femei de fiecare vârstă. Această grupă de vârstă nu coincide cu vreun rând întreg din tabelul de mai sus.
> [INS, recensământ 2021, tabelele 1.12.1 și 1.12.2](https://www.recensamantromania.ro/wp-content/uploads/2023/06/Tabel-1.12_1.12.1-si-Tabel-1.12.2_actualizat.xlsx)
> [INS, populația pe sexe și vârste, tabelul 1.03.1](https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.03_1.3.1-si-1.03.2.xls)
> [source](FRATE)

Raportul de calitate arată că, pentru unele persoane, informația despre numărul copiilor a rămas indisponibilă. Tabelul public nu arată separat aceste cazuri. Nu știm în ce măsură diferența ține de răspunsurile lipsă, de migrație sau de estimările anuale. Din acest motiv, apropierea dintre valorile estimate la 40 de ani nu dovedește că două generații vor avea în final același număr de copii.
> [Raportul României la Eurostat, recensământul din 2021, completarea datelor lipsă](https://ec.europa.eu/eurostat/cache/metadata/EN/cens_21_esmscs21_ro.htm)

### De ce comparăm nașterile la aceeași vârstă?

Două generații pot avea dimensiuni diferite. De aceea, pentru a compara frecvența nașterilor, calculăm câte nașteri revin la o mie de femei de aceeași vârstă sau din aceeași grupă de vârstă. Intervalul de 15–49 de ani este o convenție statistică. Datele despre vârstă nu arată cine poate sau își dorește să aibă copii.

Am însumat născuții-vii după vârsta mamei, indiferent de rangul nașterii (POP201J). Totalurile pe ani coincid cu cele din POP201K. Pentru fiecare grupă de vârstă împărțim nașterile din an la numărul femeilor rezidente din acea grupă la 1 iulie (POP106A) și înmulțim cu 1.000. Am verificat numitorii și prin însumarea vârstelor individuale din cele opt regiuni.
> [source](POP201J)
> [source](POP201K)
> [source](POP106A)
> [INS, definiția ratelor pe vârste, POP203C](https://api-ins.gov2.ro/api/datasets/POP203C)

| Vârsta și anul | Femei | Născuți-vii | La 1.000 de femei |
|---|---:|---:|---:|
| 25–29, 2022 | 466.521 | 48.954 | 104,93 |
| 25–29, 2025 | 474.348 | 37.330 | 78,70 |
| 30–34, 2022 | 590.950 | 49.475 | 83,72 |
| 30–34, 2025 | 501.658 | 33.149 | 66,08 |

În România, numărul femeilor de 15–49 de ani a scăzut de la 4.068.321 la 4.002.515 (−1,62%). Numărul total de născuți-vii, indiferent de vârsta mamei, a scăzut de la 182.890 la 134.238 (−26,60%). În grupa de 25–29 de ani, de exemplu, erau mai multe femei în 2025, dar s-au înregistrat mai puține nașteri. Din simpla comparație a procentelor naționale nu putem stabili cât din scădere se datorează schimbării structurii pe vârste.

### Cât contează structura pe vârste la primul copil?

Pentru fiecare dintre cele șapte grupe de câte cinci ani, de la 15–19 la 45–49 de ani, am împărțit primii născuți din 2022 la numărul femeilor rezidente din grupă la 1 iulie 2022. Am înmulțit fiecare rată cu efectivul grupei din 2025 și am adunat rezultatele fără rotunjiri intermediare. Numitorul include și femeile care aveau deja copii. Calculul nu estimează probabilitatea individuală de a deveni părinte.
> [source](POP201J)
> [source](POP106A)

Pentru mamele de 15–49 de ani, INS a raportat 94.668 de primi născuți în 2022 și 64.613 în 2025, date provizorii. Cu ratele din 2022 ar fi rezultat aproximativ 93.795 în 2025. Diferența față de 2022 este de circa 873, față de scăderea observată de 30.055. Dacă folosim ratele din 2025 drept reper pentru ambii ani, diferența asociată structurii pe vârste este de circa 842. Totalurile de la începutul capitolului includ și mamele sub 15 ani și pe cele de 50 de ani și peste. Calculul nu separă amânarea de alte motive și nu surprinde modificările din interiorul fiecărei grupe.
> [source](POP201J)
> [source](POP106A)

Rata totală de fertilitate estimează câți copii ar avea, în medie, o femeie dacă la fiecare vârstă între 15 și 49 de ani s-ar păstra ratele din anul analizat. Am comparat în POP218A cele 41 de județe și Bucureștiul, separat de totalurile regionale. În toate cele 42 de cazuri valoarea din 2025 este sub cea din 2022. Ca verificare, suma ratelor pe vârste din POP203C împărțită la 1.000 a scăzut în toate cele opt regiuni. O amânare a nașterilor poate reduce temporar indicatorul. Aceste serii nu măsoară intențiile părinților și nu permit atribuirea scăderii unui anumit factor economic.
> [source](POP218A)
> [INS, POP203C](https://api-ins.gov2.ro/api/datasets/POP203C)
> [Eurostat, fertilitatea și vârsta la naștere](https://ec.europa.eu/eurostat/databrowser/view/demo_find/default/table?lang=ro)
> [OCDE, cercetări internaționale despre deciziile familiilor](https://www.oecd.org/en/publications/society-at-a-glance-2024_918d8db3-en/full-report/fertility-trends-across-the-oecd-underlying-drivers-and-the-role-for-policy_770679b8.html)

### Ce comparații putem face între generații și între localități?

Pentru 2022–2025 diferența de 30.319 de primi născuți cuprinde toate vârstele. Numai pentru grupa 15–49 de ani comparăm scăderea observată (30.055) cu cea estimată la rate constante (aproximativ 873). Diferența rămasă nu ne spune câte familii au amânat o naștere. Raportul dintre vârstnici și copii se calculează în interiorul fiecărei serii, la 1 ianuarie pentru rezidenți și la 1 iulie pentru domiciliu. Nu legăm cele două serii într-una singură.
> [source](POP201J)
> [source](POP106A)
> [source](POP105A)

La recensământ am comparat separat cele 100 de municipii centrale, celelalte 81 de orașe și municipii de pe liste, cele 138 din afara lor, comunele de pe liste și comunele din afara lor. În ultimul grup am împărțit efectivele publicate pentru vârstele de cel puțin 75 de ani la populația totală a grupului (454.250 / 4.876.916). Și dacă păstrăm numai UAT-urile cu toate grupele de vârstă disponibile, obținem tot 9,31% după rotunjire.
> [source](RU30.age)
> [source](LAW)
> [Cele cinci grupuri](catalog/investigations/technical-demography/age_structure_by_territory.csv)
> [Verificarea acoperirii](reviews/inv09-codex/age.csv)
