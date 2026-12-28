# ELITE TRAIN
Numer wersji: tylko `version.js`.

- `app.js` – trenażer, pulsometr, GPX, mapa, jazda, wykres
- `flow.js` – ekran główny, lista i podgląd tras, wznawianie
- `ride.js` – czas, duch, podjazdy
- `rides.js` – zapis treningów, historia, menu podczas jazdy
- `summary.js` – podsumowanie i FIT; `image.js` – obrazek PNG
- `settings.js` – waga, kopia bazy; `theme.js` – motywy i tło

- `hud.js` – główny panel jazdy i śledzenie mapy; `maplayers.js` – mapa/satelita
- `extend.js` – koniec trasy, rekordy podjazdów; `generator.js` – generator tras
- `activity.js` – bieganie, trening siłowy; `devices.js` – pamięć i status urządzeń
- `vendor/` – biblioteka map (Leaflet), dzięki niej apka startuje bez sieci

Skrypty są zwykłe (nie moduły), więc kolejność w `index.html` ma znaczenie.
Po zmianach: `python3 tests/smoke.py`.

## Tryb demo (test na komputerze, bez trenażera)
`tests/DEMO.html` otwiera aplikację z symulowanym Direto XR-T i pulsometrem (`tests/demo.js`).
Potrzebny jest serwer, plik otwarty z dysku nie wystarczy:

    python3 -m http.server 8000
    # potem: http://localhost:8000/tests/DEMO.html

**Uwaga:** demo pod tym samym adresem co aplikacja korzysta z tej samej bazy i ustawień.
Jazdy demo trafiają do historii (także jako rekordy i duch). Testuj na komputerze
albo w osobnym profilu przeglądarki, nie na telefonie z prawdziwą historią.


## Mapa jazdy
Główny widok jazdy korzysta z MapLibre GL JS (ładowany z CDN) i kafli OpenStreetMap. Przycisk „Perspektywa” przełącza pochylenie kamery, a podczas śledzenia kamera obraca się zgodnie z kierunkiem trasy GPX. Ręczne przesunięcie lub obrót mapy czasowo wyłącza śledzenie; przycisk „Śledzenie” przywraca je.
