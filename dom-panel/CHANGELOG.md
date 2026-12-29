## 0.2.87
- Media: aplikacja na ekranie (Netflix, YouTube) odczytywana z app_name telewizora, a gra na Xboxie ze source tylko wtedy, gdy na ekranie jest wejscie HDMI. Wczesniej gra "Xbox" w tle zawyzala czas Xboxa podczas ogladania streamingu.

## 0.2.86
- Media: czas sesji liczony z last_updated (zmiana tytulu gry nie zmienia last_changed), dzieki temu gry i filmy maja poprawne godziny.

## 0.2.85
- Media: pelna historia atrybutow telewizora (tytuly gier i filmow), nie tylko zmiany stanu wlaczony/wylaczony.

## 0.2.84
- Podlogowka: czytelniejsze osie wykresow (pelne stopnie, godziny na osi czasu).

## 0.2.83
- Podlogowka: nowa sekcja "Analizy i wykresy" - wskazniki (KPI), tabela temperatur podlogi w pomieszczeniach z mozliwoscia dopisywania pomiarow, wykres podlogi w czasie, wykres temperatury powietrza z 4 dob (salon, sypialnia, pokoj Stasia) ze znacznikiem zmiany limitu zasilania, mapa cieplna powrotow petli B, wykres powrotow w czasie i slupki roznicy zasilanie-powrot oraz wnioski.

## 0.2.82
- Media: Netflix, Disney+, Prime Video i inne aplikacje rozpoznawane tez po nazwie zrodla (nie tylko po nazwie pakietu), z tytulem filmu gdy telewizor lub Chromecast go podaje. Ekrany startowe i HDMI nie sa liczone jako ogladanie.

## 0.2.81
- Nowa zakladka "Media": dokladne sesje telewizora - gry na Xboxie (tytul, od-do, czas), filmy na YouTube (tytul, kanal) i inne aplikacje, os doby, wykres dzien po dniu, ranking tytulow, podsumowania. Do kazdej sesji mozna przypisac osoby (dzieci); liste osob mozna edytowac. Zapis przypisan na serwerze (media.json).

## 0.2.80
- Podlogowka: nowa sekcja "Dziennik i analizy" - archiwum pomiarow (sesje z tabela zasilanie/powrot/roznica i automatycznym komentarzem), os czasu zmian, obserwacji i wnioskow z mozliwoscia dopisywania wpisow. Przy pierwszym otwarciu wpisuje dane z 27.12 (pomiary B-1..B-8, przeplywy 0,5 l/min, temperatury podlogi).

## 0.2.79
- Wygaszacz mozna wylaczyc dla wszystkich urzadzen do wskazanej daty (ustawienie saver_off_until, ms).

## 0.2.78
- Pokaz M: komunikat glosowy jako plik mp3 z TTS Home Assistanta (polski), zamiast syntezy przegladarki.

## 0.2.77
- Pokaz M: zamiast piknięc komunikat glosowy na tablecie ("Uwaga! Wykryto intruza przed domem"); piknięcia tylko gdy przegladarka nie ma syntezy mowy.

## 0.2.76
- Pokaz M: powiekszenie na caly ekran po 1 s od startu filmu w malym okienku.

## 0.2.75
- Pokaz M: komunikat UWAGA intruz + piknięcia na tablecie (bez Nest), film najpierw w malym podgladzie na kafelku kamery, po ok. 5 s plynnie powieksza sie na caly ekran.

## 0.2.74
- Pokaz M: kamera otwiera sie na zywo, piknięcia, 6 s pauzy, potem filmik w rozdzielczosci kamery (4K 16:9) nalozony na obraz bez czarnej klatki.

## 0.2.73
- M: tylko trzy piknięcia (bez komunikatu o intruzie), potem filmik.

## 0.2.72
- Przyciski E i M w Ustawieniach lepiej widoczne.

