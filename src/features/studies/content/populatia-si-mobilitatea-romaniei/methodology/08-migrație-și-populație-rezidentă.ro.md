# Migrație și populație rezidentă

### Cum s-a schimbat populația în patru ani?

Pentru fiecare an calendaristic am comparat populația rezidentă la 1 ianuarie cu cea de la 1 ianuarie din anul următor. Folosim reședința obișnuită. La nivel național mutările interne se compensează. La nivel local ele contează.
> [source](POP105A)
> [INS, definiții, calcul și revizuiri](https://insse.ro/cms/files/statistici/comunicate/com_anuale/populatie/Precizari_metodologice_poprezidenta_1ian2026.pdf)

| An | Născuți-vii | Decese | Sosiri în țară | Plecări din țară |
|---|---:|---:|---:|---:|
| 2022 | 182.890 | 273.382 | 293.024 | 202.311 |
| 2023 | 160.459 | 244.474 | 324.091 | 239.244 |
| 2024 | 143.637 | 244.575 | 286.538 | 215.191 |
| 2025 | 134.238 | 238.316 | 307.592 | 205.343 |
| Total | 621.224 | 1.000.747 | 1.211.245 | 862.089 |

Am însumat valorile publicate pe localități pentru nașteri și decese. Pentru migrația internațională am însumat județele și Bucureștiul o singură dată, fără regiuni și macroregiuni. Sunt fluxuri anuale de lungă durată. Aceeași persoană poate să apară în mai mulți ani. INS include în estimări și cetățeni ucraineni cu protecție temporară. Nu îi adăugăm separat.
> [source](POP201K)
> [source](POP206J)
> [source](POP321C)
> [source](POP320C)
> [Seria migrației, 2015–2025](migration/national.csv)

| An | Nașteri minus decese | Sosiri minus plecări | Variația rezidenților | Rest |
|---|---:|---:|---:|---:|
| 2022 | −90.492 | +90.713 | +12.130 | +11.909 |
| 2023 | −84.015 | +84.847 | +13.062 | +12.230 |
| 2024 | −100.938 | +71.347 | −25.139 | +4.452 |
| 2025 | −104.078 | +102.249 | −1.829 | 0 |
| Total | −379.523 | +349.156 | −1.776 | +28.591 |

Soldul migrației acoperă 349.156 / 379.523 = 92,00% din scăderea naturală. Împreună, cele două solduri dau −30.367. Populația rezidentă a trecut de la 19.043.098 la 19.041.322. Ultima coloană arată ce rămâne după ce scădem ambele solduri din variația populației. Diferența de 28.591 între serii nu poate fi atribuită unor imigranți suplimentari.

Eurostat publică și un sold care include ajustarea statistică. Îl calculează scăzând sporul natural din variația populației. Pentru România, ajustarea include și nașteri și decese declarate târziu. Pentru 2022–2025, seria Eurostat dă +377.715 cu ajustare și −379.491 spor natural. Rezultatul este tot −1.776. Diferența de 32 la sporul natural provine din valorile pentru 2023. Am păstrat în ambele tabele seriile INS verificate la 13 decembrie 2026. Estimările populației la începutul anilor 2025 și 2026 se pot revizui.
> [Eurostat, bilanț demografic, demo_gind](https://ec.europa.eu/eurostat/databrowser/view/demo_gind/default/table?lang=ro)
> [Eurostat, definiția soldului cu ajustare](https://ec.europa.eu/eurostat/cache/metadata/EN/demo_gind_esms.htm)
> [Eurostat, România, secțiunea 11.1](https://ec.europa.eu/eurostat/cache/metadata/en/demo_gind_esmspop_ro.htm)
> [INS, revizuirea nașterilor](https://api-ins.gov2.ro/api/datasets/POP201K)
> [INS, revizuirea deceselor](https://api-ins.gov2.ro/api/datasets/POP206J)

### Cetățenie și domiciliu

Pentru 2024, diferența dintre sosirile și plecările înregistrate de Eurostat dă un sold de +2.195 pentru cetățeni români, +69.155 pentru cetățeni străini, −2 pentru apatrizi și −1 pentru cetățenie necunoscută. Am separat apatrizii din categoria care îi include. Totalul este +71.347. Nu extrapolăm această împărțire la 2025. Pentru 1 ianuarie 2026, POP107D însumează 21.646.220 de persoane cu domiciliu în România în cele 3.181 de unități. POP105A indică 19.041.322 de rezidenți. Diferența de 2.604.898 de persoane nu este o estimare a diasporei.
<br />
Între 2024 și 2025, numărul sosirilor în România a crescut cu 21.054. Pentru copiii sub 15 ani, numărul a urcat de la 22.458 la 38.174. Diferența de 15.716 reprezintă 74,65% din creșterea sosirilor la toate vârstele. Comparația privește sosirile, înainte de a scădea plecările.
> [Eurostat, sosiri](https://ec.europa.eu/eurostat/databrowser/view/migr_imm1ctz/default/table?lang=en)
> [plecări](https://ec.europa.eu/eurostat/databrowser/view/migr_emi1ctz/default/table?lang=en)
> [Surse, tratamentul protecției temporare și limite](migration/arrival-audit/README.md)
> [source](BALANCE)
> [Eurostat, migr_imm1ctz](https://ec.europa.eu/eurostat/databrowser/view/migr_imm1ctz/default/table?lang=ro)
> [migr_emi1ctz](https://ec.europa.eu/eurostat/databrowser/view/migr_emi1ctz/default/table?lang=ro)
> [source](POP107D)
> [source](POP105A)
> [Controlul totalurilor după domiciliu](registration/controls.csv)
> [Anexa INS, imigrația în 2025 pe vârste](https://insse.ro/cms/sites/default/files/com_presa/anexa_date/poprez_ian2026r.xls)
> [Controlul pe vârste și cetățenie](migration/arrival-audit/verify.py)

### Unde se concentrează diferența dintre domiciliu și reședință?

Folosim datele cele mai apropiate de recensământ disponibile pentru toate UAT-urile. Din populația după domiciliu la 1 ianuarie 2022 (22.028.486) scădem rezidenții de la 1 decembrie 2021 (19.053.815). Cele două evidențe diferă prin definiție și prin data de referință. Păstrăm semnul diferenței în fiecare localitate. Nu adunăm valori absolute.

În cele 100 de municipii centrale diferența a fost de 2.136.313. Raportată la diferența națională de 2.974.671, ea reprezintă 71,82%. Raportată la cei 7.779.780 de rezidenți ai municipiilor, reprezintă 27,46%. În cele 1.074 de comune metropolitane calculul corespunzător este 163.908 / 4.237.797 = 3,87%. Fiecare UAT apare o singură dată. Aceste calcule nu identifică persoane și nu măsoară migrația dintr-o lună.
> [source](POP107D)
> [source](R21)
> [source](LAW)
> [Coloanele dom_jan22_minus_res21 și resident_2021](catalog/investigations/technical-demography/resident_vs_domicile_gap.csv)
