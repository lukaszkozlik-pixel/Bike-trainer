# ELITE TRAIN 3.1.3

## Kamery i płynność

Auta, kolarze i duch w widokach 3D korzystają ze wspólnej skali. Punktem odniesienia jest kamera „Blisko z tyłu”. W widoku z drona pozostaje minimalny rozmiar kolarza, aby łatwo znaleźć go na mapie.

## Ruch i oświetlenie

Auta jadą w obie strony. Przy dojeździe do kolarza samochód ocenia odstęp i przewidywany czas wyprzedzania grupy. Jeśli przeciwległy pas jest zajęty, zwalnia i czeka. Po minięciu rowerzystów wraca na swój pas. Po dużym skoku w symulacji aplikacja odtwarza ruch w nowym miejscu. To symulacja wzdłuż śladu, bez odwzorowania przepisów, skrzyżowań czy rzeczywistego ruchu drogowego.

W **Ustawieniach → Wydajność grafiki → Żywy świat** można włączyć dźwięk auta nadjeżdżającego od tyłu. Domyślnie jest wyłączony. Po zmroku reflektory aut i przednie lampki rowerów oświetlają drogę. Tylne lampki rowerów migają w różnym rytmie. Wyłącz miganie, aby świeciły stale.

## Droga i widoczność

Aplikacja łączy kolejne fragmenty łuku w jeden zakręt. Znaki ostrzegają o podjeździe lub zjeździe ze średnim nachyleniem około 5% lub większym na odcinku od 40 m. Procent jest szacowany z profilu trasy. Drobne elementy pobocza pozostają widoczne. Budynki i drzewa zasłaniające kolarza znikają. Roślinność przy drodze jest sprawdzana względem całego śladu, również w pobliżu nawrotów.

## Płynność i testy

Domyślny limit to **30 FPS**. Opcjonalny licznik pokazuje liczbę renderowań mapy na sekundę. Po zatrzymaniu odświeżanie animacji jest rzadsze. Zasłonięcie mapy przez menu i ukrycie karty zatrzymuje animację bez wpływu na czas treningu. Przy aktywnej opcji szczegółów zależnych od odległości dalsze pojazdy i rowery mają prostsze modele.

Testy ruchu i geometrii uruchom poleceniem `node tests/traffic.js`. Test licznika, menu i pamięci uruchom przez `python tests/resources.py` z Playwright i zmienną CHROMIUM wskazującą Chromium. Pamięć jest mierzona dla sterty JavaScript po odśmiecaniu w przyspieszonej symulacji. Nie obejmuje pamięci GPU.

## Położenie na jezdni

W widoku z widoczną jezdnią rowerzysta i duch jadą środkiem prawego pasa, 1,5 m od osi drogi. Przy odwróceniu trasy strona zmienia się zgodnie z kierunkiem jazdy. Nocą światło prowadzi po tym samym pasie. W 2D i z drona znacznik pozostaje na śladzie GPX. Dystans, wysokości i opór nie zmieniają się.

Pozostali kolarze mają skalę dobraną do modelu gracza i powiększenia mapy. Przy mijaniu zawodnik jadący w tym samym kierunku zbliża się do prawej krawędzi jezdni.

## Żywy świat

Wybierz trasę, włącz perspektywę i kamerę **Za kolarzem**. W **Ustawieniach → Mapy i teren** pozostaw włączone otoczenie 3D. W **Ustawieniach → Wydajność grafiki → Żywy świat** wybierzesz porę dnia i osobno włączysz lub wyłączysz elementy otoczenia.

- Domyślnie trwa dzień. Poranek, zmierzch i noc są stałymi wariantami. Automat korzysta z lokalnej godziny urządzenia i uproszczonego przebiegu dnia, bez ustalania lokalizacji GPS. Motyw interfejsu działa niezależnie.
- Wirtualni kolarze jadą w obie strony. Kolarzy jadących w tym samym kierunku można wyprzedzić. Ruch zatrzymuje się z czasem treningu. Nie ma kolizji, premii za jazdę w grupie ani dodatkowego oporu.
- Zakręty i nachylenie decydują o ustawieniu znaków i barierek. Słupki pojawiają się co 100 m, z numerem na pełnym kilometrze. Krzewy, drzewa i latarnie uzupełniają pobocze. To dekoracje generowane wzdłuż śladu. Mogą pojawiać się również na ścieżkach i nie odwzorowują lokalnej organizacji ruchu.
- Cienie budynków i drzew są uproszczone. Po zmroku zapalają się latarnie, część okien, reflektory aut i światła rowerów. Do lamp na modelu roweru włącz kolarza 3D.
- Ruch i pobocze są generowane lokalnie w pobliżu kolarza przy powiększeniu co najmniej 15. Działają z dotychczasowymi pakietami map offline.

Test sceny w przeglądarce uruchomisz przez `python tests/world.py` z Playwright i zmienną CHROMIUM wskazującą przeglądarkę Chromium. Zrzuty przedstawiają kontrolowaną symulację na syntetycznej trasie testowej.

## Poprawki z wersji 3.0.6

- W klasycznym HUD nachylenie pozostaje pośrodku pod mocą, niezależnie od informacji o duchu.
- Przy przejściu między kaflami wysokości aplikacja dopasowuje ich brzegi również po skoku w symulacji. Dotyczy to obrazu terenu. Profil GPX i opór pozostają bez zmian. Dotychczasowe pakiety offline działają bez ponownego pobierania.
- Zamknięte modele budynków zastępują nakładające się bryły. Drobne detale elewacji zanikają wraz z odległością.
- Po przewinięciu symulacji o ponad 500 m poza poprzednie centrum aplikacja może wcześniej pobrać nowe otoczenie. Po zakończeniu przewijania odczekuje pół sekundy. Czas wyświetlenia budynków zależy od odpowiedzi serwera.

## Płynność jazdy

**Ustawienia → Wydajność grafiki → Płynność jazdy** pozwalają wybrać 15, 30 (domyślnie), 60 FPS lub „Bez ograniczenia”. Kamera, korby i koła korzystają z jednego cyklu odświeżania ekranu. Limit obejmuje też odświeżanie mapy jazdy po załadowaniu kafli i podczas animacji MapLibre. Licznik mierzy klatki faktycznie narysowane przez mapę. Faktyczna liczba wyświetlanych klatek zależy od telefonu i przeglądarki. Pauza i ukrycie karty zatrzymują animację. Wybór jest zapamiętywany.

Na telefonie porównaj ten sam odcinek w symulacji przy 30 i 60 FPS, najlepiej na zakręcie między budynkami. Sprawdź też wznowienie po pauzie i przejście z drona do kamery za rowerem. Test zegara animacji uruchomisz poleceniem `node tests/frames.js`.

Domyślnie aplikacja wyświetla zdjęcia satelitarne online i przygotowaną mapę trasy offline. Zapamiętuje ręczny wybór podkładu online. Na stokach dach i ściany korzystają ze wspólnej wysokości okapu.

Duch zmienia rozmiar wraz z przybliżeniem mapy i odległością od kamery. Różnicę czasu odczytasz w minutach i sekundach. Na przykład „08:54 przed duchem” oznacza przewagę 8 minut i 54 sekund.

