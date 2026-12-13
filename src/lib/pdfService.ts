/**
 * Warstwa aplikacji nad generatorem PDF: ładuje czcionki i logo, dynamicznie importuje pdf-lib.
 * Czcionki trzymamy w pamięci po pierwszym użyciu.
 */
import type { Doc, Job, Protocol, Settings } from '../db/types';
import type { PdfFonts, PdfImage } from './pdf';

let fontsCache: Promise<PdfFonts> | null = null;

async function lib() {
  return import('./pdf');
}

async function fonts(): Promise<PdfFonts> {
  if (!fontsCache) {
    fontsCache = lib()
      .then((m) => m.loadFonts(import.meta.env.BASE_URL))
      .catch((e) => {
        fontsCache = null;
        throw e;
      });
  }
  return fontsCache;
}

async function logoOf(s: Settings): Promise<PdfImage | null> {
  if (!s.logo) return null;
  return { bytes: await s.logo.arrayBuffer(), type: s.logo.type };
}

export async function docPdf(doc: Doc, settings: Settings): Promise<Blob> {
  const m = await lib();
  const bytes = await m.buildDocPdf(doc, settings, await fonts(), await logoOf(settings));
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export async function protocolPdf(
  p: Protocol,
  job: Pick<Job, 'title' | 'address'>,
  buyer: { name: string; address: string; nip: string; phone: string; email: string },
  settings: Settings,
): Promise<Blob> {
  const m = await lib();
  const bytes = await m.buildProtocolPdf(p, job, buyer, settings, await fonts(), await p.signature.arrayBuffer(), await logoOf(settings));
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