## 0.2.71
- Pokaz swiateczny: ukryte przyciski E i M na dole Ustawien (administrator). M: alarm "Wykryto intruza przed domem" + 3 szybkie sygnaly, potem filmik Mikolaja na kamerze przed domem i powrot do obrazu na zywo; filmik zapisuje sie w galerii jako "Mikolaj". E: Elfy (wgraj app/www/santa/elfy.mp4). Pokaz idzie na wszystkich otwartych panelach.
- Galeria obsluguje teraz filmy mp4.

## 0.2.70
- Podłogówka: drugi rząd odczytów - tryb pompy, moc, woda użytkowa, dogrzewanie wody, godziny pracy, prąd i cena dziś, COP.

## 0.2.69
- Podłogówka: gdy brak przepływu docelowego, status pętli liczy się z temperatury powrotu (wyrównanie po różnicy zasilanie-powrót).

## 0.2.68
- Podłogówka: oznaczenia pętli A-1, B-1, C-1 (A parter, B 1 piętro, C 2 piętro).

## 0.2.67
- Nowy widok „Podłogówka”: animowany schemat rozdzielaczy (parter, 1 i 2 piętro, po 10 pętli), przepływy, zawory, etykiety i wzór na temperaturę zasilania. Adres: /local/dom-panel/podlogowka.html

## 0.2.66
- Poprawka wydania 0.2.65: serwer podawał starą wersję, więc przeglądarki trzymały stary panel i nie pokazywały stylu „Miękki” ani przycisku słońce/księżyc.

## 0.2.65
- Nowy styl „Miękki” (soft UI): wypukłe karty i przyciski, wciśnięte pola, suwaki i włączone kafelki, jedna jasna powierzchnia. Działa w trybie jasnym i ciemnym.
- Przycisk słońce/księżyc w górnym pasku (i w nagłówku telefonu) przełącza jasny i ciemny od ręki; „Auto” nadal w Ustawienia › Kolory.
- Pulpit ze stałym stylem: `?style=soft`.

## 0.2.64
- Brama: ostrzeżenie „nie wiem, czy jest zamknięta” na pulpicie, gdy po sygnale czujnik nie potwierdził ruchu (input_boolean.brama_stan_niepewny).

## 0.2.63
- Sterowanie kamerą psa: pierścień z czterema kierunkami (zakładka Fika i pełny ekran). Krótkie dotknięcie = mały krok (STOP liczony na serwerze po 350 ms, bez opóźnień telefonu), przytrzymanie = obrót do puszczenia. Jedno stałe połączenie z Frigate zamiast nowego przy każdym ruchu.
- Pulpit i Kamery: zarezerwowane miejsce „Tył domu” na kolejną kamerę (znika, gdy kamera pojawi się we Frigate; ustawienie cam_slots).
- Kamery zewnętrzne: temperatura na zewnątrz na obrazie i w podglądzie pełnoekranowym (kamery w domu bez niej; ustawienie cams_inside).

## 0.2.62
- Serwer: pobieranie modeli wykrywania YOLOv9 dla Frigate (z gałęzi frigate-models, z kontrolą SHA-256) do /media/frigate-models - tylko administrator.

## 0.2.61
- Pełny ekran kamery psa: strzałki obrotu po lewej (przytrzymaj, żeby obracać).
- Fika: wykrycie „kot” liczy się jako Fika bez dopisku - model myli szczeniaka z kotem.

## 0.2.60
- Fika: strzałki obrotu pojawiają się w ciągu 30 s od ustawienia ONVIF we Frigate.

## 0.2.59
- Podgląd kamery na żywo: przycisk „Posłuchaj” / „Wycisz” - dźwięk z mikrofonu kamery (gdy obraz idzie przez WebRTC i kamera wysyła dźwięk). Start zawsze wyciszony.

## 0.2.58
- Nowa zakładka „Fika” (pies w salonie): podgląd kamery, obrót i przybliżenie (przytrzymaj strzałkę), raport nocy z Frigate - ile razy wstawała, ile była w ruchu, najdłuższy spokój, wizyty ludzi, wykres ruchu co 5 minut i zdjęcia z przebudzeń.
- Dane bez MQTT: serwer pyta API Frigate (zdarzenia, oś czasu obiektu, aktywność ruchu), obrót kamery przez websocket Frigate z automatycznym STOP po 4 s.