## Szczegóły otoczenia w 3.0.3

W **Ustawieniach → Wydajność grafiki** możesz osobno wyłączyć pięć domyślnie aktywnych opcji.

- **Okna, drzwi i faktury ścian** dodają umowne detale elewacji. Układ okien jest generowany na podstawie wymiarów ściany.
- **Przestrzenne dachy** dodają połacie na prostych bryłach. Złożone obrysy i budynki z dziedzińcami zachowują płaski dach.
- **Drzewa liściaste i iglaste** różnicują kształt i kolor koron.
- **Szczegóły zależne od odległości** upraszczają dalsze modele. Wyłączenie tej opcji pozwala zachować szczegóły w większej odległości.
- **Las w całym widoku drona** rozkłada drzewa 3D po całym kadrze i wypełnia zalesione obszary wzorem koron. Liczba drzew ustawiona na 0 wyłącza obie warstwy. Zasięg zależy od danych OSM i granic pakietu offline. Online aplikacja pobiera lasy w promieniu do 3,5 km.

## Aktualizacje aplikacji

Połączona z internetem aplikacja sprawdza aktualizacje przy uruchomieniu i po odzyskaniu połączenia. Możesz także użyć **Ustawienia → Aktualizacje aplikacji → Sprawdź aktualizacje**. W menu głównym pojawi się informacja o pobranej wersji.

- **Zobacz** otwiera ustawienia aktualizacji. **Zainstaluj** wymaga potwierdzenia i ponownie uruchamia aplikację.
- **Później** ukrywa powiadomienie do ponownego otwarcia. Instalacja pozostaje dostępna w ustawieniach. Po zamknięciu wszystkich okien aplikacji przeglądarka może samodzielnie aktywować pobraną wersję.
- Zakończ trening, również wstrzymany, i poczekaj na zapis mapy. Przy instalacji zamknij dodatkowe okna aplikacji. Aktualizacja nie kasuje lokalnych baz danych, ustawień ani pobranych pakietów.

**Publikowanie wersji.** Umieść zawartość katalogu elite-train na serwerze HTTPS pod dotychczasowym adresem. Dla każdej nowej publikacji zwiększ numer w version.js. Publikuj cały komplet plików razem. Aplikacja pobiera wydania z własnego serwera. Numer w stopce pozwala potwierdzić aktualizację. Przy pierwszym przejściu ze starszej wersji zamknij wszystkie okna i otwórz aplikację ponownie. Przy uruchomieniu index.html bezpośrednio z dysku wymień pliki ręcznie.

## Grafika

**Ustawienia → Wydajność grafiki** pozwalają regulować liczbę drzew (0–360), zasięg otoczenia (150–700 m) i jakość modeli. Wartości domyślne to 240 drzew, 700 m i jakość standardowa. Zasięg jest górnym limitem dla dostępnych obiektów. Poza pełnym widokiem lasu z drona drzewa są rysowane do 320 m. Tryb oszczędny upraszcza korony drzew, zmniejsza limit budynków i pomija osobne dachy.

Budynki i drzewa mają pełne krycie, z wyjątkiem przeszkód zasłaniających rower. Duch zachowuje półprzezroczystość. Przy doborze barwy elewacji i dachu pierwszeństwo mają kolory z OpenStreetMap, następnie rozpoznane materiały, rodzaj zabudowy i stała paleta zależna od położenia. Starsze pakiety nadal działają. Ponownie przygotuj mapę offline, aby uwzględnić nowe informacje o budynkach.

## Wersja 3.0.1

## Lasy i korekta profilu GPX

- Aplikacja odczytuje lasy i parki złożone z kilku obrysów OpenStreetMap, łączy fragmenty granic, pomija polany i pyta o obszary, wewnątrz których leży trasa. Drzewa są rozmieszczane poglądowo. Ich liczba jest ograniczona do 240 w okolicy kolarza.
- W przypadku zapisanej mapy offline użyj ponownie **Przygotuj do jazdy offline**, aby pobrać dodatkowe obrysy. Nowe pakiety zachowują wewnętrzne granice lasów przy eksporcie i imporcie.
- Przy imporcie i otwieraniu zapisanej trasy aplikacja wykrywa również krótkie, pojedyncze uskoki wysokości między dwoma łagodnymi fragmentami. Przelicza lokalny profil według dystansu. Korekta wpływa na nachylenie, opór oraz wykres. Na istniejącej trasie wystarczy ponownie otworzyć jej szczegóły z listy Rower.
- Korekta jest szacunkiem na podstawie GPX. Nie zmienia współrzędnych, pliku źródłowego ani zakończonych treningów. Ustawienie wyprzedzenia trenażera nadal działa oddzielnie.

## Poprzednie wydanie

## Poprawki widoku jazdy

Wydanie bazuje na kodzie 3.0.0. Numerację kolejnych poprawek rozpoczynamy od 2.3.1.

- Budynki i drzewa przecinające linię widzenia między kamerą a rowerem stają się półprzezroczyste. Po minięciu przeszkody wraca standardowa widoczność. Aplikacja sprawdza obrysy i wysokości, więc na stromych zboczach wynik jest przybliżony.
- Obie tylne kamery patrzą na drogę z nieco większej wysokości. Kolorowe pobocza w widoku teksturowanej drogi są szersze.
- Model roweru i kolarza obraca się zgodnie z kierunkiem najbliższego fragmentu trasy. Przechył do wnętrza zakrętu zależy od prędkości i krzywizny, z ograniczeniem do 28°. Po zatrzymaniu kolarz wraca do pionu. Zmiany graficzne nie wpływają na opór trenażera.

## Baza 3.0.0

## Widok drogi i kamery

- **Z drona** pokazuje większą część okolicy. Podczas śledzenia północ pozostaje u góry, kolarz obraca się zgodnie z przebiegiem trasy. Możesz przesunąć lub obrócić mapę ręcznie. Po powrocie do śledzenia kamera ponownie ustawi północ u góry.
- Sześć pozostałych kamer w perspektywie startuje bliżej roweru. Najbliższe ujęcie to **Blisko z tyłu**. Przycisk aparatu pod przyciskami + i − pozwala przełączyć kamerę podczas jazdy.
- Przy zbliżeniu od poziomu 17,5 w perspektywie ślad wygląda jak jezdnia na powierzchni mapy. Rzeźba terenu zależy od danych wysokościowych mapy. Kolory krawędzi i pochylenie kolarza wynikają z profilu trasy. W widoku z drona i w 2D pozostaje zwykły ślad.
- Tekstury asfaltu, nierównego asfaltu, szutru, bruku i gruntu powstają lokalnie. Gdy automatyczny dobór nawierzchni jest aktywny, aplikacja korzysta z dostępnych oznaczeń OSM. Dla brakujących danych stosuje ręczne ustawienie. Szerokość jezdni i oznakowanie są umowne.
- **Ustawienia → Mapy i teren → Tekstura jezdni w zbliżeniu** pozwala wrócić do zwykłego śladu. Zmiana wyglądu nie wpływa na opór trenażera. Nie trzeba ponownie pobierać map.

