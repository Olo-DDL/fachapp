/** Zamiana wyjątków na komunikaty zrozumiałe dla użytkownika. */
export function humanError(err: unknown, fallback = 'Coś poszło nie tak. Spróbuj ponownie.'): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (name === 'QuotaExceededError' || /quota/i.test(msg)) {
    return 'Brak miejsca w pamięci telefonu. Usuń stare zdjęcia lub zrób kopię i wyczyść dane.';
  }
  if (name === 'NotAllowedError') return 'Brak uprawnień. Zezwól aplikacji na dostęp w ustawieniach telefonu.';
  if (name === 'BackupError' || name === 'BlockedError') return msg;
  if (err instanceof SyntaxError) return 'Plik jest uszkodzony lub to nie jest plik JSON.';
  if (/InvalidState|DatabaseClosed|OpenFailed/i.test(name + msg)) {
    return 'Nie można otworzyć bazy danych. Zamknij inne karty z FachApp i uruchom aplikację ponownie.';
  }
  return fallback;
}
