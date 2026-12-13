/**
 * Pole podpisu palcem / rysikiem (Pointer Events + canvas). Zawsze białe tło i czarny tusz,
 * niezależnie od motywu – podpis trafia do PDF.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface SignaturePadHandle {
  isEmpty: () => boolean;
  clear: () => void;
  toBlob: () => Promise<Blob>;
}

export const SignaturePad = forwardRef<SignaturePadHandle, { label: string }>(function SignaturePad({ label }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  // Rozdzielczość canvasa = rozmiar na ekranie × gęstość pikseli (ostry podpis).
  useEffect(() => {
    const c = canvas.current!;
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const rect = c.getBoundingClientRect();
      c.width = Math.round(rect.width * ratio);
      c.height = Math.round(rect.height * ratio);
      const ctx = c.getContext('2d')!;
      ctx.scale(ratio, ratio);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#000000';
      setEmpty(true);
    };
    resize();
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  useImperativeHandle(ref, () => ({
    isEmpty: () => empty,
    clear: () => {
      const c = canvas.current!;
      const ctx = c.getContext('2d')!;
      const r = c.getBoundingClientRect();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, r.width, r.height);
      setEmpty(true);
    },
    toBlob: () =>
      new Promise((resolve, reject) => canvas.current!.toBlob((b) => (b ? resolve(b) : reject(new Error('Nie udało się zapisać podpisu'))), 'image/png')),
  }));

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={label}
      className="h-48 w-full touch-none rounded-xl border-2 border-dashed border-slate-500 bg-[#fff]"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* niektóre przeglądarki nie pozwalają – rysowanie działa i bez tego */
        }
        drawing.current = true;
        last.current = pos(e);
        const ctx = canvas.current!.getContext('2d')!;
        ctx.beginPath();
        ctx.arc(last.current.x, last.current.y, 1.2, 0, Math.PI * 2);
        ctx.fillStyle = '#000000';
        ctx.fill();
        setEmpty(false);
      }}
      onPointerMove={(e) => {
        if (!drawing.current || !last.current) return;
        const p = pos(e);
        const ctx = canvas.current!.getContext('2d')!;
        ctx.beginPath();
        ctx.moveTo(last.current.x, last.current.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        last.current = p;
      }}
      onPointerUp={() => {
        drawing.current = false;
        last.current = null;
      }}
      onPointerCancel={() => {
        drawing.current = false;
        last.current = null;
      }}
    />
  );
});