## Wersja 2.9.0

## Kamera podczas jazdy

- Dotknij ikony aparatu pod przyciskami + i − na mapie, aby zmienić ujęcie bez pauzy. Kamera ponownie zacznie śledzić kolarza. Wybrane ujęcie jest zapamiętywane w autozapisie treningu.
- W **Ustawienia → Mapy i teren → Domyślna kamera jazdy** wybierzesz ujęcie dla nowych tras w perspektywie. Do wyboru są kamera klasyczna, za kolarzem, z boku, z drugiego boku, od przodu, z drona i blisko z tyłu. Jeśli mapa jest w trybie 2D, przycisk aparatu pozwala wrócić do perspektywy.
- Rozmiar kolarza i ducha w perspektywie zależy od powiększenia mapy. Granice rozmiaru znacznika wynoszą 34–86 px, aby model był widoczny także z daleka.
- Potwierdzenia m.in. zakończenia treningu, usuwania danych i importowania kopii mają wygląd aplikacji i uwzględniają motyw. Zamknięcie okna klawiszem Esc nie zatwierdza operacji.

## Wersja 2.8.0

## Widok jazdy 3D

W **Ustawienia → Mapy i teren** wybierz kamerę klasyczną, za kolarzem lub z boku. Najwięcej nieba zobaczysz zza kolarza. Na mapie przycisk **Widok 2D** przywraca rzut z góry. Kolarza 3D i otoczenie można wyłączyć niezależnie.

- Kadencja steruje korbą i nogami, prędkość obraca koła, a lokalne nachylenie ustawia rower. Model jest renderowany w WebGL 2 w punkcie pozycji na mapie. W razie braku kontekstu graficznego aplikacja użyje poprzedniego znacznika.
- Bryły budynków powstają z zamkniętych obrysów OpenStreetMap. Gdy brakuje wysokości, aplikacja przyjmuje 3 m na kondygnację lub domyślnie 7 m. Drzewa są rozmieszczane poglądowo w lasach i parkach. Drogi pozostają warstwą mapy.
- Bez pakietu w trybie online aplikacja wysyła współrzędne środka widoku do Overpass API w celu pobrania okolicznych obiektów. Usługa może być czasowo niedostępna. Trening działa również bez tych danych.
- Aby uzyskać nowe obiekty bez internetu, ponownie użyj **Przygotuj do jazdy offline** w szczegółach trasy. Dotychczasowe pakiety nadal działają. Nowe pakiety zawierają budynki w pasie do 180 m po obu stronach śladu. Zaznacz teren 3D, jeśli chcesz także zapisać rzeźbę terenu.

## Wersja 2.7.1

## Zmiany po przeglądzie interfejsu

- Pasek **JEDŹ** pozostaje na dole podczas przewijania. Dotknij śladu na powiększonej mapie lub przesuń suwak, aby ustawić początek. Pod profilem są kilometry, a złota kreska oznacza start. W szczegółach zapisanej trasy możesz zmienić jej nazwę.
- **Pauza** jest dostępna na ekranie jazdy i w menu nad muzyką. Zakończenie wymaga potwierdzenia także po zatrzymaniu. Przy treningu do 3 minut włącznie (rower, ERG, bieg, trening siłowy) wybierasz **Zapisz trening** lub **Zakończ bez zapisu**. W swobodnej jeździe wybór obejmuje jednocześnie historię i trasę GPX. Odrzucenie usuwa autozapis tej sesji. Wcześniej wczytane trasy i plany pozostają w bibliotece. **Wróć do treningu** pozostawia sesję na pauzie.
- Gdy wybierzesz pole zajęte w innym miejscu widoku, aplikacja zamieni je miejscami. Kolor mocy wynika z ustawionego FTP. Krzyżyk na profilu podjazdu przywraca poprzedni widok jazdy.
- Symulacja jest domyślnie wyłączona, także po przejściu z wcześniejszej wersji. Po zmianie aplikacja pamięta wybór. Przełącznik jest na dole ustawień.

## Ustawienia i sprzęt

Otwórz ustawienia zębatką obok odtwarzacza. Dotknij trenażera albo pulsometru, żeby połączyć urządzenie. Zielony kafelek trenażera oznacza dostępne sterowanie. Kafelki pulsometru, mocy, kadencji i prędkości zmieniają kolor na zielony po odebraniu danych. Bursztynowy wskazuje połączenie bez sterowania lub brak świeżego pomiaru przez 5 sekund. Kafelek prędkości pokazuje odczyt z urządzenia. Prędkość wirtualna podczas jazdy może się różnić.

Rozwiń **Profil i strefy**, aby ustawić FTP, masę ciała i tętno maksymalne. Motyw, kolor akcentu, rozmiar czcionki i godziny trybu nocnego znajdziesz w sekcji **Wygląd i czcionka**. Wszystkie grupy zwijają się po zamknięciu ustawień.

## Symulacja jazdy

Rozpakuj cały katalog. W Firefoksie otwórz lokalny plik `index.html` albo użyj zainstalowanej aplikacji. Włącz **Ustawienia → Symulacja jazdy**. Na ekranie głównym i przy starcie zobaczysz informację o symulacji. Wybierz trasę GPX lub swobodną jazdę i naciśnij **JEDŹ**. Rower ruszy od razu. Swobodna jazda nadal wymaga internetu.

- Zwykły ekran jazdy pokazuje przykładową moc, tętno i kadencję. Cykl powtarza się co 5 minut. Moc przechodzi przez siedem stref względem ustawionego FTP. Jeśli nie podano FTP, aplikacja na czas podglądu przyjmuje 200 W. Przy wyłączonym modelu prędkość w symulacji wynosi 25 km/h.
- Naciśnij **SIM – sterowanie**, aby wstrzymać lub wznowić podgląd. Na trasie GPX możesz przesuwać rower o 50 m w obie strony i suwakiem. Przycisk **Cała trasa** ułatwia wybranie dalszego fragmentu. Dotknij śladu na mapie, aby przeskoczyć do wybranego miejsca. Zmiana pozycji nie przewija zegara parametrów.
- **Wróć do trasy** przywraca podgląd z poprzednim punktem startowym i kierunkiem. Opcja zakończenia w menu treningu pokazuje przykładowe podsumowanie bez eksportu. Symulacja nie zapisuje wyników ani pliku GPX z jazdy swobodnej i nie steruje trenażerem.
- Przed właściwym treningiem wyłącz symulację w ustawieniach. Zmiana obowiązuje od kolejnego startu. ERG i wznowienie prawdziwego treningu działają niezależnie od przełącznika.

## Jak dopasować prędkość

W ustawieniach otwórz „Jazda na trasie” i włącz „Prędkość z mocy i nachylenia”. Wybierz typ i masę roweru, sprawdź też masę ciała w ustawieniach treningu. Rozwiń „Zaawansowane · opór powietrza”. Wpisz wzrost, ustaw pozycję i zacznij od 100%. Jeśli nadal jedziesz za szybko, zwiększaj opór co 5 punktów procentowych. Porównuj dłuższe odcinki asfaltu przy podobnej mocy i nachyleniu. Suwak zmienia współczynnik oporu, więc wzrost o 10% nie oznacza spadku prędkości o 10%.

