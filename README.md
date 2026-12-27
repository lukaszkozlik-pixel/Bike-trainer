# ELITE TRAIN — wersja 0.5.1

## Nowości v0.5.1 — instalacja PWA
- Dodano ikony aplikacji PNG 192×192 i 512×512 oraz wariant maskable 512×512.
- Manifest zawiera teraz `start_url`, `scope`, nazwę, tryb standalone i komplet ikon wymaganych do instalacji.
- Dodano ikonę przeglądarkową i Apple touch icon.
- Przebudowano Service Workera: jawny cache zasobów aplikacji, bezpieczniejsza instalacja bez cache'owania adresu katalogu (który na części hostingów przekierowuje), obsługa offline dla ekranu aplikacji, aktualizacja cache i przejęcie otwartych kart.
- Nowy cache `elite-train-v040` usuwa poprzednie cache ELITE TRAIN przy aktywacji.

## Zachowane funkcje
- Sterowanie Elite Direto XR-T przez FTMS — mechanizm z działającej wersji 0.2.3.
- Trasa GPX, mapa i profil wysokości.
- Ekran pełnoekranowy i śledzenie pozycji.
- Tętno wyłącznie z dedykowanego pulsometru BLE Heart Rate Service; odczyt tętna z trenażera jest ignorowany.

## Instalacja / aktualizacja
1. Wgraj **całą zawartość** folderu `elite-train-pwa` na hosting HTTPS, do tego samego katalogu co poprzednia wersja. Nie mieszaj plików z różnych wersji.
2. Otwórz adres aplikacji w Chrome na Androidzie i odśwież stronę.
3. Jeśli poprzedni Service Worker nadal trzyma starą wersję: Chrome → Ustawienia witryny → Pamięć → Wyczyść dane, a następnie ponownie otwórz stronę. To jednorazowe czyszczenie usuwa również lokalnie zapisane trasy, więc najpierw upewnij się, że nie potrzebujesz ich kopii.
4. W menu Chrome wybierz „Zainstaluj aplikację” lub „Dodaj do ekranu głównego” — nazwa opcji zależy od wersji Chrome.

## Ważne
- Instalacja PWA wymaga HTTPS (wyjątkiem jest localhost).
- Service Worker i manifest muszą być serwowane z tego samego originu co aplikacja; hosting powinien zwracać poprawny plik dla `sw.js` i `manifest.webmanifest`, bez blokowania ich przez reguły dostępu.
- Zewnętrzne biblioteki Leaflet i kafelki mapy nadal wymagają internetu.
- Web Bluetooth wymaga Chrome na Androidzie i HTTPS.
- Nie wykonano testu instalacji na urządzeniu użytkownika — po wdrożeniu sprawdź opcję instalacji w menu Chrome.

## Wersja
0.5.1 — naprawa instalacji PWA, Service Worker i ikony aplikacji.


## v0.5.1 — wykres mocy i tętna
- Wykres na żywo z dwiema niezależnymi skalami: moc (W) i tętno (bpm).
- Wspólna oś czasu; widok przewija się automatycznie i pokazuje ostatnie 5 minut.
- Historia pomiarów pozostaje zachowana podczas pauzy i wznowienia; „Od początku” czyści wykres.
- Tętno jest pobierane wyłącznie z dedykowanego pulsometru BLE (Heart Rate Service).