## 0.2.57
- Usunięta karta „Logowanie kamer” - kamery i ich hasła dodaje się bezpośrednio we Frigate (kreator „Dodaj nową kamerę”).

## 0.2.56
- System: karta „Logowanie kamer” (admin) - login i hasło kamery wpisane w panelu trafiają prosto w strumienie go2rtc we Frigate, potem restart Frigate. Hasło nie jest zapisywane w panelu ani w logach.

## 0.2.55
- Przycisk dzwonka i inne piloty: „niedostępny” to u nich sen do naciśnięcia, nie rozładowanie - znikają z „Baterie do wymiany” i „Niedostępne”, bez ostrzeżenia „brak kontaktu”.
- Bateria dzwonka z ostatniej znanej wartości (sensor.dzwonek_bateria_przycisku, jeśli jest); ostrzeżenie dopiero poniżej 25%.

## 0.2.54
- Błędy urządzeń po polsku: zgubione polecenie Zigbee pokazuje „Urządzenie nie odpowiedziało (słaby zasięg) - spróbuj jeszcze raz” zamiast angielskiego komunikatu.

## 0.2.53
- Ekran-głośnik: bufor 3 s (wcześniej 0,25 s) - koniec przerw przy grze przez internet.
- Muzyka: wybór „Dźwięk z: głośnik Bluetooth / ekran”. Automate na tablecie odpytuje http://<HA>:8099/bt?panel=<nazwa> i łączy lub rozłącza głośnik, gdy ekran gra.

## 0.2.52
- Ekran-głośnik: gdy przeglądarka trzyma dźwięk zablokowany (nikt nie dotknął ekranu od załadowania), karta Muzyka pokazuje przycisk „Dotknij, żeby włączyć dźwięk”.

## 0.2.51
- Ekran-głośnik: diagnostyka dla administratora (api/spkdiag) - połączenie, odtwarzanie, format, czy przeglądarka odblokowała dźwięk po dotknięciu.

## 0.2.50
- Muzyka: „Odtwarzaj” przy pustej kolejce puszcza ostatnio grany utwór (wcześniej Music Assistant nic nie robił).

## 0.2.49
- Muzyka: nowy ekran-głośnik od razu pojawia się w „Gra na” (wcześniej panel nie znał nowej encji do odświeżenia).
- Serwer: po zmianach w rejestrze encji HA panel dostaje świeży rejestr.

## 0.2.48
- Ten ekran gra muzykę: w spk_users można podać nazwę głośnika (np. "tablet2:Tablet").

## 0.2.47
- Muzyka: na liście „Gra na” wyłączone ekrany-głośniki pokazują się tylko, gdy są włączone z HA (spk_users) albo to ten ekran.

## 0.2.46
- Ten ekran gra muzykę: można to włączyć z HA dla całego konta (ustawienie spk_users), bez dotykania ekranu; przełącznik na ekranie nadal ma pierwszeństwo.

## 0.2.45
- Ten ekran gra muzykę: w Ustawieniach ekranu można włączyć odtwarzanie muzyki z Music Assistant na tym urządzeniu (Sendspin, przez serwer panelu). Ekran pojawia się w Music Assistant jako „Panel - <użytkownik>”; z połączonym głośnikiem Bluetooth dźwięk idzie na niego.
- Muzyka: wybór „Gra na” (ekrany-głośniki i odtwarzacz z Ustawień), przeniesienie kolejki przy zmianie; „Ostatnio grane” z ponownym odtworzeniem, gdy nic nie gra.
- Biblioteka Sendspin JS (Apache-2.0) w www/vendor.

## 0.2.44
- Muzyka: Twoje playlisty na górze listy, automatyczne playlisty Music Assistant po polsku pod nagłówkiem „Automatyczne”.

