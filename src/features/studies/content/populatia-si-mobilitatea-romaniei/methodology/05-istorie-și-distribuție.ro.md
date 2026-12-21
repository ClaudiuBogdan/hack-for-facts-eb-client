# Istorie și distribuție

Recensămintele INS din 1948–2021, foaia TAB.1.1_RPL2021, rândurile 9, 39, 60, 62 și 115. Sumele urban și rural coincid cu totalul național la fiecare recensământ. Încadrarea administrativă, definițiile și metodele de recenzare au evoluat. Folosim totalurile publicate pentru fiecare dată. Pentru comune și orașe, INS, volumul I, tabelul 50 din 2011 și prelucrarea lui Dorin Spoaller, 2026, CC BY 4.0 sunt documentate în registrul de proveniență. Am făcut grupări și comparații suplimentare. Pentru testele rutiere excludem din evoluția 2011–2021 cazurile în care corespondența denumirii din 2011 rămâne de verificat.
> [Recensămintele INS din 1948–2021](editorial/lectura-2026/surse/Tabel-1.01.xls)
> [INS, volumul I, tabelul 50 din 2011](https://www.recensamantromania.ro/wp-content/uploads/2021/11/vol1_t50.xls)
> [prelucrarea lui Dorin Spoaller, 2026, CC BY 4.0](https://github.com/dorinspoaller/recensamant-ro-2011-2021/tree/66acf0bd5ad5ddbd89ac3cceb8a16057609e812b)
> [registrul de proveniență](sources/register.tsv)

- Prag strict sub 5.000 la recensământul 2021. Sunt 2.501 din 3.181 de unități și 6.315.299 din 19.053.815 rezidenți. După ordonarea descrescătoare a populației, primele 203 însumează 9.518.979 de oameni. Primele 204 însumează 9.529.215.
- Pragul de 2.894 este valoarea de la poziția mediană. Sub acest prag se află 1.590 de unități, cu 2.927.977 de rezidenți. Ponderea regională împarte rezidenții acestor unități la întreaga populație a regiunii. Rezultă 28,30% în Sud-Vest Oltenia și 12,37% în Nord-Est.
> [Calculele](editorial/VERIFICARI-01.md)
> [Sumele pe regiuni](small-uat/region.csv)

Cum citim distribuția. Fiecare comună, oraș sau municipiu contează o dată, indiferent de populație. Numărăm Bucureștiul o singură dată, cu toate cele șase sectoare. Ordonăm cele 3.181 de unități după populația rezidentă la recensământul din 2021. La poziția 1.591 găsim mediana. Primul și al treilea sfert al listei se încheie la marcajele Q1 și Q3. Pentru medie împărțim populația țării la numărul de unități. Orașele mari ridică media.

Înălțimea fiecărei bare arată câte unități se încadrează în interval. În tabel adunăm și locuitorii lor. Pe scara liniară, intervalele au aceeași lățime în număr de locuitori. Pe cea logaritmică, limitele succesive cresc în același raport. Astfel se văd mai bine diferențele dintre comunitățile mici. Tabelul arată limitele întregi ale fiecărui interval, ambele incluse.
> [source](R21)
> [Vezi distribuția populației](?v=vizual#distributie)

Cum am comparat populația urbană și rurală. Pentru evoluția națională păstrăm încadrarea fiecărui recensământ. Pentru comparația comunelor păstrăm lista comunelor din 2021 pentru ambele date. Băneasa explică diferența dintre cele două totaluri pentru 2011. Am inclus și cele 12 comune cu denumiri verificate suplimentar.
> [Cum am comparat populația urbană și rurală](istorie/METODA.md#cum-se-schimbă-încadrarea-localităților)
> [12 comune cu denumiri verificate suplimentar](?v=metoda#aceleași-comune-la-două-recensăminte)

### Aceleași localități, trei întrebări

Am ordonat cele 3.181 de UAT-uri după populația rezidentă la recensământul din 2021. Păstrăm neschimbate primele 204 și ultimele 1.590, inclusiv pentru salariații din 2024. Sunt două grupuri distincte, cu alte 1.387 de UAT-uri între ele. Bucureștiul intră o singură dată, cu toate sectoarele.

| Indicator | Primele 204 | Cele mai mici 1.590 | Total de referință |
| --- | ---: | ---: | ---: |
| Rezidenți în 2021 | 9.529.215 | 2.927.977 | 19.053.815 |
| Rezidenți de cel puțin 75 de ani în 2021 | 648.451 | 308.705 | 1.472.913 |
| Număr mediu de salariați în 2021 | 4.061.641 | 240.721 | 5.094.288 |
| Număr mediu de salariați în 2024 | 4.345.305 | 254.289 | 5.453.155 |

Împărțim fiecare sumă la totalul de pe același rând. Pentru grupa de cel puțin 75 de ani avem valori în 1.588 dintre cele mai mici 1.590 de UAT-uri și în 3.179 la nivel național. Excludem valorile lipsă din ambele sume. Vârsta singură nu ne spune cine are nevoie de îngrijire.
<br />
În calculul fără Capitală pentru 2024 împărțim 3.291.957 la 4.399.807. FOM104D localizează salariații după raportarea angajatorilor. Include salariații din agricultură, dar munca pe cont propriu și munca familială neremunerată nu apar ca muncă salariată. Din aceste ponderi nu deducem câți oameni fac naveta.
> [source](R21)
> [source](RU30.age)
> [source](FOM104D)
> [Comparația pe aceleași grupuri](catalog/investigations/technical-demography/same_uat_comparison.csv)
> [Verificarea sumelor](reviews/inv09-codex/fixed.csv)
