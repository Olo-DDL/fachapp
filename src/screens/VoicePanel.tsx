/** Notatki głosowe do zlecenia: nagrywanie (MediaRecorder), odsłuch, usuwanie z cofnięciem. */
import { useEffect, useRef, useState } from 'react';
import type { VoiceNote } from '../db/types';
import { addVoiceNote, deleteVoiceNote, restoreVoiceNote } from '../db/repo';
import { useBlobUrl } from '../hooks/useBlobUrl';
import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/time';
import { formatDateTime } from '../lib/format';
import { humanError } from '../lib/errors';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';

const MAX_MS = 5 * 60_000; // limit 5 minut na notatkę

function pickMime(): string | undefined {
  const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  return opts.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m));
}

function NoteRow({ note, onDelete }: { note: VoiceNote; onDelete: () => void }) {
  const url = useBlobUrl(note.blob);
  return (
    <li className="px-4 py-3">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-semibold">
          {formatDateTime(note.createdAt)} · {formatClock(note.durationMs)}
        </span>
        <button className="btn-ghost min-w-12 px-2" aria-label="Usuń notatkę głosową" onClick={onDelete}>
          <Icon name="trash" className="h-5 w-5" />
        </button>
      </div>
      {url && <audio controls src={url} className="w-full" preload="metadata" aria-label={`Notatka z ${formatDateTime(note.createdAt)}`} />}
    </li>
  );
}

export function VoicePanel({ jobId, notes }: { jobId: string; notes: VoiceNote[] }) {
  const toast = useToast();
  const [recording, setRecording] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const now = useNow(recording, 500);
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

  // Automatyczne zatrzymanie po limicie oraz przy opuszczeniu ekranu.
  useEffect(() => {
    if (recording && now - startedAt > MAX_MS) recorder.current?.stop();
  }, [recording, now, startedAt]);
  useEffect(() => () => recorder.current?.state === 'recording' ? recorder.current.stop() : undefined, []);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      const t0 = Date.now();
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' });
        if (blob.size === 0) return;
        try {
          await addVoiceNote(jobId, blob, Date.now() - t0);
          toast.show('Zapisano notatkę głosową.');
        } catch (e) {
          toast.error(humanError(e, 'Nie udało się zapisać nagrania.'));
        }
      };
      rec.start(1000);
      recorder.current = rec;
      setStartedAt(t0);
      setRecording(true);
    } catch (e) {
      toast.error(humanError(e, 'Nie udało się włączyć mikrofonu.'));
    }
  }

  async function remove(n: VoiceNote) {
    try {
      await deleteVoiceNote(n.id);
      toast.show('Usunięto notatkę.', { undo: () => restoreVoiceNote(n) });
    } catch (e) {
      toast.error(humanError(e));
    }
  }

  const sorted = [...notes].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <section aria-label="Notatki głosowe">
      <div className="card mb-3 text-center">
        {!supported ? (
          <p className="text-slate-800">Ta przeglądarka nie obsługuje nagrywania dźwięku.</p>
        ) : (
          <>
            {recording && (
              <p className="mb-2 font-mono text-4xl font-bold tabular-nums text-red-700" aria-live="off">
                ● {formatClock(now - startedAt)}
              </p>
            )}
            <button
              className={`btn min-h-16 w-full text-xl text-white ${recording ? 'bg-red-700 active:bg-red-800' : 'bg-brand-700 active:bg-brand-800'}`}
              onClick={() => (recording ? recorder.current?.stop() : start())}
            >
              <Icon name={recording ? 'stop' : 'play'} className="h-7 w-7" />
              {recording ? 'Zatrzymaj i zapisz' : 'Nagraj notatkę'}
            </button>
            <p className="mt-2 text-sm text-slate-700">Maks. 5 minut. Nagrania są tylko w telefonie.</p>
          </>
        )}
      </div>
      {sorted.length === 0 ? (
        <p className="card text-slate-700">Brak notatek głosowych.</p>
      ) : (
        <ul className="card divide-y divide-slate-200 p-0">
          {sorted.map((n) => (
            <NoteRow key={n.id} note={n} onDelete={() => remove(n)} />
          ))}
        </ul>
      )}
    </section>
  );
}
