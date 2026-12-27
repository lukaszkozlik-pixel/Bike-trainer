# ELITE TRAIN — wersja testowa 0.3.1

## Nowości v0.3.1
- Tryb pełnoekranowy / ekran treningowy: mapa, panel danych na żywo i profil wysokości na dole.
- Panel na mapie pokazuje prędkość, kadencję, moc i tętno.
- Śledzenie pozycji nie centruje mapy przy każdym pakiecie BLE; przesuwa mapę dopiero, gdy znacznik zbliża się do krawędzi bezpiecznego obszaru.
- Ręczne przeciągnięcie mapy wyłącza śledzenie; przycisk pozwala wrócić do pozycji.
- Osobne parowanie pulsometru BLE przez standardowy Heart Rate Service (0x180D), charakterystyka Heart Rate Measurement (0x2A37).
- Jeżeli trenażer udostępnia tętno w Indoor Bike Data, aplikacja również je odczytuje; zewnętrzny pulsometr ma pierwszeństwo.
- Zachowane sterowanie symulacją FTMS i wybór trybu na podstawie możliwości urządzenia.

## Uruchomienie
1. Rozpakuj ZIP na serwer HTTPS i zastąp poprzednie pliki.
2. Otwórz w Chrome na Androidzie.
3. Połącz Direto XR-T, wczytaj trasę GPX.
4. Opcjonalnie wybierz „Połącz pulsometr” i wskaż czujnik BLE.
5. Naciśnij „Pełny ekran”, a następnie „Start”.

## Uwagi
- Web Bluetooth wymaga HTTPS i obsługującej go przeglądarki.
- Pulsometr musi udostępniać Bluetooth LE Heart Rate Service (0x180D). Czujniki wyłącznie ANT+ nie będą widoczne.
- Pełny ekran i działanie BLE przy zablokowanym ekranie zależą od możliwości Chrome/Androida; aplikacja nie gwarantuje sterowania w tle.
- Nie wykonano testu na fizycznym czujniku pulsu ani na telefonie użytkownika.

## Wersja
0.3.1 — ekran treningowy i pulsometr BLE.


### v0.3.1
- Wykres wysokości jest jawnie utrzymany na dole ekranu pełnoekranowego i dopasowuje wysokość rysowania do rzeczywistego rozmiaru canvas.
- Tętno jest pobierane wyłącznie z dedykowanego czujnika BLE Heart Rate Service; dane tętna z trenażera są ignorowane.
- Dodano widoczny status połączenia pulsometru oraz nazwę wykrytego urządzenia. W oknie Bluetooth wybierz HW9 11304, jeśli jest dostępny.