## 0.2.43
- Muzyka: karta na pulpicie i arkusz dla odtwarzacza Music Assistant (np. Apple Music) - teraz gra, pauza, poprzedni/następny, losowo, głośność, radio na podstawie utworu; zakładki Playlisty, Szukaj, Ostatnio, Radio. Odtwarzacz wybiera się w Ustawieniach (rola „Muzyka: odtwarzacz”).
- Serwer panelu: wyniki usług z odpowiedzią (wyszukiwanie, biblioteka) i pośrednik okładek z Music Assistant.
- Odtwarzacze Music Assistant nie dublują się na karcie mediów.

## 0.2.42
- Szkoła: cztery części - Lekcje (plan na najbliższy dzień albo wybrany dzień tygodnia, zmiany w planie, oceny), Zadania (wszystkie zadania domowe, zrobione na końcu), Sprawdziany (wszystkie zapowiedziane), Wiadomości (wiadomości z dziennika, rozwijane, nowe oznaczone kropką).
- Chipy „sprawdzian wkrótce” i „wiadomość ze szkoły” otwierają od razu właściwą część.
- Choinka: tylko w panelu bocznym obok domowników (duża, dotknięcie zapala lub gasi); szybkie przyciski i karta gniazdka bez zmian.
- Powitanie bez imienia.

## 0.2.41
- Choinka: przycisk z choinką w szybkich przyciskach pulpitu - jedno dotknięcie zapala lub gasi. Zapalona ma migające kolorowe lampki i świecącą gwiazdę, zgaszona - lampki bez światła. Ta sama choinka na karcie i w arkuszu gniazdka.
- Szybkie przyciski: przy więcej niż 5 na wąskim ekranie układają się w dwa rzędy po 3.

## 0.2.40
- Dzwonek: zamiast „wymień baterię” panel pisze, od kiedy nie ma kontaktu z przyciskiem, i podpowiada, żeby go nacisnąć. O słabej baterii mówi tylko wtedy, gdy HA zna jej poziom.

## 0.2.39
- Pulpit: karta „Światła” pokazuje wszystkie światła ze wszystkich pięter, zapalone i zgaszone, w kolejności piętro → pokój → nazwa. Przy więcej niż 12 światłach pierwszeństwo mają zapalone i niedawno zgaszone, a link pokazuje, ile jeszcze jest.

## 0.2.38
- Światła: gniazdka IKEA GRILLPLATS nie są już brane za grill - światło podłączone przez takie gniazdko znów jest widoczne.

## 0.2.37
- Pulpit: karta „Światła” pokazuje też światła zgaszone w ostatnich 2 godzinach - kafelek nie znika po zgaszeniu, stała kolejność wg pomieszczenia.
- Encje ukryte w HA (np. zasilanie lamp z własnym czujnikiem ruchu) nie pojawiają się w panelu i nie są gaszone przyciskiem „Wyłącz”.

## 0.2.36
- Choinka: zużycie prądu z licznika gniazdka - dziś, ostatnie 7 dni, od podłączenia, z kosztem wg G12w; słupki dzienne w Wh.
- Karta choinki pokazuje dzisiejsze zużycie i koszt; węższy układ na telefonie.

## 0.2.35

- Odstęp między liczbą a jednostką w ustawieniach (np. „3 min”, „0,59 zł”).

## 0.2.34

- Choinka (gniazdko Matter): karta na stronie głównej z dużym przyciskiem zapal/zgaś, mocą i informacją „zgaśnie o / zaświeci o”; w arkuszu harmonogram (włączaj i wyłączaj automatycznie) i godziny ±30 min. Działa z każdego ekranu. Wymaga `input_boolean.choinka_harmonogram`, `input_datetime.choinka_wlacz` / `_wylacz` i automatyzacji `choinka_harmonogram`.
- Garaż: obecność z czujnika w garażu („w garażu ktoś jest / nikogo”, od kiedy) w arkuszu bramy, na wygaszaczu i jako znacznik „Ktoś w garażu”; przełącznik „Zamykaj automatycznie” i czas bez nikogo w garażu (1-30 min) - `input_boolean.garaz_auto_zamykanie`, `input_number.garaz_czas_bez_ruchu`.

## 0.2.33

