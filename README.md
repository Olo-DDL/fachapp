# FachApp

Aplikacja dla fachowców budowlano-remontowych (hydraulik, elektryk, malarz, glazurnik, złota rączka) do prowadzenia zleceń w terenie: klienci, czas pracy, koszty, zdjęcia i statystyki. Działa w całości offline, dane są tylko w telefonie.

**Stack:** TypeScript, React 19, Vite 8, Tailwind CSS 4, Dexie 4 (IndexedDB), vite-plugin-pwa (Workbox), Vitest.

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
  lib/                  czysta logika (testowana): time, money, stats, validation, status, links, image, format, errors
  hooks/                useRoute, useNow, useBlobUrl
  components/           Layout (nagłówek, nawigacja, FAB, stany), Dialog, Toast, Field, Status, BarChart, Icon, ErrorBoundary
  screens/              JobsList, JobForm, JobDetail (+ TimerPanel, ExpensesPanel, PhotosPanel), ClientsList, ClientForm, Stats, Settings
  tests/                testy Vitest
```

## Zasady obliczeń

- Kwoty przechowywane w groszach (liczby całkowite), wszystkie **netto**.
- **Przychód zlecenia** = cena netto; gdy ceny brak: przepracowane godziny × stawka z ustawień.
- **Statystyki:** przychód w dniu pierwszego przejścia zlecenia na „Zakończone” lub „Rozliczone” (cofnięcie statusu kasuje tę datę), koszty wg daty kosztu (także dla anulowanych zleceń), czas pracy wg dnia rozpoczęcia sesji. Zysk/h = zysk okresu ÷ czas pracy w okresie.
- **Timer:** naraz działa jeden timer; start przy innym zleceniu zatrzymuje poprzedni. Start przy zleceniu „Nowe”/„Wycena” zmienia status na „W trakcie”.

## Dane i prywatność

- Dane są wyłącznie w IndexedDB tego urządzenia; aplikacja nie wysyła nic do internetu i nie używa kluczy API ani `localStorage`.
- Ustawienia → **Usuń wszystko** trwale kasuje dane (RODO).
- Rób regularnie kopię: Ustawienia → **Eksportuj kopię** (na Androidzie otwiera menu udostępniania, np. Dysk Google).

## Znane ograniczenia (Etap 1)

- Brak synchronizacji między urządzeniami. Odinstalowanie aplikacji lub wyczyszczenie danych Chrome usuwa dane – stąd kopia JSON.
- Import kopii **zastępuje** dane (bez scalania).
- Wyceny, faktury, kalendarz, przypomnienia, ciemny motyw – w Etapie 2. Pola VAT i formatu numeracji są już w ustawieniach, ale jeszcze nieużywane.
- Duże kopie ze zdjęciami (setki MB) mogą być wolne w eksporcie na słabszych telefonach.