Podgląd pokazuje prędkość ustaloną dla 150 W na płaskim i zjazdu −5% bez pedałowania. Na szosie przy masie 75 kg + 9 kg i wzroście 178 cm w pozycji zwykłej wychodzi około 28,3 i 44,7 km/h. Model szacuje aerodynamikę na podstawie sylwetki i roweru. Pozycja „Jak w 2.4.0” z suwakiem 100% przywraca dawny współczynnik dla wybranego roweru.

W jeździe GPX i swobodnej aplikacja przelicza moc na ruch, uwzględniając rozpęd, nachylenie, masę, toczenie i opór powietrza rosnący z kwadratem prędkości. Wiatr jest zerowy. Regulacja wpływa na prędkość wirtualną i zapisany dystans. Osobno aplikacja wysyła trenażerowi nachylenie skorygowane o trudność trasy. W ERG, bez danych o mocy lub przy wyłączonej dynamice obowiązuje prędkość z trenażera.

## Pozostałe zmiany

- Po ponownym starcie trasy duch może korzystać także z właśnie ukończonego okrążenia. Łączny czas treningu biegnie dalej.
- Korony podjazdów pokazują trzy pierwsze miejsca. Pierwszy wynik otrzymuje złoto.
- Filtr GPX koryguje krótkie skoki wysokości i nagłe dołki. Plik źródłowy pozostaje bez zmian.
- Dotknij pauzy nad mapą, żeby wznowić jazdę. Pod mocą siedem pól pokazuje strefy, a znacznik położenie w strefie względem FTP. Skala otwartej strefy Z7 kończy się graficznie na 200% FTP.
- Na mapie podsumowania i w eksportowanym obrazie zostają kolory mocy. Nachylenie wciąż widać podczas jazdy.
- Swobodna jazda grupuje bliskie skrzyżowania do 55 m wzdłuż drogi. Dodatkowy dystans przy nazwie ulicy wskazuje, jak daleko za pierwszym skrzyżowaniem wypada kolejny skręt.
- W ustawieniach rozwiń „Kafelki menu głównego”. Ustawienia i powrót do trwającej sesji są zawsze dostępne.

Test zmian w środowisku z Playwright i Firefoksem uruchamia polecenie `python3 tests/ride_options.py`.

## Trening siłowy

Na ekranie startowym widać bieżący tydzień, zapisane zestawy i 12 gotowych treningów. Filtry nad kartami pozwalają wybrać m.in. kolarstwo i ćwiczenia bez sprzętu. Po otwarciu karty sprawdź potrzebny sprzęt, liczbę obwodów i czas przerwy. Dotknij nazwy ćwiczenia, aby rozwinąć instrukcję. Przycisk **Trening dowolny** pozwala od razu rozpocząć pomiar czasu i tętna bez planu.

W **Nowy zestaw → + Z biblioteki** zaznaczaj ćwiczenia przyciskami +. Wybór pozostaje aktywny podczas wyszukiwania. Dodaj wybrane pozycje jednym przyciskiem, potem dopasuj cele i kolejność. Możesz również wpisać własne ćwiczenie.

W trakcie serii możesz zmienić powtórzenia i łączny ciężar przyciskami − i + lub wpisać wynik. Przycisk **Jak wykonać?** rozwija opis. Zegar przerwy pokazuje czas do kolejnego ruchu. Jeśli pomylisz się przy ostatniej serii, możesz ją cofnąć również w podsumowaniu i wznowić trening.

## Mosty na trasie

W szczegółach trasy wybierz **Profil mostów → Sprawdź mosty**. Aplikacja użyje oznaczeń z mapy offline przygotowanej od wersji 2.4.0. Jeśli ich nie ma, przy włączonych mapach online wyśle próbki współrzędnych do Overpass API. W przypadku starszej mapy można ją ponownie przygotować. W jeździe swobodnej korekta jest automatyczna na odcinkach z rozpoznanym mostem i oboma dojazdami.

Aplikacja szacuje liniowy profil drogi między dojazdami. Na GPX z wysokościami koryguje odcinki płaskie lub wyraźnie zapadnięte. Przy tej samej wysokości obu dojazdów płaski pomost pozostaje płaski. Krótkie mosty, rzadkie punkty, równoległe drogi i niepełne dane mogą ograniczyć dopasowanie. Zmiana wpływa na profil, nachylenie i opór w tej jeździe, także po odwróceniu kierunku. Możesz ją cofnąć przed startem. Zapisany GPX i siatka terenu mapy 3D pozostają bez zmian.

## Ekran jazdy

W **Ustawienia → Ekran jazdy** wybierz osobno układ dla tras i dla Rower / ERG. W trakcie jazdy wybór zmienisz w menu. Aplikacja zapamiętuje wybór.

- **Klasyczny** zachowuje dotychczasowe wskaźniki i wykresy.
- **Mapa** daje mapie jak najwięcej miejsca i pokazuje trzy pola.
- **Sportowy** ma sześć dużych pól.
- **Minimalistyczny** pokazuje domyślnie moc, tętno, kadencję i czas.
- **Podjazd** pokazuje profil wzniesienia, pozostałą długość, różnicę wysokości i średnie nachylenie. Gdy nie ma podjazdu, widać profil do kilometra przed rowerem.
- **ERG** w trybie Rower / ERG pokazuje bieżący etap i dwa kolejne, a także profil planu ze znacznikiem czasu.

W sekcji **Pola danych** zmienisz zawartość pól pięciu nowych układów. Brak danych oznacza kreska. Opcja automatycznego przełączania działa dla podjazdów o długości co najmniej 300 m i średnim nachyleniu co najmniej 3%. Po szczycie wraca wybrany widok. Ręczna zmiana na podjeździe ma pierwszeństwo do jego końca. **Noc według zegara** włącza ciemny motyw oraz przyciemnia mapę w wybranych godzinach czasu lokalnego (domyślnie 21–6). Obie funkcje są opcjonalne.

## Ustawienia trasy

Przed jazdą ustaw **Trudność trasy** w szczegółach GPX (50–150%, skok 5%). Nowa jazda zaczyna od 100%, wznowienie zachowuje suwak. Wygładzanie trasy znajdziesz w **Ustawienia → Jazda na trasie**.

**Automatyczna nawierzchnia** wpływa na opory toczenia w modelu prędkości. Domyślnie jest włączona. Można ją wyłączyć w podglądzie lub w ustawieniach jazdy. Aplikacja dopasowuje drogę według położenia i kierunku. Równoległe drogi i skrzyżowania mogą powodować pomyłki. Przy braku oznaczenia obowiązuje nawierzchnia ręczna. Nowe mapy offline przechowują dostępne oznaczenia dróg. Starsze pakiety można przygotować ponownie.

Przy włączonej automatyce i braku lokalnych oznaczeń aplikacja w trybie online wysyła do Overpass API próbki współrzędnych kolejnych fragmentów trasy GPX (około 10 km na zapytanie). Dotyczy też symulacji. W jeździe swobodnej korzysta z danych pobranych z drogami.

## Realizm jazdy

