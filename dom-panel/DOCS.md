# Dom - panel domu

Panel domu w stylu ekranu Tesli i aplikacji Apple Home. Dane bierze na żywo z Home Assistant, niczego nie dubluje.
Jasny w dzień, ciemny 22:00-6:30 (albo na stałe); przycisk słońce/księżyc w górnym pasku przełącza tryb od ręki. Cztery style do wyboru: Klasyczny, Studio, Miękki (soft UI, wypukłe i wciśnięte kształty) i Kineskop (telewizor, zielony fosfor, wypukła szyba) - każde urządzenie wybiera w Ustawieniach. W Kineskopie są dwa telewizory (W ścianie, Esper) i trzy stopnie rybiego oka (Wyłączone, Lekkie, Mocne).

Osobny pulpit z ustalonym stylem: karta „Strona internetowa” z adresem `/local/dom-panel/start.html?style=studio` (Studio), `?style=soft` (Miękki) albo `/local/dom-panel/start.html?style=crt&tv=esper` (Kineskop w telewizorze Esper). Parametr `tv` przyjmuje `wall` albo `esper`.

Pełny ekran działa we wszystkich pulpitach HA: dodatek dodaje zasób Lovelace `/local/dom-panel/dom-fullscreen.js` z przyciskiem w górnym pasku. Na kontach bez uprawnień administratora (np. tablet) pełny ekran jest domyślnie włączony.

Kineskop ma własne dźwięki (Ustawienia → Dźwięki). Przeglądarka pozwala na dźwięk dopiero po pierwszym dotknięciu ekranu.

## Tablet i telefon

- **Tablet (poziomo):** po lewej dom z oświetlonymi piętrami i bramą, na dole dok z widokami i celem ogrzewania.
- **Telefon:** duży tytuł, kafelki jak w Apple Home, pasek widoków na dole.

## Widoki

- **Dom** - stan domu w jednym rzędzie, kamery, klimat, pralka, włączone światła, szkoła, energia, kalendarz.
- **Kamery** - dotknięcie otwiera kamerę na pełnym ekranie: szczypanie i dwuklik przybliżają, przesunięcie w bok zmienia kamerę, w dół zamyka. Migawka zapisuje zrzut w HA (przy przybliżeniu zapisuje widoczny kadr), pod obrazem są zdarzenia z Frigate, przy kamerze bramy jest suwak otwierania.
- **Światła** - piętra i pokoje z obszarów HA. Dotknięcie włącza, przytrzymanie otwiera jasność, barwę i kolor. „Wyłącz wszystkie” można cofnąć.
- **Klimat** - tarcza celu ogrzewania, pokoje względem celu, pompa ciepła, wykres 24 h z tanimi strefami.
- **Energia** - strefy G12w, pobór, koszt z cen w HA, kto teraz bierze prąd.
- **Szkoła** - plan lekcji z mobiDziennika, zmiany, sprawdziany, oceny.
- **System** (tylko admin) - baterie, czujniki, aktualizacje, niedostępne encje, automatyzacje.
- **Ustawienia** - wygląd, tablet na ścianie, encje dla panelu (admin).

## Tablet na ścianie

W **Ustawienia › Tablet na ścianie**: wygaszacz (zegar, pogoda, plan dnia), alert „Ktoś przy bramie” (kamera na pełny ekran, gdy Frigate wykryje osobę lub auto) i nocne przyciemnianie. Adres z `?kiosk=1` włącza to od razu.

## Zrzuty z kamer

Zapisują się w `/media/dom-panel/<kamera>/` - widać je w **Media** w HA i w widoku Kamery, skąd można je udostępnić.

## Zdarzenia Frigate

Panel czyta zdarzenia przez integrację Frigate w HA (instancja z kamery, zwykle `frigate`) i co kilka sekund sprawdza nowe - alert z bramy działa także wtedy, gdy czujniki Frigate przez MQTT są niedostępne. Miniatury i klipy idą przez adresy powiadomień integracji.

## Jako pulpit

Dodatek publikuje stronę `/local/dom-panel/start.html`. Pulpit z widokiem typu **Panel** i jedną kartą **Strona internetowa**:

```yaml
type: iframe
url: /local/dom-panel/start.html
```

## Uprawnienia

Rodzina może włączać światła, bramę, sceny, zmieniać cel ogrzewania i robić zrzuty. Tryb ogrzewania, automatyzacje, System i encje panelu są tylko dla administratorów HA.
