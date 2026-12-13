/** Udostępnianie plików (Android: WhatsApp, SMS/MMS, e-mail, Dysk…) z zapasowym pobraniem pliku. */

/** Zwraca 'shared' | 'downloaded' | 'cancelled'. */
export async function shareOrDownload(blob: Blob, filename: string, title: string, text?: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
      // inny błąd – spróbuj pobrać
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Otwiera PDF w nowej karcie (podgląd). Zwraca false, jeśli przeglądarka zablokowała okno. */
export function openBlob(blob: Blob): boolean {
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
  return w !== null;
}

/** Bezpieczna nazwa pliku z numeru dokumentu: „FV/1/12/2026” → „FV-1-12-2026”. */
export function safeFilename(s: string): string {
  return s.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'dokument';
}