- Karta Xbox na stronie głównej: okładka i nazwa gry, co się dzieje w grze, kto gra; przyciski pauza/graj, głośność, wyciszenie, wyłącz (albo „Włącz”, gdy konsola śpi). Arkusz z grafiką gry, gamerscore i wolnym miejscem na dysku konsoli.
- Xbox nie dubluje się już w karcie odtwarzaczy.

## 0.2.32

- Karta pralki: przy opóźnionym starcie pisze „czeka na opóźniony start”, a przy pauzie „wstrzymana” zamiast „nic się nie pierze”.

## 0.2.31

- Nowa zakładka „Ogrzewanie” (tylko administrator): tryb ogrzewania domu (bez HA / do temperatury / w taniej strefie), cel, obniżenie w przerwie, termostat w przerwie, histereza; ciepła woda (tryb dogrzewania, tylko w taniej strefie, minimum awaryjne, „Podgrzej wodę”); taryfa G12w (strefy, weekend, ceny kWh); praca pompy (sprężarka, starty, grzanie wody, grzałka). Przejście także z karty pompy w „Klimacie”.
- Karta odkurzacza na stronie głównej (stan, bateria, ostatnie sprzątanie, Sprzątaj / Pauza / Do bazy) i arkusz z trybem, siłą ssania, mopem, mapą i konserwacją (szczotki, filtr, czujniki, sitko). Problemy stacji i błędy trafiają do paska stanu.
- Pralka: program i drzwi na karcie, przyciski Start / Pauza / Wznów / Stop (także „Anuluj start” przy opóźnionym starcie), w arkuszu wybór programu i blokada przed dziećmi.
- Rodzina (np. tablet) może wybrać program pralki i tryb odkurzacza.

## 0.2.30

- Otwarte drzwi i okna na każdym ekranie: pomarańczowy znacznik „Otwarte: …” na stronie głównej i w pasku stanu, na wygaszaczu osobna pozycja z czasem („Drzwi tarasowe - otwarte · 7 min temu”), krótki komunikat w chwili otwarcia.
- Arkusz „Drzwi i okna” (dotknięcie znacznika): wszystkie czujniki otwarcia ze stanem. Brama garażowa zostaje przy swoim alarmie, wejścia modułów przekaźnikowych nie są liczone jako czujniki.

## 0.2.29

- Ustawienia → „Głośnik w salonie”: głośność komunikatów na Nest Mini (20-100%) i przycisk „Sprawdź głośność”. Działa z każdego ekranu, także z tabletu. Wymaga pomocnika `input_number.glosnosc_glosnika` i skryptu `script.glosnik_test`.
- Listy encji w Ustawieniach nie wychodzą już poza kartę.

## 0.2.28

- Dzwonek w panelu: przycisk „Dzwonek” na stronie głównej (obok Bramy) i znacznik „Dzwonek · kiedy” po ostatnim dzwonku.
- Arkusz dzwonka: ostatnie zdjęcie spod bramy z opisem AI, historia 15 dzwonków ze zdjęciami, stan przycisku i baterii, kamera na żywo, próbny dzwonek (z potwierdzeniem).
- Gdy ktoś dzwoni: na każdym ekranie z panelem Dom kamera z bramy na pełny ekran, czerwony pasek „Ktoś dzwoni do bramy” i karta, która po chwili pokazuje zdjęcie i opis. Ustawienia → „Ktoś dzwoni” wyłącza okno na danym urządzeniu (wtedy tylko komunikat).

## 0.2.27

- Ciemny wygaszacz przez całą dobę: czarne tło i białe cyfry (Ustawienia → Ciemny wygaszacz; wyłączony = stary tryb ciemny tylko nocą).
- Bez szarego tekstu: opisy, etykiety i nieaktywne zakładki są czarne w jasnym motywie i białe w ciemnym (Klasyczny i Studio). Kineskop bez zmian.
- Napis na suwaku garażu na wygaszaczu jest znów czytelny.

## 0.2.26

