/** Linki do akcji systemowych: telefon i nawigacja. Wartości są kodowane (encodeURIComponent). */

export function telLink(phone: string): string {
  return 'tel:' + phone.replace(/[^\d+]/g, '');
}

/** Link do nawigacji Google Maps – na Androidzie otwiera aplikację Mapy. */
export function navLink(opts: { address?: string; lat?: number | null; lng?: number | null }): string | null {
  if (opts.lat != null && opts.lng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${opts.lat},${opts.lng}`;
  }
  const a = opts.address?.trim();
  if (a) return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(a)}`;
  return null;
}
