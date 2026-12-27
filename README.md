# ELITE TRAIN — wersja 0.2

PWA do treningu na trenażerze Elite Direto XR-T na podstawie tras GPX.

## Co nowego w 0.2
- Mapa 2D Leaflet + kafelki OpenStreetMap i przebieg GPX.
- Znacznik pozycji aktualizowany na podstawie prędkości raportowanej przez trenażer.
- Profil wysokości z kursorem aktualnej pozycji i odczytem dystansu.
- Nachylenie liczone z interpolowanej wysokości w oknie dystansu, a nie z przypadkowej liczby punktów.
- Suwak wyprzedzenia reakcji oporu (0–60 m).
- Zapis i odczyt tras w IndexedDB.
- Poprawione dekodowanie flag FTMS Indoor Bike Data.
- Oczekiwanie na potwierdzenie FTMS Control Point dla Request Control i Set Target Inclination.
- Brak symulacji, jeśli aplikacja nie ma kompletnych danych wysokości.

## Uruchomienie
1. Rozpakuj ZIP na serwerze HTTPS (Web Bluetooth nie działa na zwykłym HTTP poza localhost).
2. Otwórz aplikację w Chrome na Androidzie.
3. Wczytaj GPX. Jeśli brakuje wysokości, aplikacja spróbuje pobrać je z Open-Meteo.
4. Połącz Direto XR-T i zaakceptuj dostęp Bluetooth.
5. Użyj Start trasy.

Mapa i brakujące dane wysokości wymagają internetu. Zapisane trasy pozostają w lokalnej bazie IndexedDB.

## Ważne ograniczenia / testy
- Pozycja na trasie jest estymowana z prędkości raportowanej przez trenażer; poślizg, przerwy w raportowaniu i różnice kalibracji mogą powodować dryf. To nie jest GPS ani pomiar koła.
- Sterowanie używa FTMS Set Target Inclination (opcode 0x03). Zakres i zachowanie oporu zależą od firmware oraz implementacji FTMS w danym trenażerze. Przetestuj ostrożnie, bez polegania na tej aplikacji jako certyfikowanym urządzeniu treningowym.
- Sterowanie może nie być utrzymane po wygaszeniu ekranu lub przejściu Chrome w tło. Podczas jazdy trzymaj aplikację na pierwszym planie i ekran aktywny.
- OpenStreetMap standard tile service ma zasady użycia i limity; nie należy masowo pobierać kafelków.
- Jeśli Leaflet lub mapa się nie załadują, sprawdź połączenie internetowe. Sam profil GPX pozostaje niezależny od mapy.

## Wersja
0.2 — etap mapy i synchronizacji pozycji. Nie zmieniaj numeru wersji w aplikacji bez równoczesnej zmiany cache service workera.
\n\n### Śledzenie mapy (v0.2.1)\nPodczas jazdy mapa automatycznie podąża za znacznikiem pozycji. Ręczne przeciągnięcie mapy wyłącza śledzenie; przycisk „Wróć do pozycji” ponownie centruje mapę i włącza śledzenie.\n

### v0.2.2 – poprawka sterowania FTMS
- Poprawiono skalowanie Set Target Inclination: jednostka FTMS to 0,1% (mnożnik 10), a nie 0,01% (mnożnik 100).
- Wartość jest kodowana jako signed 16-bit little-endian.
- Aplikacja odczytuje Supported Inclination Range (FTMS 0x2AD5), jeśli trenażer ją udostępnia, i ogranicza polecenia do tego zakresu. Gdy zakres nie jest dostępny, pozostaje ograniczenie aplikacji od -10% do +20%.
- Zachowano poprawkę śledzenia mapy z v0.2.1.
