# Dom - panel rodziny i admina

Prosty panel domu w menu bocznym Home Assistant. Dane bierze na żywo z HA, niczego nie dubluje.

## Widoki

- **Rodzina:** Start (ciepło, szkoła, pralka, brama, światła, kamera, sceny), Pokoje (piętra i obszary z HA), Kamery. Na tablecie w motywie Jasnym między 22:00 a 6:30 włącza się ekran nocny.
- **Admin** (tylko użytkownicy HA z uprawnieniami administratora): Ciepło, Energia (G12w), Światło i pokoje, System, Ustawienia.

## Motywy

Każde urządzenie wybiera motyw osobno (ikona palety w nagłówku albo Admin › System › Wygląd):

- **Jasny** - spokojny, czytelny, z trybem nocnym.
- **Kineskop** - zielony fosfor, linie obrazu, animacje. Efekty można wyłączyć w Admin › System.

## Encje

Panel sam wykrywa encje (temperatury z obszarów, pralka, brama `cover`, kamera, pompa EMS-ESP, mobiDziennik, ceny G12w).
Jeśli coś wykrył źle, w **Admin › Ustawienia** wybierasz właściwą encję. Pokoje i piętra biorą się z obszarów i pięter HA.

## Jako pulpit

Dodatek publikuje kartę `/local/dom-panel/dom-panel-card.js`. Dodaj ją w **Ustawienia → Pulpity → Zasoby** (Moduł JavaScript), utwórz pulpit z widokiem typu **Panel** i jedną kartą:

```yaml
type: custom:dom-panel-card
theme: a   # a = Jasny, b = Kineskop
```

## Uprawnienia

Rodzina może włączać światła, bramę, sceny i zmieniać cel ogrzewania. Tryb ogrzewania, ustawienia i widoki admina są tylko dla administratorów HA.
