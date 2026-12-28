# ELITE TRAIN

## Muzyka i menu jazdy

Menu główne ma dwie kolumny w pionie i trzy w poziomie. Podczas jazdy przycisk **Menu** otwiera pełny ekran. Trening trwa do naciśnięcia pauzy. W pionie odtwarzacz jest nad opcjami, w poziomie po lewej.

Wybierz **Wybierz folder**, potwierdź udostępnienie i włącz odtwarzanie. Wczytanie folderu zastępuje listę. Przycisk **Dodaj pliki** pozwala też korzystać z przeglądarek bez obsługi folderów. Lista uwzględnia podfoldery. Po ostatnim utworze odtwarzacz wraca do pierwszego. Pliki nie są wysyłane do serwera ani dodawane do kopii bazy. Po ponownym załadowaniu strony trzeba wybrać je jeszcze raz. Obsługiwane formaty zależą od przeglądarki.

Zamknięcie menu nie przerywa muzyki. Powrót do menu głównego lub zakończenie treningu wstrzymuje odtwarzanie.

## Rower / ERG

- **ERG · waty** ustawia docelową moc. Przyciski − i + zmieniają ją zwykle o 5 W.
- **Opór** wybiera poziom z zakresu zgłaszanego przez urządzenie. To poziom trenażera, nie wartość procentowa.
- **Importuj FIT** odczytuje rowerowy FIT Workout z odcinkami czasowymi, celami mocy w watach lub procentach FTP oraz blokami ze stałą liczbą powtórzeń. Dla przedziału stosowany jest środek zaokrąglony do kroku urządzenia. Przed uruchomieniem planu względnego ustaw FTP. Program odrzuca m.in. pliki aktywności, cele określone jedynie numerem strefy, kroki otwarte i dystansowe. Limit wynosi 2 MB, 2000 etapów i 24 godziny. Po zakończeniu planu można kontynuować ręcznie lub zapisać trening.
- Do testu w symulatorze wybierz **Rower / ERG → Plany ERG → Importuj FIT** i otwórz plik `Demo-ERG.fit` z głównego katalogu paczki. To trzy odcinki po 20 sekund z celami 100, 150 i 90 W.

Po osiągnięciu mety GPX widok mapy zastępuje rower. Można rozpocząć kolejne okrążenie, kontynuować z regulacją ręczną lub zakończyć jazdę. Koła obracają się według prędkości, korby według kadencji. W przypadku braku obsługi bezpośredniej regulacji oporu po trasie można regulować symulowane nachylenie. Część bez trasy nie tworzy fikcyjnych współrzędnych GPS.

Tryby wymagają odpowiednich funkcji FTMS, odczytu zakresu i uzyskania sterowania. Przy pauzie w trybie stacjonarnym aplikacja żąda minimalnego obciążenia. Po utracie połączenia nie może potwierdzić jego zmiany. Testy wykonano na symulatorze i z podstawionymi odpowiedziami BLE. Przed użyciem na sprzęcie sprawdź reakcję urządzenia na małe obciążenie i pauzę.

## Plany ERG

W **Rower / ERG → Plany ERG** wybierz **+ Nowy plan** lub **Importuj FIT**. Import zapisuje plan w przeglądarce. Taka sama nazwa i identyczne etapy oznaczają jeden wpis. Możesz edytować plan lub utworzyć kopię. W edytorze wpisz czas jako min:ss lub liczbę sekund. Dla każdego odcinka wybierz waty lub procent FTP. Aby powtórzyć serię, wskaż pierwszy i ostatni etap oraz liczbę dodatkowych kopii.

Pod wykresem mocy widać cały plan. Szerokość odcinka oznacza czas, wysokość wskazuje zadaną moc, a kolor odpowiada strefie wyliczonej z FTP. Biały znacznik pokazuje aktualną pozycję. Pauza zatrzymuje przesuwanie znacznika. Zmiana FTP przed kolejnym uruchomieniem przelicza cele procentowe.

Demo i aplikacja mają osobne biblioteki. Przed zmianą przeglądarki, przeniesieniem pliku demo lub wyczyszczeniem danych wykonaj kopię przez **Ustawienia → Eksportuj bazę (JSON)**. Kopia zawiera też plany ERG.

## Spalone kalorie

Wynik jest szacunkiem. Dla jazdy aplikacja sumuje moc pomnożoną przez czas aktywnej jazdy i przyjmuje sprawność 23,9%. Brak pomiaru mocy oznacza brak wyniku. Dla biegu obliczenia wykorzystują masę ciała i dystans (1 kcal/kg/km), a dla treningu siłowego masę i czas (3,5 kcal/kg/h). Uzupełnij wagę w ustawieniach.

## Demo w Firefoksie

1. Otwórz z dysku plik `tests/demo.html`. Możesz skopiować sam ten plik do innego katalogu. Zawiera aplikację, symulator Direto XR-T, pulsometr, MapLibre oraz kod workera. Nie wymaga serwera, instalacji zależności ani zmiany zabezpieczeń przeglądarki.
2. Wybierz **Rower → Dodaj z GPX** i wskaż własny plik lub dołączony do paczki `Demo.gpx` z syntetycznym profilem o długości 2 km.
3. Wybierz miejsce rozpoczęcia jazdy na mapie lub suwakiem i kliknij **JEDŹ**. Pauza i zakończenie treningu są w menu jazdy.

