# ELITE TRAIN — wersja testowa 0.2.3

## Poprawki FTMS v0.2.3
- Odczyt Fitness Machine Feature (0x2ACC) i Target Setting Features przed wysłaniem komendy.
- Wybór komendy zależnie od deklaracji trenażera: Indoor Bike Simulation Parameters (0x11) lub Set Target Inclination (0x03).
- Dla 0x11 nachylenie jest kodowane w jednostkach 0,01%; dla 0x03 w jednostkach 0,1%.
- Dla 0x03 odczyt i zastosowanie min/max oraz kroku regulacji z Supported Inclination Range.
- Brak automatycznego sterowania, jeśli urządzenie nie zadeklaruje odpowiedniej możliwości.
- Zapis Control Point wykorzystuje write-with-response, jeśli przeglądarka udostępnia tę metodę.
- Zachowano mapę z automatycznym śledzeniem, import GPX i zapis tras.

## Uruchomienie
1. Rozpakuj ZIP na serwer HTTPS.
2. Otwórz aplikację w Chrome na Androidzie.
3. Połącz Direto XR-T, a następnie wczytaj trasę GPX.
4. Po połączeniu aplikacja pokaże rozpoznany tryb sterowania FTMS.
5. Uruchom trasę tylko wtedy, gdy status pokazuje rozpoznaną komendę symulacji.

## Ważne
Nie udało się przetestować tej wersji na fizycznym trenażerze. Zachowanie zależy od deklaracji FTMS i firmware urządzenia. Jeśli trenażer nie deklaruje ani Indoor Bike Simulation Parameters, ani Inclination Target Setting, aplikacja celowo nie rozpocznie sterowania.

## Wersja
0.2.3 — poprawka wyboru komendy sterowania FTMS.
