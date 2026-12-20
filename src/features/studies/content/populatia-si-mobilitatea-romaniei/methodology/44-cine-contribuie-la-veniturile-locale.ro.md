# Cine contribuie la veniturile locale?

În 2025, din fiecare zece lei încasați de comune din impozitul pe clădiri, aproximativ șapte veneau de la persoane juridice. În majoritatea comunelor, contribuția mai mare a venit însă de la persoanele fizice. Dintre cele 2.854 de comune care au înregistrat încasări pozitive la ambele categorii, doar în 927 persoanele juridice au plătit mai mult decât persoanele fizice. Câteva încasări mari pot schimba totalul țării.
> [Execuțiile bugetare pe categorii de plătitori](economy-budget/building-taxes.csv)

Ambele categorii de impozit pe clădiri adunate reprezintă puțin peste 3% din totalul încasărilor acestor comune. Pentru a aprecia cât poate susține o comunitate din propriile resurse trebuie văzute și celelalte venituri, transferurile pe care le primește, obligațiile pe care le are și oamenii pe care îi deservește.

### Cum comparăm două comune de mărime apropiată?

Pentru 2023–2025 folosim plățile și încasările anuale din execuțiile bugetare. Pentru fiecare an luăm media populației cu domiciliul la cele două date de 1 ianuarie care îl încadrează. Exprimăm fiecare sumă în lei din 2025, înmulțind cu 160,06 și împărțind la indicele mediu anual armonizat al prețurilor de consum pentru România (Eurostat, CP00, INX_A_AVG), respectiv 141,64, 149,91 și 160,06. Împărțim suma celor trei valori ajustate la suma populațiilor anuale. Indicele de consum nu urmărește în mod specific prețul lucrărilor de construcții.
> [source](FXB.history)
> [source](POP107D)
> [source](HICP)
> [Calcul pe localități](catalog/investigations/fiscal-capacity/uat.csv)

Dintre cele 2.272 de comune cu media populației de cel puțin 1.000 și sub 5.000, ordonăm comunele din fiecare județ crescător după populație, apoi după codul SIRUTA. Formăm o pereche dacă a doua are cel mult 105% din populația primei. Altfel trecem peste prima și repetăm. Avem 1.041 de perechi fără repetări și 190 de comune fără pereche. Selecția nu ține seama de venituri. Nu presupune că două comune sunt identice ca suprafață sau nevoi.
> [Perechi și diferențe](catalog/investigations/fiscal-capacity/pairs.csv)

Baza restrânsă cuprinde clădirile (07.01), terenurile (07.02), mijloacele de transport (16.02) și cota defalcată din impozitul pe venit (04.01). Adăugăm separat echilibrarea din impozitul pe venit (04.04) și din TVA (11.06). Pentru fiecare pereche împărțim valoarea mai mare pe persoană la cea mai mică înainte de rotunjire. Din 199 de perechi cu raport de cel puțin doi rămân 21 peste prag sau la prag și apar alte două. În 239 din toate cele 1.041 de perechi se inversează ordinea. Raportul scade în 902, iar diferența absolută în lei scade în 660. O diferență mai mică în procente poate însemna totuși o diferență mai mare în lei.
> [Calcul și definiții](catalog/investigations/fiscal-capacity/README.md)
> [Schimbarea ordinii](catalog/investigations/fiscal-capacity/order.csv)

În cele 199 de perechi scădem din încasările pe persoană ale comunei cu baza mai mare pe cele ale celeilalte. Dintre cele trei contribuții, cea mai mare provine în 144 de cazuri din cota 04.01, în 30 din taxele pe clădirile persoanelor juridice și în 25 din restul taxelor selectate. Comparăm separat numărul mediu de salariați din 2024, în persoane, fără împărțire la populație. Comuna cu baza mai mare are mai mulți salariați în 183 de cazuri.
> [source](FOM104D)
> [Componentele pe perechi](catalog/investigations/fiscal-capacity/pairs.csv)

Dacă refacem selecția și calculul pe persoană cu rezidenții din 2021, găsim 188 de perechi la cel puțin dublu înainte de echilibrare și 19 după, din 1.052. Cu veniturile definite mai larg pe perechile inițiale sunt 215, respectiv 41. Varianta extinsă include capitolele bugetare 03, 05, 07, 12, 15, 16, 18, 21, 22, 30, 31, 33, 34, 35, 36 și cota 04.01, fără valorificarea bunurilor de la 39.
> [source](R21)
> [Variante de calcul](catalog/investigations/fiscal-capacity/sensitivity.csv)

Separat, în câte din cele 2.862 de comune acoperă încasările personalul, bunurile și serviciile (titlurile 10 și 20) în fiecare dintre cei trei ani? Cu baza restrânsă găsim 48, iar cu echilibrare 193. Cu definiția extinsă găsim 128, iar cu echilibrare 669. Acest test privește doar două categorii de plăți. Pentru simulările Funky Citizens folosim definiția autorilor.
> [Acoperirea pe ani](catalog/investigations/fiscal-capacity/coverage.csv)
> [Simularea Funky Citizens](?v=metoda#ce-înseamnă-acoperirea-cheltuielilor)