W **Ustawienia → Jazda na trasie** domyślnie działa wyznaczanie prędkości z mocy i nachylenia. Przy pierwszym uruchomieniu sprawdź masę ciała w ustawieniach treningu. Bez zapisanej masy model przyjmuje 75 kg. Rower domyślnie waży 9 kg. Do wyboru są rower szosowy, gravel i górski, trzy nawierzchnie ręczne i automatyczne rozpoznawanie nawierzchni.

Na trasach GPX i w jeździe swobodnej aplikacja uwzględnia bezwładność, grawitację, toczenie i opór aerodynamiczny. Po zatrzymaniu korb rower może jeszcze jechać, a na zjeździe przyspieszać. Do zatrzymania treningu służy pauza. Model wykorzystuje pełne nachylenie trasy niezależnie od ustawienia trudności na trenażerze. Zmienia prędkość, dystans i zapis treningu. Komendy obciążenia FTMS pozostają bez zmian. ERG, jazda bez trasy i praca bez odczytu mocy korzystają z prędkości urządzenia. Wyłączenie opcji **Prędkość z mocy i nachylenia** przywraca poprzedni sposób liczenia.

Kolarz w perspektywie oraz w ERG kręci według kadencji. Koła obracają się według prędkości. W widoku 2D nadal jest strzałka. Półprzezroczysty fioletowy rower z etykietą **Duch** pokazuje pozycję z najlepszego pełnego przejazdu od początku tej samej trasy.

## Historia

Miesiące i tygodnie można zwijać. Nagłówki podają liczbę i łączny czas treningów. Tydzień zaczyna się w poniedziałek. Jeśli obejmuje dwa miesiące, w każdym są widoczne tylko dni należące do tego miesiąca.


## Mapa trasy

Dotknij miniatury w podglądzie, aby otworzyć mapę na całym ekranie. Przesuwaj ją palcem, przybliżaj gestem lub przyciskami + i −. Użyj **Pochyl**, aby obejrzeć ukształtowanie terenu, a następnie **Cała trasa**, aby wrócić do widoku z góry. Dotknij śladu lub użyj suwaka i wybierz **Ustaw start**. Przycisk **Wróć** zamyka mapę bez zmiany startu.

Przy włączonym terenie 3D wysokości są pobierane z Amazon S3 dla widocznych kafli. Serwer otrzymuje ich numery. Aplikacja korzysta najpierw z zapisanych wysokości, jeśli są dostępne. W trybie **Tylko lokalnie** i bez połączenia z internetem rzeźba terenu wymaga pakietu z wysokościami. Przy niedostępności serwera nadal możesz jechać według profilu GPX.

## Droga tam i z powrotem

Na wspólnym odcinku pas nachylenia pokazuje kolor dla bieżącego kierunku jazdy. Po nawrocie zmienia się na kolor drogi powrotnej. Zmiana punktu startowego w podglądzie oraz przewijanie symulacji w obie strony również aktualizują kolory.

## Czytanie trasy

Pod śladem widać pas nachylenia. Niebieski oznacza zjazd, zielony od 0 do poniżej 3%, żółty od 3%, pomarańczowy od 6%, czerwony od 9%, a fioletowy od 12%. Kolor odpowiada profilowi GPX w kierunku jazdy. Na odcinkach o małym nachyleniu kierunek i wartość procentową widać też obok zegara. Profil pod zegarem pokazuje średnie na kolejnych 100 m, więc jego kolory mogą różnić się od krótszych fragmentów na mapie. W podsumowaniu węższa linia pośrodku nadal pokazuje strefy mocy.

Rower przechyla się w osi jazdy. W **Ustawienia → Mapy i teren** można wyłączyć reakcję kamery na nachylenie, kolorowy pas, cieniowanie i teren 3D. Regulacja wysokości od 1× do 3× zmienia obraz. Opór trenażera nadal wynika z profilu trasy. Model terenu może różnić się od wysokości drogi, zwłaszcza na mostach i w tunelach.

| Funkcja | Z internetem | Bez internetu |
| --- | --- | --- |
| GPX z wysokościami, profil i pas nachylenia | Tak | Tak |
| Mapa GPX | Mapa uliczna, zdjęcia satelitarne lub przygotowany pakiet | Przygotowany pakiet albo sam ślad |
| Cieniowanie i rzeźba 3D | Automatycznie z sieci lub z pakietu | Z pakietem wysokości |
| Swobodna jazda po drogach | Tak | Niedostępna |
| ERG, trenażer, lokalna muzyka | Tak | Tak, po udostępnieniu urządzenia lub plików |

**Automatycznie** wybiera gotowy pakiet, jeśli istnieje. Domyślna opcja **Preferuj internet** korzysta z tła sieciowego i przełącza na gotowy pakiet, gdy przeglądarka zgłosi brak sieci. **Tylko lokalnie** wyłącza pobieranie tła GPX. Pobranie pakietu oraz uzupełnianie brakujących wysokości GPX nadal wymagają internetu.

### Przenoszenie przygotowanego pakietu

W **Ustawienia → Przenoszenie map offline** wybierz zapisaną trasę i zapisz mapę (.etmap) oraz opcjonalne wysokości (.etdem). Pliki zawierają współrzędne trasy i są oddzielne od kopii bazy JSON. Na drugim urządzeniu dodaj ten sam GPX, wybierz go w tym samym menu, wczytaj najpierw mapę, a potem wysokości dla tej samej szerokości pasa. Otwórz ponownie trasę w menu **Rower**. Obsługiwane są pakiety ELITE TRAIN dla konkretnej trasy.

## Muzyka i menu jazdy

W odtwarzaczu wybierz **Radio**, stację i **Słuchaj**. Radio wymaga internetu. W **Moje stacje** dodasz własne bezpośrednie adresy HTTPS strumieni audio, np. MP3 lub AAC. Adres strony internetowej nadawcy nie wystarczy. Dostępność zależy od nadawcy i obsługi formatu w przeglądarce. Domyślnie na liście jest tylko Radio 357. Wybierz stację i użyj **Moje stacje → Usuń wybraną**. Można zostawić pustą listę. Własne stacje z poprzedniej wersji zostają. Po edycji lub przeniesieniu starych wpisów lista trafia do kopii ustawień. Przełączenie na **Muzyka** zatrzymuje radio i przywraca listę lokalnych utworów.


Menu główne ma dwie kolumny w pionie i trzy w poziomie. Podczas jazdy przycisk **Menu** otwiera pełny ekran. Trening trwa do naciśnięcia pauzy. W pionie odtwarzacz jest nad opcjami, w poziomie po lewej.

Wybierz **Wybierz folder**, potwierdź udostępnienie i włącz odtwarzanie. Wczytanie folderu zastępuje listę. Przycisk **Dodaj pliki** pozwala też korzystać z przeglądarek bez obsługi folderów. Lista uwzględnia podfoldery. Po ostatnim utworze odtwarzacz wraca do pierwszego. Pliki nie są wysyłane do serwera ani dodawane do kopii bazy. Opcja **Zapamiętaj listę** po potwierdzeniu zapisuje lokalne kopie wybranych utworów w IndexedDB. Po kolejnym uruchomieniu lista wróci bez samoczynnego odtwarzania. **Usuń zapisane kopie** zwalnia pamięć, a pliki źródłowe zostają na urządzeniu. Obsługiwane formaty zależą od przeglądarki.

