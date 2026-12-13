/** Zdjęcia przed / w trakcie / po: aparat lub galeria, kompresja do 1200 px, miniatury i podgląd pełnoekranowy. */
import { useEffect, useState } from 'react';
import { PHOTO_TYPES, PHOTO_TYPE_LABELS, type Photo, type PhotoType } from '../db/types';
import { addPhoto, deletePhoto, restorePhoto } from '../db/repo';
import { compressImage } from '../lib/image';
import { formatDateTime } from '../lib/format';
import { humanError } from '../lib/errors';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';

function Thumb({ photo, onOpen }: { photo: Photo; onOpen: () => void }) {
  const url = useBlobUrl(photo.thumb);
  return (
    <button className="aspect-square overflow-hidden rounded-xl bg-slate-200" onClick={onOpen} aria-label={`Zdjęcie ${PHOTO_TYPE_LABELS[photo.type]}, ${formatDateTime(photo.createdAt)}. Otwórz`}>
      {url && <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />}
    </button>
  );
}

function Viewer({ photos, index, onClose, onIndex, onDelete }: { photos: Photo[]; index: number; onClose: () => void; onIndex: (i: number) => void; onDelete: (p: Photo) => void }) {
  const photo = photos[index];
  const url = useBlobUrl(photo?.blob);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
      if (e.key === 'ArrowRight' && index < photos.length - 1) onIndex(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, photos.length, onClose, onIndex]);

  // Prosty gest przesunięcia palcem.
  const [touchX, setTouchX] = useState<number | null>(null);

  if (!photo) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#000] text-[#fff]" role="dialog" aria-modal="true" aria-label="Podgląd zdjęcia">
      <div className="flex items-center gap-2 p-2">
        <button className="btn min-w-12 text-[#fff] active:bg-[#ffffff1a]" onClick={onClose} aria-label="Zamknij podgląd">
          <Icon name="close" className="h-7 w-7" />
        </button>
        <span className="flex-1 text-center">
          {PHOTO_TYPE_LABELS[photo.type]} · {index + 1}/{photos.length}
        </span>
        <button className="btn min-w-12 text-[#fff] active:bg-[#ffffff1a]" onClick={() => onDelete(photo)} aria-label="Usuń zdjęcie">
          <Icon name="trash" className="h-7 w-7" />
        </button>
      </div>
      <div
        className="flex flex-1 items-center justify-center overflow-hidden"
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX === null) return;
          const dx = e.changedTouches[0].clientX - touchX;
          if (dx > 60 && index > 0) onIndex(index - 1);
          if (dx < -60 && index < photos.length - 1) onIndex(index + 1);
          setTouchX(null);
        }}
      >
        {url && <img src={url} alt={`Zdjęcie ${PHOTO_TYPE_LABELS[photo.type]}`} className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="flex gap-2 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <button className="btn flex-1 bg-[#ffffff26] text-[#fff]" disabled={index === 0} onClick={() => onIndex(index - 1)}>
          ‹ Poprzednie
        </button>
        <button className="btn flex-1 bg-[#ffffff26] text-[#fff]" disabled={index === photos.length - 1} onClick={() => onIndex(index + 1)}>
          Następne ›
        </button>
      </div>
    </div>
  );
}

export function PhotosPanel({ jobId, photos }: { jobId: string; photos: Photo[] }) {
  const toast = useToast();
  const [busy, setBusy] = useState<PhotoType | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);

  // Kolejność: przed → w trakcie → po, w ramach typu wg daty.
  const ordered = PHOTO_TYPES.flatMap((t) => photos.filter((p) => p.type === t).sort((a, b) => a.createdAt - b.createdAt));

  async function onFiles(type: PhotoType, files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(type);
    let ok = 0;
    for (const file of Array.from(files)) {
      try {
        const { blob, thumb } = await compressImage(file);
        await addPhoto(jobId, type, blob, thumb);
        ok++;
      } catch (e) {
        toast.error(humanError(e, `Nie udało się dodać zdjęcia „${file.name}”.`));
      }
    }
    setBusy(null);
    if (ok) toast.show(ok === 1 ? 'Dodano zdjęcie.' : `Dodano zdjęcia: ${ok}.`);
  }

  async function remove(p: Photo) {
    try {
      await deletePhoto(p.id);
      const remaining = ordered.length - 1;
      setViewer((v) => (remaining === 0 ? null : Math.min(v ?? 0, remaining - 1)));
      toast.show('Usunięto zdjęcie.', { undo: () => restorePhoto(p) });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  return (
    <section aria-label="Zdjęcia">
      {PHOTO_TYPES.map((type) => {
        const list = ordered.filter((p) => p.type === type);
        return (
          <div key={type} className="card mb-3">
            <div className="mb-2 flex items-center gap-2">
              <h3 className="flex-1 text-lg font-bold">
                {PHOTO_TYPE_LABELS[type]} ({list.length})
              </h3>
              <label className="btn-primary cursor-pointer px-3" aria-label={`Zrób zdjęcie: ${PHOTO_TYPE_LABELS[type]}`}>
                <Icon name="camera" />
                <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy !== null} onChange={(e) => { void onFiles(type, e.target.files); e.target.value = ''; }} />
              </label>
              <label className="btn-secondary cursor-pointer px-3 text-sm" aria-label={`Dodaj z galerii: ${PHOTO_TYPE_LABELS[type]}`}>
                Galeria
                <input type="file" accept="image/*" multiple className="sr-only" disabled={busy !== null} onChange={(e) => { void onFiles(type, e.target.files); e.target.value = ''; }} />
              </label>
            </div>
            {busy === type && <p className="mb-2 text-slate-700" role="status">Zmniejszam i zapisuję zdjęcia…</p>}
            {list.length === 0 ? (
              <p className="text-slate-700">Brak zdjęć.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {list.map((p) => (
                  <Thumb key={p.id} photo={p} onOpen={() => setViewer(ordered.indexOf(p))} />
                ))}
              </div>
            )}
          </div>
        );
      })}
      {viewer !== null && ordered.length > 0 && (
        <Viewer photos={ordered} index={Math.min(viewer, ordered.length - 1)} onIndex={setViewer} onClose={() => setViewer(null)} onDelete={remove} />
      )}
    </section>
  );
}
