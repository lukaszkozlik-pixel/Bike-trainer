# ELITE TRAIN PWA — prototyp 0.1

## Co zawiera
- Import GPX (track/route/waypoint points)
- Analizę dystansu i wysokości
- Uzupełnianie wysokości przez Open-Meteo Elevation, jeśli GPX ich nie ma
- Profil wysokości i schematyczny podgląd przebiegu trasy
- Eksperymentalne połączenie Web Bluetooth z usługą FTMS
- Odczyt Indoor Bike Data i próbę sterowania nachyleniem FTMS
- PWA / Service Worker

## Uruchomienie
Web Bluetooth wymaga bezpiecznego kontekstu: HTTPS albo localhost. Nie uruchamiaj przez zwykły `file://`.

Najprościej:
1. Wgraj zawartość katalogu na hosting obsługujący HTTPS.
2. Otwórz adres w Chrome na Androidzie.
3. Wybierz „Dodaj do ekranu głównego”.
4. Wczytaj plik GPX.
5. Naciśnij „Połącz Direto”.

Możesz też uruchomić lokalny serwer developerski na komputerze i wejść z telefonu przez adres HTTPS (lub testować localhost bezpośrednio na tym samym urządzeniu).

## Ważne ograniczenia prototypu
- To pierwszy prototyp, nie zweryfikowany jeszcze na fizycznym Direto XR-T.
- Web Bluetooth działa w Chrome na Androidzie; nie działa jednakowo we wszystkich przeglądarkach.
- Sterowanie FTMS wymaga poprawnej sekwencji odpowiedzi Control Point. Prototyp wysyła Request Control i Set Target Inclination, ale przed treningiem trzeba potwierdzić odpowiedzi protokołu i zakresy obsługiwane przez konkretny firmware.
- Nie zostawiaj roweru bez nadzoru. Pierwsze testy sterowania wykonuj na niskiej trudności i przy gotowości do przerwania treningu.
- Wysokości z Open-Meteo wymagają internetu podczas pierwszego przygotowania trasy. Zapisanie ich offline i pełna mapa uliczna są kolejnym krokiem.
- Podgląd mapy w wersji 0.1 jest schematyczny, bez podkładu mapowego.
- Pozycja na trasie jest liczona z prędkości raportowanej przez trenażer. Należy ją później skalibrować z dystansem GPX.
- Wersja 0.1 nie gwarantuje sterowania po zgaszeniu ekranu ani w tle. Podczas jazdy pozostaw Chrome aktywny i ekran włączony.

## Następny etap
1. Sprawdzić połączenie i odczyt danych z Direto XR-T.
2. Odczytać odpowiedzi FTMS i potwierdzić sterowanie nachyleniem.
3. Dodać mapę uliczną (np. Leaflet + OpenStreetMap).
4. Zapisywać gotowe trasy i wysokości w IndexedDB.
5. Dopracować synchronizację pozycji i profil nachylenia.