- Dźwięk delikatnego pikania bramy (`/media/dom-panel-dzwieki/brama-pikanie.mp3`) dla automatyzacji HA - dodatek kopiuje go do mediów przy starcie.

## 0.2.25

- Wygaszacz: suwak „Przesuń, aby otworzyć garaż” / „zamknąć garaż” na dole ekranu. Przesunięcie (nie samo dotknięcie), żeby nie otworzyć przypadkiem; wygaszacz zostaje, a stan garażu od razu się zmienia. Dotknięcie gdzie indziej dalej budzi panel.

## 0.2.24

- Wygaszacz nocą (22:00-6:30): odwrócone kolory - czarny ekran i jasne cyfry w każdym stylu, także przy jasnym motywie. W Kineskopie znika wtedy jasna obudowa telewizora, więc cały ekran jest czarny. Wyłącznik w Ustawieniach (Tablet na ścianie).

## 0.2.23

- Baterie do wymiany: bez mylącej godziny (HA zeruje ją przy restarcie), powtórzone nazwy raz, przycisk dzwonka na górze listy.

## 0.2.22

- Baterie do wymiany: uwzględnia czujniki baterii oznaczone w HA jako diagnostyczne (większość urządzeń Zigbee).

## 0.2.21

- Dzwonek: gdy przycisk dzwonka przestanie odpowiadać, status domu pokazuje „Dzwonek przy bramie nie działa - wymień baterię” (na wszystkich ekranach, także na tablecie). Przy baterii poniżej 25% ostrzeżenie z procentem.
- System: „Baterie do wymiany” pokazuje też urządzenia na baterie, które w ostatnich 14 dniach przestały odpowiadać (najczęściej rozładowane). Telefony pominięte.

## 0.2.20

- Pełny ekran we wszystkich pulpitach HA (Domek, Szkoła, Tablet, Mapa...): dodatek sam dodaje zasób Lovelace `/local/dom-panel/dom-fullscreen.js`. W górnym pasku każdego pulpitu jest przycisk pełnego ekranu, a w pełnym ekranie w lewym górnym rogu zostają dwa małe przyciski: menu HA i wyjście. Ustawienie wspólne z panelem Dom.

## 0.2.19

- Przycisk pełnego ekranu w lewym górnym rogu panelu (we wszystkich pulpitach: Dom, Dom Studio, Dom Esper). Włącza i wyłącza pełny ekran HA, a gdy przeglądarka pozwala, także jej pełny ekran.

## 0.2.18

- Pełny ekran: widoczny przycisk menu HA (☰) w lewym górnym rogu panelu - jedno dotknięcie wysuwa menu HA.
- Przytrzymanie godziny działa też na dotyku (Android przerywał gest zaznaczaniem tekstu).

## 0.2.17

- Pełny ekran: stan menu HA czytany z HA (nie z pamięci przeglądarki), więc wyłączenie pełnego ekranu poprawnie przywraca menu.

## 0.2.16

- Własny pełny ekran w HA (Ustawienia → Tablet na ścianie): chowa menu HA po lewej i górny pasek pulpitu. Domyślnie włączony na kontach bez uprawnień administratora (tablet), wyłączony na koncie administratora.
- Wyjście do menu HA zawsze dostępne: przytrzymaj godzinę w lewym górnym rogu panelu albo „Otwórz menu” w Ustawieniach. Inne strony HA mają normalny górny pasek.

## 0.2.15

- Po każdej aktualizacji dodatek dopisuje numer wersji do adresu panelu w pulpitach HA (karta „Strona internetowa”). HA trzyma pliki z /local/ w pamięci przeglądarki, więc tablet brał starą stronę startową.
- Komunikat błędu na stronie startowej mówi, na którym kroku i na jakim koncie się nie udało.

## 0.2.14

- Konto bez uprawnień administratora (np. tablet) znowu otwiera panel w pulpicie. Nowe HA pozwala tworzyć sesję ingress przez `supervisor/api` tylko administratorom, więc karta, strona startowa i podtrzymanie sesji używają teraz poleceń `supervisor/ingress/*` (dla starszego HA zostaje dawna droga).

## 0.2.13

