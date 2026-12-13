# Changelog

Format zgodny z [Keep a Changelog](https://keepachangelog.com/pl/1.1.0/), wersjonowanie [SemVer](https://semver.org/lang/pl/).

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