Do testu bez sieci w ustawieniach wyłącz **Pobieraj tło mapy z internetu** i korzystaj z GPX z wysokościami. Swobodna jazda wymaga dostępu do sieci także w demo.

Dane demo mają oddzielne bazy i ustawienia. Przeniesienie pliku albo zmiana profilu przeglądarki mogą zmienić dostęp do wcześniejszej historii. Kopię danych zapiszesz przez **Ustawienia → Eksportuj bazę (JSON)**.

## Wersja z trenażerem

Aplikacja startuje z `index.html`. Do obsługi urządzeń użyj przeglądarki z Web Bluetooth i hostingu HTTPS. Test na komputerze można wykonać z katalogu aplikacji.

    python3 -m http.server 8000 --bind 127.0.0.1

Otwórz [aplikację](http://127.0.0.1:8000/) lub [demo](http://127.0.0.1:8000/tests/demo.html). Przy wdrożeniu zastąp katalog kompletną nową paczką i sprawdź wersję w stopce. Numer wersji jest w `version.js`. Nie trzeba usuwać historii. Kod PWA i biblioteka map są przechowywane lokalnie po zainstalowaniu service workera. Nowe kafle mapy i zdjęcia satelitarne wymagają połączenia.

## Swobodna jazda online

1. Na ekranie głównym wybierz **Swobodna jazda**. Zaznacz punkt na mapie lub użyj **Moja pozycja**. W demo włącz pobieranie tła mapy, jeśli było wyłączone.
2. Naciśnij **Znajdź drogi**. Start jest dopasowywany do dostępnego odcinka w promieniu 250 m. Z listy wybierz kierunek i naciśnij **JEDŹ**.
3. Do 100 m przed skrzyżowaniem pojawiają się dostępne kierunki. Zielony przycisk oznacza wybrany wariant. Do skrzyżowania można zmienić decyzję. Domyślnie rower jedzie możliwie prosto, przy podobnych kątach preferuje kontynuację tej samej drogi. Na końcu ślepej uliczki automatycznie zawraca.
4. Wybierz **Menu → Zakończ trening**. Pokonana część trasy jest zapisywana lokalnie w **Rower** tak jak importowany GPX. Przycisk **Pobierz GPX** w podsumowaniu lub podglądzie trasy pozwala zapisać osobny plik. Sama pauza pozostawia trening do wznowienia.

Wykrycie braku internetu wyłącza kafelek i wstrzymuje bieżącą jazdę. Po powrocie sieci wybierz w menu **Start / wznów**. Jeżeli dane dalszej drogi nie są jeszcze gotowe, zaczekaj na pobranie i wznów ponownie. Niedostępność usług, ich limity lub blokada żądań z pliku lokalnego mogą uniemożliwić jazdę nawet przy aktywnym połączeniu. W przypadku blokady lokalnego pliku skorzystaj z wersji przez HTTP na localhost lub HTTPS.

`roads.js` odczytuje sieć dróg © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) z Overpass API w promieniu 1,5 km, a `roam.js` doczytuje kolejne obszary i wysokości z Open-Meteo. Usługi otrzymują odpowiednio współrzędne okolicy oraz punktów profilu. Dane o wysokości są przybliżone. To symulator do jazdy na trenażerze. Obsługuje podstawowe ograniczenia kierunkowe i zakazy skrętów przez pojedynczy węzeł. Może pomijać złożone ograniczenia, czasowe zamknięcia i przeszkody. Ronda są obsługiwane jako kolejne rozwidlenia.

## Wybór kierunku

W podglądzie trasy wybierz **Od początku** lub **Od końca**. Po zmianie kierunku suwak wraca do zera, a znacznik pokazuje nowy start. Możesz jeszcze wskazać inny punkt na mapie albo suwakiem. Profil, przewyższenie, nachylenie, podjazdy i porównania z wcześniejszymi jazdami odpowiadają wybranemu kierunkowi. Oryginalny zapis trasy pozostaje bez zmian. Po ponownym otwarciu z listy aplikacja znów proponuje oryginalny kierunek.

## Mapa i jazda

- `maplayers.js` obsługuje podgląd, wybór startu, jazdę i podsumowanie. Mapa uliczna pochodzi z OpenStreetMap, zdjęcia satelitarne z Esri. W podsumowaniu kolor przejechanego śladu odpowiada strefie mocy.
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
    python3 tests/studio.py
    python3 tests/targets.py
    python3 tests/plans.py
    python3 tests/roads.py

Test firefox.py wymaga sesji graficznej z WebGL 2. Otwiera demo z dysku i sprawdza m.in. wybór startu, jazdę, śledzenie i podsumowanie. Test roads.py wykorzystuje kontrolowane odpowiedzi sieciowe. Obejmuje skrzyżowania, zawracanie, przejście offline, wznowienie, zapis GPX i doczytywanie sieci dróg. Testy nie potwierdzają działania na fizycznym trenażerze ani dostępności zewnętrznych usług.