- Kineskop: własne dźwięki terminala, generowane w przeglądarce (bez nagrań): klawisze i przełączniki, przejście między widokami, seria pisków przy przybliżaniu kamery, migawka z „wydrukiem”, trzask i buczenie lampy przy włączeniu i wyjściu z wygaszacza, dwutonowy alarm przy otwieraniu garażu i alercie z bramy.
- 22:00-6:30 grają tylko alarmy, ciszej. Wyłącznik w Ustawieniach (Dźwięki).

## 0.2.12

- Wygaszacz zawsze pokazuje stan garażu: „Garaż zamknięty” na zielono, a otwarty miga na czerwono razem z czerwoną ramką wokół ekranu (także nocą). Zmiana bramy od razu odświeża wygaszacz.

## 0.2.11

- Lewa kolumna zamiast schematu domu: pogoda teraz i prognoza na 5 dni (z encji pogody), domownicy (kto w domu, kto poza), najbliższe wydarzenia z kalendarzy HA. Schemat domu można przywrócić w Ustawieniach (Lewa kolumna).
- Lewą kolumnę można schować przyciskiem w lewym górnym rogu albo w Ustawieniach. Każdy pulpit (Dom, Dom Studio, Dom Esper) pamięta to osobno.
- Ikony pogody: częściowe zachmurzenie, wiatr, deszcz, śnieg, mgła, burza.

## 0.2.10

- Podgląd HD: po przełączeniu na WebRTC wyłączony MJPEG nie wraca już na ekran.

## 0.2.9

- Podgląd kamery: zamknięcie (X) i przycisk aparatu na obrazie są zawsze widoczne, także gdy reszta przycisków się schowa. Ruch myszy pokazuje przyciski.
- Poprawka: kliknięcie w obraz pokazywało i od razu chowało przyciski, przez co nie dało się zamknąć podglądu myszą.
- Obraz w pełnej rozdzielczości przez WebRTC (główny strumień kamery z go2rtc). MJPEG pokazuje obraz od razu, a po połączeniu WebRTC obraz staje się ostry („NA ŻYWO · HD”).
- Zdjęcie z podglądu HD zapisuje klatkę w pełnej rozdzielczości (z przybliżeniem: wycięty kadr).

## 0.2.8

- Pulpit może mieć styl i telewizor na stałe: adres karty `/local/dom-panel/start.html?style=studio` albo `?style=crt&tv=esper`. Takie pulpity nie zmieniają ustawień urządzenia w pozostałych.

## 0.2.7

- Kineskop: układ liczony od rozmiaru ekranu telewizora, nie okna przeglądarki - kolumny Klimatu i boczny panel nie wychodzą poza szybę.

## 0.2.6

- Kineskop: drugi telewizor „W ścianie” (wbudowany w metalowy panel) obok „Esper”. Wybór w Ustawieniach, osobno na każdym urządzeniu.
- Rybie oko jak na prawdziwym kineskopie: środek obrazu prosty i ostry, wygina się tylko pas przy brzegach. Trzy stopnie: Wyłączone, Lekkie, Mocne.
- Linie obrazu w pikselach ekranu, poza wygięciem i skalowaniem - bez prążków i fal.
- Telewizor dopasowuje się do okna tak, żeby zawsze była widoczna szyba i tabliczka esper.
- Wiersze Ustawień zawijają przełączniki na wąskim ekranie.

## 0.2.5

- Długie nazwy encji (System, Niedostępne encje) zawijają się w karcie zamiast wychodzić poza ekran.

## 0.2.4

- Kineskop: widać cały telewizor razem z tabliczką esper pod ekranem.
- Rybie oko jako wybrzuszenie szyby: ramki zostają prostokątne i symetryczne, wygina się tylko przy brzegach.
- Dom na ekranie głównym jako rysunek techniczny: linie fosforu, okna w bursztynie, siatka, poziomy pięter, skan.
- Kafel Klimat nie nachodzi na sąsiedni kafel przy wąskim ekranie.

## 0.2.3

