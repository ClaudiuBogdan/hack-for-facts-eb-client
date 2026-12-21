# Comune cu aceeași populație

Am selectat toate cele 2.862 de comune conform SIRUTA 2021 și am verificat că se regăsesc în lista comunelor folosită de studiu. Pentru fiecare cod am citit totalul din RPL 1.22 și am verificat numele și totalul în foaia 1.03.2 înainte de a însuma coloanele C–E. Corespondența rândurilor și efectivele pe vârste. Valorile de la 0 la 14 ani sunt incomplete în patru comune cu celule protejate. Niciuna nu apare între comunele cu populație identică.
> [lista comunelor folosită de studiu](releases/v5/communes.csv)
> [Corespondența rândurilor și efectivele pe vârste](demography/census2021.csv)

1. Am grupat comunele după numărul exact de rezidenți. Pentru 546 de valori există cel puțin două comune. În aceste grupuri intră 1.227 de comune.
2. Am comparat toate perechile din fiecare grup, o singură dată pe pereche. Un grup de trei comune dă trei perechi. Din 849 de comparații, în 408 numărul mai mare de copii este cel puțin 1,25 ori cel mic. În 179 diferența atinge 50%, iar în 45 efectivul este cel puțin dublu. Aceste categorii se suprapun.
3. Am repetat testul doar pentru totalurile întâlnite de exact două ori. Fiecare comună apare cel mult o dată. Rămân 207 din 438 de perechi la pragul de 25%, comparativ cu 408 din 849 la prima numărătoare.

Pragul de 25% este exploratoriu. Alegerea perechilor este limitată la comune cu efective identice, de la 601 până la 7.579 de rezidenți în acest set. Nu spunem că 48% din comune au nevoi școlare diferite. Nici numărul de copii sub 15 ani nu echivalează cu elevii înscriși.
> [Funcția same_size din verificarea locală](editorial/lectura-2026/verificare.py)
