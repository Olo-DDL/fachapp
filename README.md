# FachApp

Aplikacja dla fachowców budowlano-remontowych (hydraulik, elektryk, malarz, glazurnik, złota rączka) do prowadzenia zleceń w terenie: klienci, czas pracy, koszty, zdjęcia i statystyki. Działa w całości offline, dane są tylko w telefonie.

**Stack:** TypeScript, React 19, Vite 8, Tailwind CSS 4, Dexie 4 (IndexedDB), vite-plugin-pwa (Workbox), pdf-lib + fontkit (PDF), Vitest.

**Funkcje:** zlecenia, klienci, timer pracy, koszty, zdjęcia, statystyki (Etap 1); kalendarz i przypomnienia, cennik i szablony, wyceny i faktury/rachunki PDF, protokół odbioru z podpisem, notatki głosowe, ciemny motyw i wysoki kontrast (Etap 2).

## Uruchomienie lokalne

Wymagany Node.js 22+.

```bash
npm install
npm run dev        # serwer deweloperski: http://localhost:5173
npm test           # testy jednostkowe
npm run build      # build produkcyjny do dist/ (z kontrolą typów)
npm run preview    # podgląd buildu: http://localhost:4173 (tu działa Service Worker)
```

Test na telefonie w tej samej sieci Wi-Fi: `npm run dev -- --host` i otwórz adres IP komputera. Uwaga: instalacja PWA i Service Worker wymagają HTTPS (lub `localhost`), więc pełny test offline rób na wdrożonej wersji.

## Wdrożenie

Aplikacja to pliki statyczne z `dist/`. Routing oparty o `#`, więc nie trzeba konfigurować przekierowań.

### GitHub Pages (automatycznie)
1. Wypchnij repozytorium na GitHuba (gałąź `main`).
2. Settings → Pages → Source: **GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` uruchomi testy, zbuduje i opublikuje aplikację pod `https://<login>.github.io/<repo>/`.

Na darmowym koncie GitHub Pages działa tylko dla repozytoriów **publicznych**. Dla prywatnego repo użyj Netlify.

### Netlify (także z prywatnym repo)
Add new site → Import from Git → wybierz repo. Ustawienia buildu są w `netlify.toml`.

### Instalacja na Androidzie
Otwórz adres aplikacji w Chrome → menu ⋮ → **Zainstaluj aplikację** (lub „Dodaj do ekranu głównego”). Po pierwszym uruchomieniu działa bez internetu.

## Struktura

```
src/
  main.tsx              start: otwarcie bazy, trwały zapis, globalne błędy, Service Worker
  App.tsx               routing (#/zlecenia, #/klienci, #/statystyki, #/ustawienia)
  db/
    types.ts            model danych i etykiety
    schema.ts           schemat Dexie (IndexedDB)
    repo.ts             zapis / usuwanie / cofanie, timer
    backup.ts           eksport / import JSON z walidacją
  lib/                  czysta logika (testowana): time, money, stats, validation, status, links, image, format, errors,
                        vat (sumy VAT), numbering (numeracja), slownie (kwota słownie), calendar (tydzień, ICS),
                        pdf (generator PDF), pdfService, docDefaults, share (udostępnianie)
  hooks/                useRoute, useNow, useBlobUrl
  components/           Layout (nagłówek, nawigacja, FAB, stany), Dialog, Toast, Field, Status, BarChart, Icon, ErrorBoundary
  screens/              JobsList, JobForm, JobDetail (+ TimerPanel, ExpensesPanel, PhotosPanel, DocsPanel, VoicePanel),
                        ClientsList, ClientForm, Calendar, DocEditor, ProtocolScreens, PriceList, Templates, Stats, Settings
public/fonts/           Liberation Sans (SIL OFL 1.1) – czcionka do PDF
  tests/                testy Vitest
```

## Zasady obliczeń

- Kwoty przechowywane w groszach (liczby całkowite), wszystkie **netto**.
- **Przychód zlecenia** = cena netto; gdy ceny brak: przepracowane godziny × stawka z ustawień.
- **Statystyki:** przychód w dniu pierwszego przejścia zlecenia na „Zakończone” lub „Rozliczone” (cofnięcie statusu kasuje tę datę), koszty wg daty kosztu (także dla anulowanych zleceń), czas pracy wg dnia rozpoczęcia sesji. Zysk/h = zysk okresu ÷ czas pracy w okresie.
- **Timer:** naraz działa jeden timer; start przy innym zleceniu zatrzymuje poprzedni. Start przy zleceniu „Nowe”/„Wycena” zmienia status na „W trakcie”.

## Dokumenty (Etap 2)

- **Płatnik VAT** (Ustawienia → Rozliczenia): włączone = faktura VAT, wyceny z kwotą brutto; wyłączone = rachunek bez VAT z podstawą zwolnienia.
- **Numeracja:** faktury i rachunki mają wspólną serię (format np. `FV/{NR}/{MM}/{RRRR}`, od 1 co miesiąc lub co rok), wyceny osobną (od 1 co rok). Numer nadawany przy zapisie. Usunąć można tylko ostatni dokument w okresie.
- **VAT:** liczony od sumy wartości netto w każdej stawce (zestawienie wg stawek na fakturze).
- **KSeF:** od 2026 r. (dla najmniejszych firm od 1.01.2027) faktury VAT dla firm (B2B) trzeba wystawiać w Krajowym Systemie e-Faktur. PDF z FachApp wystarcza dla klientów prywatnych (B2C) i rachunków. Integracja z KSeF jest planowana w Etapie 3.
- **Udostępnianie:** przycisk „Udostępnij” używa systemowego menu Androida (Web Share API). Gdy niedostępne, PDF trafia do Pobranych.
- **Przypomnienia:** PWA nie może niezawodnie budzić telefonu, gdy aplikacja jest zamknięta. Pewne przypomnienie daje „Dodaj do Kalendarza Google” w zleceniu.

## Dane i prywatność

- Dane są wyłącznie w IndexedDB tego urządzenia; aplikacja nie wysyła nic do internetu i nie używa kluczy API ani `localStorage`.
- Ustawienia → **Usuń wszystko** trwale kasuje dane (RODO).
- Rób regularnie kopię: Ustawienia → **Eksportuj kopię** (na Androidzie otwiera menu udostępniania, np. Dysk Google).

## Znane ograniczenia

- Brak synchronizacji między urządzeniami. Odinstalowanie aplikacji lub wyczyszczenie danych Chrome usuwa dane – stąd kopia JSON.
- Import kopii **zastępuje** dane (bez scalania).
- Brak korekt faktur (faktura korygująca) i integracji z KSeF.
- Powiadomienia o terminach działają tylko, gdy aplikacja jest uruchomiona (także w tle, dopóki Android jej nie uśpi).
- Pierwsze wygenerowanie PDF ładuje ok. 500 kB (biblioteka PDF + czcionki) – po instalacji działa offline.
- Duże kopie ze zdjęciami (setki MB) mogą być wolne w eksporcie na słabszych telefonach.
