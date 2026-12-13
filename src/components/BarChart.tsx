/**
 * Prosty wykres słupkowy SVG (przychód i koszty dziennie). Bez zewnętrznych bibliotek – szybki na tanich telefonach.
 * Dla czytników ekranu dostępna jest tabela z danymi (sr-only).
 */
import type { DayStat } from '../lib/stats';
import { formatPLN, formatShortDay } from '../lib/format';

export function BarChart({ days }: { days: DayStat[] }) {
  const W = 340;
  const H = 180;
  const pad = { top: 10, bottom: 26, left: 4, right: 4 };
  const max = Math.max(1, ...days.map((d) => Math.max(d.revenue, d.costs)));
  const slot = (W - pad.left - pad.right) / days.length;
  const barW = Math.max(2, slot * 0.38);
  const plotH = H - pad.top - pad.bottom;
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const labelEvery = days.length > 10 ? 5 : 1;

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Wykres przychodów i kosztów w kolejnych dniach">
        <line x1={pad.left} x2={W - pad.right} y1={y(0)} y2={y(0)} stroke="var(--color-slate-500)" />
        {days.map((d, i) => {
          const x = pad.left + i * slot + (slot - barW * 2) / 2;
          return (
            <g key={d.day}>
              <rect x={x} y={y(d.revenue)} width={barW} height={y(0) - y(d.revenue)} fill="var(--color-green-700)" rx={1.5} />
              <rect x={x + barW} y={y(d.costs)} width={barW} height={y(0) - y(d.costs)} fill="var(--color-red-700)" rx={1.5} />
              {(i % labelEvery === 0 || i === days.length - 1) && (
                <text x={pad.left + i * slot + slot / 2} y={H - 8} fontSize="10" textAnchor="middle" fill="var(--color-slate-700)">
                  {formatShortDay(d.day)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex gap-4 text-sm text-slate-800">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm bg-green-700" aria-hidden="true" /> Przychód
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm bg-red-700" aria-hidden="true" /> Koszty
        </span>
        <span className="ml-auto">max: {formatPLN(max)}</span>
      </figcaption>
      <table className="sr-only">
        <caption>Przychód i koszty dziennie</caption>
        <thead>
          <tr>
            <th>Dzień</th>
            <th>Przychód</th>
            <th>Koszty</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <td>{formatShortDay(d.day)}</td>
              <td>{formatPLN(d.revenue)}</td>
              <td>{formatPLN(d.costs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