Przycisk **♫** otwiera odtwarzacz w menu głównym, podczas wybierania trasy i edycji planów, w biegu, treningu siłowym i podsumowaniu. Zamknięcie odtwarzacza nie przerywa muzyki. Domyślnie po zakończeniu treningu lub wyjściu z jazdy muzyka zostaje wstrzymana. W **Ustawienia → Muzyka** możesz włączyć odtwarzanie po wyjściu z treningu. Opcja zostaje zapamiętana. Niezapisaną listę trzeba wskazać ponownie po zamknięciu strony.

## Start po rozpoczęciu pedałowania

Po wybraniu trasy, jazdy swobodnej lub ERG możesz ustawić widok i włączyć muzykę. Czas, dystans i rejestracja zaczną się po odebraniu dodatniej kadencji z trenażera. W ramce bez kadencji wystarcza dodatnia moc. W razie potrzeby wybierz **Menu → Zacznij teraz**. Po zwykłej pauzie nadal wznawiasz trening ręcznie.

## Zestawy siłowe

**Biblioteka ćwiczeń siłowych** zawiera domyślnie 78 polskich kart. Są to 14 dotychczasowych animacji i 64 nowe karty opracowane na podstawie Wger. Pakiety Domowy, Hantle, Siłownia, Kolarstwo i Mobilność zawierają łącznie 79 ilustracji oraz 20 krótkich filmów. Część ćwiczeń ma tylko film lub tylko ilustrację. Filmy odtwarzasz przyciskiem na nagraniu. Sylwetka wskazuje orientacyjnie główną partię. Poziomy polskich pakietów to przybliżone oznaczenia redakcyjne.

W **Ustawienia → Biblioteka ćwiczeń siłowych → Zarządzaj pakietami** lub w bibliotece pod przyciskiem **Pakiety** możesz dodatkowo włączyć Free Exercise DB. To 897 anglojęzycznych kart tekstowych z polskimi filtrami, bez zdjęć. W pełnym katalogu jest 975 wpisów. Różne bazy mogą zawierać warianty tych samych ruchów. Źródła i warunki korzystania z materiałów są przy kartach i w LICENCJE-CWICZENIA.md.

Po rozpakowaniu ZIP zachowaj folder atlas obok index.html. W trybie plikowym wszystko jest dostępne lokalnie. Na serwerze HTTPS lub localhost pobierz ilustracje i filmy osobno dla wybranych pakietów. Opcja Odśwież pobiera pliki z bieżącej wersji aplikacji. Usuń kasuje pobrane kopie danego rodzaju. Samo odznaczenie pakietu ukrywa jego karty na liście wyboru, zachowując plany i historię. Po wyczyszczeniu danych przeglądarki trzeba pobrać multimedia ponownie. Kopia bazy zawiera wybór pakietów i ulubione, bez multimediów.

Gwiazdka przy nazwie dodaje kartę do ulubionych. Na karcie pojawią się ostatnia seria oraz osobne rekordy liczby powtórzeń i dodatkowego ciężaru z zapisanych treningów. Propozycje dla tej samej partii mogą wymagać innego sprzętu. Cele powtórzeń w edytorze można zmienić. Dla mobilności jedno powtórzenie oznacza pełny cykl. Przy ruchach naprzemiennych licz łącznie obie strony, chyba że przy polu podano „na stronę”.

Wyszukuj według nazwy, partii mięśni i sprzętu. Animację możesz zatrzymać i wznowić. W edytorze wybierz **+ Z biblioteki**, a po obejrzeniu ruchu **+ Dodaj do zestawu**.

**Nowy zestaw** otwiera edytor. Wybierz ćwiczenia z ilustracjami albo wpisz własne nazwy. Ustaw serie, powtórzenia i dodatkowy ciężar w kilogramach. Strzałki zmieniają kolejność. Zapisany plan znajdziesz w grupie **Moje zestawy**. Możesz go edytować i usuwać bez zmiany historii. Własne zestawy są częścią kopii JSON.

Podczas treningu popraw liczbę powtórzeń i ciężar przed potwierdzeniem każdej serii. Ciężar oznacza sumę dodatkowego obciążenia. Dla ćwiczeń oznaczonych „na stronę” podaj liczbę na stronę. Aplikacja uwzględni obie strony. Objętość w podsumowaniu jest sumą iloczynów wykonanych powtórzeń i dodatkowych kilogramów. Nie obejmuje masy ciała. Przycisk **Cofnij serię** pozwala poprawić ostatni wpis. Przerwę można przedłużyć o 15 sekund. Przy kolejnym treningu zobaczysz poprzednie wyniki dla danego ćwiczenia.


W szczegółach zestawu ustaw 1–4 obwody i przerwę między seriami. Przed startem przejrzyj **Ćwiczenia w zestawie**. Rysunki pokazują początek i koniec ruchu. Powtórzenia to propozycje, które możesz dostosować.

Po starcie wykonuj ćwiczenia po kolei. Przy ruchach jednostronnych potwierdź serię dopiero po obu stronach. **Seria wykonana** włącza odliczanie przerwy, a **Pomiń serię** przechodzi do następnego ruchu. Pauza zatrzymuje również czas odpoczynku. Po ostatniej serii zegar się zatrzymuje. Wybierz **Zapisz trening**. Lokalna historia i kopia JSON zawierają potwierdzone i pominięte serie. Plik FIT zawiera zapis aktywności bez listy ćwiczeń.

