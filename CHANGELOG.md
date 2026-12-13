# Changelog

Format zgodny z [Keep a Changelog](https://keepachangelog.com/pl/1.1.0/), wersjonowanie [SemVer](https://semver.org/lang/pl/).

## [0.2.0] – 2026-12-13 – Etap 2 (praca w terenie)

### Dodano
- Kalendarz zleceń: widok dnia i tygodnia (od poniedziałku), przechodzenie między okresami, dodanie zlecenia na wybrany dzień.
- Przypomnienia: baner „dziś / jutro” na liście zleceń, powiadomienie godzinę przed terminem (gdy aplikacja działa), przycisk „Dodaj do Kalendarza Google” i plik .ics z alarmem 60 min.
- Cennik usług i materiałów (cena netto, j.m., stawka VAT).
- Szablony zleceń z pozycjami z cennika; nowe zlecenie z szablonu wypełnia tytuł, opis, godziny, cenę i pozycje wyceny.
- Wyceny PDF z logo, pozycjami i ważnością oferty; statusy: robocza / wysłana / zaakceptowana / odrzucona.
- Faktury VAT (płatnik VAT) lub rachunki bez VAT (zwolnienie art. 113): numeracja wg formatu z resetem co miesiąc lub rok, data sprzedaży, termin i forma płatności, numer konta, zestawienie VAT wg stawek, kwota słownie, wpłaty częściowe i „opłacone”, oznaczenie „po terminie”.
- Faktura z wyceny jednym przyciskiem; materiały z kosztów zlecenia jako pozycje.
- Lista należności (do zapłaty od klientów) w Statystykach.
- Udostępnianie PDF przez menu Androida (WhatsApp, Gmail, SMS/MMS…) z zapasowym pobraniem pliku. PDF tworzony offline, czcionka Liberation Sans (polskie znaki).
- Protokół odbioru z podpisem klienta palcem na ekranie (bez zastrzeżeń / z zastrzeżeniami) i PDF.
- Notatki głosowe do zlecenia (do 5 min, odsłuch, usuwanie z cofnięciem).
- Ciemny motyw (systemowy / jasny / ciemny) i tryb wysokiego kontrastu.
- NIP klienta, logo firmy, ustawienia VAT, terminu płatności i numeracji wycen.
- Kopia zapasowa v2 (cennik, szablony, dokumenty, protokoły, nagrania, logo); kopie v1 nadal się wczytują.
- Testy: numeracja, sumy VAT, kwota słownie, kalendarz/ICS, generowanie PDF, dokumenty w bazie, kopia v2 (razem 98).

### Zmieniono
- Baza danych w wersji 2 (migracja automatyczna, dane z Etapu 1 zostają).
- Dolna nawigacja: dodano „Kalendarz”.
- Usuwanie: zlecenia z fakturą/rachunkiem nie da się usunąć; fakturę można usunąć tylko, gdy jest ostatnia w okresie (brak luk w numeracji).

## [0.1.0] – 2026-12-13 – Etap 1 (MVP)

### Dodano
- PWA instalowalna na Androidzie (manifest, Service Worker, pełne działanie offline).
- Baza IndexedDB (Dexie): klienci, zlecenia, sesje czasu, koszty, zdjęcia, ustawienia. Prośba o trwały zapis danych.
- Lista zleceń: filtry statusu (Aktywne / Wszystkie / każdy status), wyszukiwarka, 4 tryby sortowania, zmiana na następny status jednym tapnięciem, arkusz wyboru dowolnego statusu, „Cofnij”.
- Formularz zlecenia z walidacją, szybkim dodaniem klienta, pobraniem bieżącej lokalizacji.
- Baza klientów z wyszukiwarką, przyciskami „Zadzwoń” i „Nawiguj”, listą zleceń klienta.
- Timer pracy: start / pauza / wznów / zakończ pracę, wiele sesji, ręczne dodanie i korekta sesji, jeden aktywny timer naraz, timer przetrwa zamknięcie aplikacji.
- Koszty zlecenia: nazwa, kwota, kategoria, data, zdjęcie paragonu.
- Zdjęcia przed / w trakcie / po: aparat lub galeria, kompresja do 1200 px, miniatury 300 px, podgląd pełnoekranowy z przesuwaniem.
- Podsumowanie finansowe zlecenia: przychód, koszty, zysk, zysk na godzinę.
- Statystyki 7 / 30 dni z wykresem SVG (przychód i koszty dziennie).
- Ustawienia: profil firmy, stawka godzinowa, domyślny VAT, format numeracji.
- Eksport / import kopii zapasowej JSON (ze zdjęciami), usunięcie wszystkich danych.
- Własne okna potwierdzeń, „Cofnij” przy usuwaniu, obsługa błędów bez zatrzymania aplikacji.
- 64 testy jednostkowe (Vitest): czas, pieniądze, statystyki, walidacja, statusy, repozytorium, kopia zapasowa.
