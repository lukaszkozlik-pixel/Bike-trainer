# ELITE TRAIN
Numer wersji: tylko `version.js`.

- `app.js` – trenażer, pulsometr, GPX, mapa, jazda, wykres
- `flow.js` – ekran główny, lista i podgląd tras, wznawianie
- `ride.js` – czas, duch, podjazdy
- `rides.js` – zapis treningów, historia, menu podczas jazdy
- `summary.js` – podsumowanie i FIT; `image.js` – obrazek PNG
- `settings.js` – waga, kopia bazy; `theme.js` – motywy i tło

Skrypty są zwykłe (nie moduły), więc kolejność w `index.html` ma znaczenie.
Po zmianach: `python3 tests/smoke.py`.