Przykłady techniki można też zobaczyć w [poradniku NHS](https://www.nhs.uk/live-well/exercise/strength-exercises/).

## Bieg bez GPS

Przed startem zaznacz **Bieg bez GPS**. Aplikacja zapamięta wybór. W tym trybie nie odczytuje lokalizacji. Dystans np. z bieżni można wpisać w kilometrach przed zakończeniem. Aplikacja wyliczy średnie tempo i oszacuje kalorie po podaniu wagi. W FIT wpisany dystans rozkłada się równomiernie na czas biegu, bez współrzędnych. Bez dystansu wciąż możesz śledzić czas i tętno.

## Rower / ERG

- **ERG · waty** ustawia docelową moc. Przyciski − i + zmieniają ją zwykle o 5 W.
- **Opór** wybiera poziom z zakresu zgłaszanego przez urządzenie. To poziom trenażera, nie wartość procentowa.
- **Importuj plik** odczytuje rowerowy FIT Workout z odcinkami czasowymi, celami mocy w watach lub procentach FTP oraz blokami ze stałą liczbą powtórzeń. Dla przedziału stosowany jest środek zaokrąglony do kroku urządzenia. Przed uruchomieniem planu względnego ustaw FTP. Program odrzuca m.in. pliki aktywności, cele określone jedynie numerem strefy, kroki otwarte i dystansowe. Limit wynosi 2 MB, 2000 etapów i 24 godziny. Po zakończeniu planu można kontynuować ręcznie lub zapisać trening.
- Aby sprawdzić import wybierz **Rower / ERG → Plany ERG → Importuj plik** i otwórz plik `Demo-ERG.fit` z głównego katalogu paczki. To trzy odcinki po 20 sekund z celami 100, 150 i 90 W.

Po osiągnięciu mety GPX widok mapy zastępuje rower. Można rozpocząć kolejne okrążenie, kontynuować z regulacją ręczną lub zakończyć jazdę. Koła obracają się według prędkości, korby według kadencji. W przypadku braku obsługi bezpośredniej regulacji oporu po trasie można regulować symulowane nachylenie. Część bez trasy nie tworzy fikcyjnych współrzędnych GPS.

Tryby wymagają odpowiednich funkcji FTMS, odczytu zakresu i uzyskania sterowania. Przy pauzie w trybie stacjonarnym aplikacja żąda minimalnego obciążenia. Po utracie połączenia nie może potwierdzić jego zmiany. Testy wykonano na symulatorze i z podstawionymi odpowiedziami BLE. Przed użyciem na sprzęcie sprawdź reakcję urządzenia na małe obciążenie i pauzę.

## Plany ERG

W **Rower / ERG → Plany ERG** wybierz **+ Nowy plan** lub **Importuj plik**. Import zapisuje plan w przeglądarce. Taka sama nazwa i identyczne etapy oznaczają jeden wpis. Możesz edytować plan lub utworzyć kopię. W edytorze wpisz czas jako min:ss lub liczbę sekund. Dla każdego odcinka wybierz waty lub procent FTP. Aby powtórzyć serię, wskaż pierwszy i ostatni etap oraz liczbę dodatkowych kopii.

**Edycja.** Możesz też zacząć od jednego z sześciu wzorów. Pole „Koniec rampy” zostaw puste dla stałej mocy. Wpisz cel końcowy w tej samej jednostce, aby moc zmieniała się liniowo w czasie etapu. Przeciągaj pionowo słupki na wykresie. Na rampie lewa połowa zmienia początek, a prawa koniec. Kadencja jest wskazówką w obr./min. Trenażer steruje mocą. Rampy są aktualizowane co sekundę z uwzględnieniem kroku i zakresu urządzenia.

**Pliki.** Oprócz czasowych treningów mocy FIT aplikacja importuje pliki ERG i MRC z tabelą COURSE DATA oraz rowerowe ZWO z etapami Warmup, Cooldown, Ramp, SteadyState i IntervalsT. Odcinki bez celu mocy nie są obsługiwane. W ZWO waty zamieniane są na ułamek aktualnego FTP. W FIT rampy zapisują się jako odcinki do 5 s ze średnią mocą, a procenty są zaokrąglane do liczb całkowitych. Do zachowania dokładnego planu użyj kopii JSON.

**Podczas jazdy.** Przyciski − i + w planie zmieniają intensywność co 5 punktów procentowych. W menu można też wydłużyć obecny etap o 30 sekund, dodać jego kopię albo przejść do następnego. Pominięcie przesuwa wskaźnik planu, a czas aktywności jest liczony niezależnie. Zmiany dotyczą tylko bieżącej jazdy.

Pod wykresem mocy widać cały plan. Szerokość odcinka oznacza czas, wysokość wskazuje zadaną moc, a kolor odpowiada strefie wyliczonej z FTP. Biały znacznik pokazuje aktualną pozycję. Pauza zatrzymuje przesuwanie znacznika. Zmiana FTP przed kolejnym uruchomieniem przelicza cele procentowe.

Przed zmianą przeglądarki lub wyczyszczeniem danych wykonaj kopię przez **Ustawienia → Kopia zapasowa → Eksportuj bazę (JSON)**. Kopia zawiera też plany ERG.

## Spalone kalorie

Wynik jest szacunkiem. Dla jazdy aplikacja sumuje moc pomnożoną przez czas aktywnej jazdy i przyjmuje sprawność 23,9%. Brak pomiaru mocy oznacza brak wyniku. Dla biegu obliczenia wykorzystują masę ciała i dystans (1 kcal/kg/km), a dla treningu siłowego masę i czas (3,5 kcal/kg/h). Uzupełnij wagę w ustawieniach.

## Wersja z trenażerem

Aplikacja startuje z `index.html`. Do obsługi urządzeń użyj przeglądarki z Web Bluetooth i hostingu HTTPS. Test na komputerze można wykonać z katalogu aplikacji.

    python3 -m http.server 8000 --bind 127.0.0.1

Otwórz [aplikację](http://127.0.0.1:8000/). Przy wdrożeniu zastąp katalog kompletną nową paczką i sprawdź wersję w stopce. Numer wersji jest w `version.js`. Nie trzeba usuwać historii. Kod PWA i biblioteka map są przechowywane lokalnie po zainstalowaniu service workera. Nowe kafle mapy i zdjęcia satelitarne wymagają połączenia.

## Swobodna jazda online

1. Na ekranie głównym wybierz **Swobodna jazda**. Zaznacz punkt na mapie lub użyj **Moja pozycja**.
2. Naciśnij **Znajdź drogi**. Start jest dopasowywany do dostępnego odcinka w promieniu 250 m. Z listy wybierz kierunek i naciśnij **JEDŹ**.
3. Do 100 m przed skrzyżowaniem pojawiają się dostępne kierunki. Zielony przycisk oznacza wybrany wariant. Do skrzyżowania można zmienić decyzję. Domyślnie rower jedzie możliwie prosto, przy podobnych kątach preferuje kontynuację tej samej drogi. Na końcu ślepej uliczki automatycznie zawraca.
4. Wybierz **Menu → Zakończ trening**. Po zatwierdzeniu zapisu pokonana część trasy jest zapisywana lokalnie w **Rower** tak jak importowany GPX. Przycisk **Pobierz GPX** w podsumowaniu lub podglądzie trasy pozwala zapisać osobny plik. Sama pauza pozostawia trening do wznowienia.

Po pierwszym metrze u góry mapy pojawia się **Zawróć**. Możesz użyć przycisku w ruchu i na pauzie. Aplikacja sprawdza dostępność drogi w przeciwnym kierunku. Po pobraniu profilu zmienia dalszy przebieg trasy bez zerowania licznika. W razie błędu zachowuje dotychczasową trasę. Jeżeli w trakcie pobierania miniesz kolejny węzeł, naciśnij przycisk jeszcze raz. Zawrócenie zmienia kierunek jazdy, nie wyznacza drogi do startu.

Wykrycie braku internetu wyłącza kafelek i wstrzymuje bieżącą jazdę. Po powrocie sieci wybierz w menu **Start / wznów**. Jeżeli dane dalszej drogi nie są jeszcze gotowe, zaczekaj na pobranie i wznów ponownie. Niedostępność usług, ich limity lub blokada żądań z pliku lokalnego mogą uniemożliwić jazdę nawet przy aktywnym połączeniu. W przypadku blokady lokalnego pliku skorzystaj z wersji przez HTTP na localhost lub HTTPS.

`roads.js` odczytuje sieć dróg © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) z Overpass API w promieniu 1,5 km, a `roam.js` doczytuje kolejne obszary i wysokości z Open-Meteo. Usługi otrzymują odpowiednio współrzędne okolicy oraz punktów profilu. Dane o wysokości są przybliżone. To symulator do jazdy na trenażerze. Obsługuje podstawowe ograniczenia kierunkowe i zakazy skrętów przez pojedynczy węzeł. Może pomijać złożone ograniczenia, czasowe zamknięcia i przeszkody. Ronda są obsługiwane jako kolejne rozwidlenia.

## Mapa offline dla GPX

1. Będąc online, otwórz **Rower**, dodaj plik GPX lub otwórz zapisaną trasę. Jeśli brakuje wysokości, aplikacja pobierze je podczas importu.
2. W szczegółach trasy rozwiń **Mapa offline** i wybierz pas po każdej stronie śladu (500 m, 1 km lub 2 km). Dla mniejszego pakietu odznacz **Teren 3D**. Naciśnij **Przygotuj do jazdy offline** i zostaw podgląd otwarty do końca pobierania.
3. Po zapisie zobaczysz oznaczenie **✓ Offline** i rozmiar danych. Na liście w menu Rower pojawi się ta sama informacja o dostępności. Pakiet działa również po zmianie kierunku i punktu startu. Aby korzystać z niego przy aktywnym internecie, zaznacz **Używaj pobranej mapy**.
4. Odłącz internet i otwórz aplikację w tej samej przeglądarce. Wybierz trasę z oznaczeniem **✓ Offline**. Po kliknięciu **JEDŹ** rozpocznij pedałowanie.
5. W ustawieniach można zmienić wysokość wzniesień od płaskiego widoku po 3×. Domyślne 1,5× dotyczy tylko obrazu podczas jazdy. Profil i obciążenie nadal wynikają z GPX. W podglądzie oraz podsumowaniu mapa z terenem używa cieniowania. Rzeźba terenu jest przybliżona i może się różnić od profilu drogi, szczególnie na wiaduktach i w tunelach.

Pakiet obejmuje uproszczone drogi, lasy, tereny zabudowane i wodę, bez opisów ulic i zdjęć satelitarnych. Po odsunięciu kamery daleko od trasy widoczne są puste obszary. Szerokość pasa jest przybliżona, bo dane są pobierane jako całe obiekty i kafle wysokości. Etykieta pokazuje rozmiar zapisanych danych, transfer może być większy.

**Pobierz ponownie** zastępuje wcześniejszy pakiet dopiero po zakończeniu pobierania. **Usuń tylko mapę** zwalnia miejsce i zachowuje GPX. Usunięcie trasy usuwa również jej mapę. Przy braku miejsca lub problemach z usługami spróbuj węższego pasa, wersji 2D albo krótszego odcinka. Wyczyszczenie danych witryny może usunąć mapy. Pakiety są przechowywane oddzielnie od kopii JSON i po zmianie urządzenia wymagają przeniesienia lub ponownego pobrania. Przed wyjazdem sprawdź start bez sieci, zwłaszcza w wersji PWA, która wymaga wcześniejszego pełnego uruchomienia online.

Przy przygotowaniu pakietu uproszczone współrzędne GPX są wysyłane do [Overpass API](https://overpass-api.de/), a indeksy kafli wysokości do Amazon S3. Pobieranie zależy od dostępności usług i ich limitów. Przy większym wdrożeniu skonfiguruj własną instancję Overpass. Standardowe kafle z tile.openstreetmap.org nie są pobierane na zapas. Swobodna jazda nadal wymaga internetu.

Dane mapy © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) z AWS Open Data, [pełne informacje o źródłach](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers.

## Wybór kierunku

W podglądzie trasy wybierz **Od początku** lub **Od końca**. Po zmianie kierunku suwak wraca do zera, a znacznik pokazuje nowy start. Możesz jeszcze wskazać inny punkt na mapie albo suwakiem. Profil, przewyższenie, nachylenie, podjazdy i porównania z wcześniejszymi jazdami odpowiadają wybranemu kierunkowi. Oryginalny zapis trasy pozostaje bez zmian. Po ponownym otwarciu z listy aplikacja znów proponuje oryginalny kierunek.

## Mapa i jazda

- `maplayers.js` obsługuje podgląd, wybór startu, jazdę i podsumowanie. Mapa uliczna pochodzi z OpenStreetMap, zdjęcia satelitarne z Esri. W podsumowaniu kolor przejechanego śladu odpowiada strefie mocy.
- `bike.js` zawiera ustawienia kamery i rysowanie roweru. Wartości `RIDE_PITCH` i `SIDE_ANGLE` wyznaczają pochylenie i kąt widoku z boku. Po przełączeniu na **Widok 2D** kierunek pokazuje strzałka.
- Przesunięcie lub obrót mapy przerywa śledzenie. Podczas jazdy kamera wraca po 15 sekundach albo po kliknięciu **Wróć do pozycji**.
- `app.js` obsługuje urządzenia, GPX, jazdę i wykresy. `flow.js`, `ride.js`, `rides.js`, `hud.js` i `extend.js` obsługują nawigację, zapis, ducha i podjazdy. Eksport jest w `summary.js` i `image.js`.

## Aktualizacja kodu

Skrypty ładowane są w kolejności z `index.html`. Po zmianie bibliotek MapLibre odbuduj pakiet mapy z katalogu projektu. Wymaga Node.js i esbuild wyłącznie na etapie budowania.

    npm install --no-save --package-lock=false esbuild@0.28.2
    node tests/build.mjs

Skrypt tworzy `maplibre/local.js` z dostarczonych modułów MapLibre GL JS 6.23.1. Plik jest już przygotowany w paczce. Pliki Three.js pozostawiono w katalogu bibliotek. Aplikacja ich nie ładuje.

## Testy

    python3 -m pip install playwright pillow
    python3 -m playwright install chromium firefox
    python3 tests/return.py
    python3 tests/ux.py
    python3 tests/settings.py
    python3 tests/simulation.py
    python3 tests/sim_roads.py
    python3 tests/firefox.py
    python3 tests/smoke.py
    python3 tests/online.py
    python3 tests/studio.py
    python3 tests/targets.py
    python3 tests/plans.py
    python3 tests/roads.py
    python3 tests/features.py
    python3 tests/strength.py
    python3 tests/gym_plans.py
    python3 tests/coach.py
    python3 tests/atlas.py
    python3 tests/relief.py
    python3 tests/realism.py
    python3 tests/offline.py
    python3 tests/terrain.py

Test simulation.py otwiera bezpośrednio index.html. Domyślnie używa Firefoksa z WebGL 2. Zmienna CHROMIUM może wskazać plik wykonywalny Chromium. Test firefox.py wymaga sesji graficznej z WebGL 2. Korzysta z tymczasowej strony testowej z atrapą trenażera i sprawdza m.in. wybór startu, jazdę, śledzenie i podsumowanie. Test roads.py wykorzystuje kontrolowane odpowiedzi sieciowe. Obejmuje skrzyżowania, zawracanie, przejście offline, wznowienie, zapis GPX i doczytywanie sieci dróg. Testy nie potwierdzają działania na fizycznym trenażerze ani dostępności zewnętrznych usług.