- Trzeci styl: Kineskop. Na szerokim ekranie panel siedzi w szybie telewizora przyciętego do brzegów strony, na telefonie w zaokrąglonym kineskopie.
- Zielony fosfor (VT323 i IBM Plex Mono), bursztyn dla świateł i ostrzeżeń, linie obrazu, winieta, odblask szyby.
- Rybie oko: obraz wygięty jak na wypukłym kineskopie (do wyłączenia w Ustawieniach).

## 0.2.2

- Historia dłuższa niż doba (słupki energii z 8 dni) pobierana w całości.
- Lista „Kto teraz bierze prąd” bez mocy znamionowych.

## 0.2.1

- Kamera na żywo prosto z HA (MJPEG z tokenem kamery) - obraz od razu, bez opóźnienia HLS.
- Miniatury, klatki i klipy zdarzeń Frigate prosto z integracji.
- Energia z licznika kWh pompy (koszt dzienny wg stref G12w, słupki 8 dni) zamiast mocy znamionowej.

## 0.2.0

- Nowy wygląd w stylu Tesla i Apple w miejsce motywów Jasny i Kineskop: jasny w dzień, ciemny nocą.
- Tablet: dom z oświetlonymi piętrami i bramą, dok z celem ogrzewania. Telefon: kafelki jak w Apple Home.
- Kamera na pełnym ekranie: zoom gestami, przełączanie kamer, zrzuty do `/media/dom-panel` (z kadrem przy zoomie), zdarzenia Frigate, suwak bramy.
- Światła: przytrzymanie otwiera jasność, barwę i kolor; „Wyłącz wszystkie” z cofnięciem.
- Klimat: tarcza celu, pokoje względem celu, wykres 24 h.
- Wychodzę i Dobranoc: lista do sprawdzenia i jeden przycisk.
- Tablet na ścianie: wygaszacz, alert „Ktoś przy bramie”, nocne przyciemnianie.
- Drugi styl do wyboru na każdym urządzeniu: Studio (grafit, mocne nagłówki Geist, gradientowe karty).
- Zdarzenia Frigate na żywo prosto z Frigate (alert z bramy działa także bez czujników MQTT).
- Szkoła: odwołane lekcje i zastępstwa, plecak na jutro, zadania, oceny do poprawy, punkty.
- Telewizor na stronie głównej, przycisk „Podgrzej wodę”, przełączniki pompy dla admina.
- Gdy urządzenie nie wykona polecenia, panel wraca do prawdziwego stanu i mówi o tym.
- Panel w pulpicie sam podtrzymuje sesję.

## 0.1.6

- Pulpity działają na zwykłej karcie „Strona internetowa” (`/local/dom-panel/start.html?theme=a|b`) - bez własnego zasobu, także w aplikacji na telefonie bez przeładowania.
- Panel sam podtrzymuje sesję, gdy jest osadzony w pulpicie.

## 0.1.5

- Karta pulpitu `custom:dom-panel-card` (motyw `a` albo `b`), publikowana do `/local/dom-panel/`. Panel działa jako zwykły pulpit HA.

## 0.1.4

- Ciśnienie instalacji tylko z czujnika w barach; CWU z aktualnej temperatury, nie z zadanej.

## 0.1.3

- Średnia 0° z szablonu ignorowana, gdy czujniki pokojowe nie odpowiadają; informacja o tym w pasku stanu.

## 0.1.2

- Po aktualizacji tablet i telefony od razu dostają nową wersję (bez starego cache).

## 0.1.1

- Średnia temperatura z termostatu, gdy czujniki pokojowe są niedostępne.
- Pralka: stany Home Connect po polsku, lepszy wybór encji.
- Lista świateł bez drukarki i wskaźników.

## 0.1.0

- Pierwsza wersja: panel rodziny (Start, Pokoje, Kamery, tryb nocny) i panel admina (Ciepło, Energia, Światło i pokoje, System).
- Dwa motywy do wyboru na każdym urządzeniu: Jasny i Kineskop.
- Encje wykrywane automatycznie, z możliwością podmiany w Ustawieniach.
