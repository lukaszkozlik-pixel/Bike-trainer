# ELITE TRAIN

## Demo w Firefoksie

1. Otwórz z dysku plik `tests/demo.html`. Możesz skopiować sam ten plik do innego katalogu. Zawiera aplikację, symulator Direto XR-T, pulsometr, MapLibre oraz kod workera. Nie wymaga serwera, instalacji zależności ani zmiany zabezpieczeń przeglądarki.
2. Wybierz **Rower → Generuj trasę → Test lokalny**. Ustaw pętlę lub odcinek i dystans od 2 do 100 km. Możesz zostawić domyślny punkt startu.
3. Kliknij **Generuj**, wybierz miejsce rozpoczęcia jazdy na mapie lub suwakiem i kliknij **JEDŹ**. Polecenia pauzy i zakończenia znajdziesz w **Menu**.

Generator lokalny tworzy ślad i profil wysokości do testów. Ślad może przecinać budynki, pola i zbiorniki wodne. Do jazdy po rzeczywistej drodze wczytaj plik GPX lub w generatorze wybierz **Drogi • openrouteservice**. Ta opcja wymaga internetu, własnego klucza API i dostępu do serwisu z przeglądarki. Demo nie zapisuje klucza. Jeśli usługa odrzuca żądania z pliku, użyj wersji przez HTTP na localhost lub przez HTTPS.

Przy pracy bez sieci w **Ustawieniach** wyłącz **Pobieraj tło mapy z internetu**. Wówczas lokalny generator i jazda działają ze śladem na jednolitym tle. GPX powinien zawierać wysokości. Przy większych brakach aplikacja próbuje pobrać dane z Open-Meteo. MapLibre wymaga WebGL 2. Jeśli jest niedostępny, można testować trening bez mapy.

Dane demo mają oddzielne bazy i ustawienia. Przeniesienie pliku albo zmiana profilu przeglądarki mogą zmienić dostęp do wcześniejszej historii. Kopię danych zapiszesz przez **Ustawienia → Eksportuj bazę (JSON)**.

## Wersja z trenażerem

Aplikacja startuje z `index.html`. Do obsługi urządzeń użyj przeglądarki z Web Bluetooth i hostingu HTTPS. Test na komputerze można wykonać z katalogu aplikacji.

    python3 -m http.server 8000 --bind 127.0.0.1

Otwórz [aplikację](http://127.0.0.1:8000/) lub [demo](http://127.0.0.1:8000/tests/demo.html). Przy wdrożeniu zastąp katalog kompletną nową paczką i sprawdź wersję w stopce. Numer wersji jest w `version.js`. Nie trzeba usuwać historii. Kod PWA i biblioteka map są przechowywane lokalnie po zainstalowaniu service workera. Nowe kafle mapy i zdjęcia satelitarne wymagają połączenia.

## Wybór kierunku

W podglądzie trasy wybierz **Od początku** lub **Od końca**. Po zmianie kierunku suwak wraca do zera, a znacznik pokazuje nowy start. Możesz jeszcze wskazać inny punkt na mapie albo suwakiem. Profil, przewyższenie, nachylenie, podjazdy i porównania z wcześniejszymi jazdami odpowiadają wybranemu kierunkowi. Oryginalny zapis trasy pozostaje bez zmian. Po ponownym otwarciu z listy aplikacja znów proponuje oryginalny kierunek.

## Mapa i jazda

- `maplayers.js` obsługuje podgląd, generator, jazdę i podsumowanie. Mapa uliczna pochodzi z OpenStreetMap, zdjęcia satelitarne z Esri. W podsumowaniu kolor przejechanego śladu odpowiada strefie mocy.
- `bike.js` zawiera ustawienia kamery i rysowanie roweru. Wartości `RIDE_PITCH` i `SIDE_ANGLE` wyznaczają pochylenie i kąt widoku z boku. Po przełączeniu na **Widok 2D** kierunek pokazuje strzałka.
- Przesunięcie lub obrót mapy przerywa śledzenie. Podczas jazdy kamera wraca po 15 sekundach albo po kliknięciu **Wróć do pozycji**.
- `app.js` obsługuje urządzenia, GPX, jazdę i wykresy. `flow.js`, `ride.js`, `rides.js`, `hud.js` i `extend.js` obsługują nawigację, zapis, ducha i podjazdy. Eksport jest w `summary.js` i `image.js`.

## Aktualizacja kodu

Skrypty ładowane są w kolejności z `index.html`. Po zmianie aplikacji, symulatora lub bibliotek odbuduj demo z katalogu projektu. Wymaga Node.js i esbuild wyłącznie na etapie budowania.

    npm install --no-save --package-lock=false esbuild@0.28.2
    node tests/build.mjs

Skrypt tworzy `maplibre/local.js` z dostarczonych modułów MapLibre GL JS 6.23.1 oraz samodzielny `tests/demo.html`. Oba pliki są już przygotowane w paczce. Pliki Three.js pozostawiono w katalogu bibliotek. Aplikacja ich nie ładuje.

## Testy

    python3 -m pip install playwright
    python3 -m playwright install chromium firefox
    python3 tests/firefox.py
    python3 tests/smoke.py
    python3 tests/online.py

Test Firefoksa wymaga sesji graficznej z WebGL 2. Otwiera demo z dysku i sprawdza między innymi generowanie bez zapytań do sieci, wybór startu na mapie, jazdę, śledzenie i podsumowanie. Testy Chromium sprawdzają import GPX, wznowienie, eksport, pamięć PWA i reakcję generatora na symulowane odpowiedzi API. Testy nie potwierdzają działania na fizycznym trenażerze ani dostępności zewnętrznych usług.
