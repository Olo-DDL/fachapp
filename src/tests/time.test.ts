import { describe, expect, it } from 'vitest';
import {
  addDays,
  entryDuration,
  formatClock,
  formatDuration,
  fromDateTimeLocal,
  runningEntry,
  startOfDay,
  toDateTimeLocal,
  totalDuration,
  validateEntryRange,
} from '../lib/time';

const H = 3_600_000;
const M = 60_000;

describe('czas pracy', () => {
  it('liczy czas zakończonej sesji', () => {
    expect(entryDuration({ start: 1000, stop: 1000 + 2 * H })).toBe(2 * H);
  });
  it('liczy trwającą sesję do teraz', () => {
    expect(entryDuration({ start: 0, stop: null }, 30 * M)).toBe(30 * M);
  });
  it('nie zwraca ujemnego czasu', () => {
    expect(entryDuration({ start: 5000, stop: 1000 })).toBe(0);
  });
  it('sumuje wiele sesji (w tym trwającą)', () => {
    const entries = [
      { start: 0, stop: H },
      { start: 2 * H, stop: 3 * H + 30 * M },
      { start: 4 * H, stop: null },
    ];
    expect(totalDuration(entries, 4 * H + 15 * M)).toBe(2 * H + 45 * M);
  });
  it('pusta lista = 0', () => {
    expect(totalDuration([])).toBe(0);
  });
  it('znajduje uruchomioną sesję', () => {
    expect(runningEntry([{ stop: 1 }, { stop: null }])).toEqual({ stop: null });
    expect(runningEntry([{ stop: 1 }])).toBeUndefined();
  });
});

describe('formatowanie czasu', () => {
  it('formatClock', () => {
    expect(formatClock(0)).toBe('0:00:00');
    expect(formatClock(H + 2 * M + 3000)).toBe('1:02:03');
    expect(formatClock(-5)).toBe('0:00:00');
  });
  it('formatDuration', () => {
    expect(formatDuration(45 * M)).toBe('45 min');
    expect(formatDuration(2 * H + 5 * M)).toBe('2 h 05 min');
    expect(formatDuration(29_000)).toBe('0 min');
  });
});

describe('datetime-local', () => {
  it('konwersja w obie strony', () => {
    const ts = new Date(2026, 4, 7, 8, 30).getTime();
    expect(toDateTimeLocal(ts)).toBe('2026-05-07T08:30');
    expect(fromDateTimeLocal('2026-05-07T08:30')).toBe(ts);
  });
  it('błędna wartość → null', () => {
    expect(fromDateTimeLocal('')).toBeNull();
    expect(fromDateTimeLocal('abc')).toBeNull();
  });
});

describe('walidacja ręcznej korekty', () => {
  const now = new Date(2026, 0, 10, 12, 0).getTime();
  it('poprawny zakres', () => {
    expect(validateEntryRange(now - 2 * H, now - H, now)).toBeNull();
  });
  it('koniec przed początkiem', () => {
    expect(validateEntryRange(now - H, now - 2 * H, now)).toMatch(/później/);
  });
  it('brak wartości', () => {
    expect(validateEntryRange(null, now, now)).toMatch(/początek/);
    expect(validateEntryRange(now, null, now)).toMatch(/koniec/);
  });
  it('sesja > 24 h', () => {
    expect(validateEntryRange(now - 25 * H, now, now)).toMatch(/24/);
  });
  it('start w przyszłości', () => {
    expect(validateEntryRange(now + H, now + 2 * H, now)).toMatch(/przyszłości/);
  });
});

describe('dni kalendarzowe', () => {
  it('startOfDay i addDays (także przez zmianę czasu)', () => {
    const ts = new Date(2026, 2, 28, 15, 45).getTime();
    expect(startOfDay(ts)).toBe(new Date(2026, 2, 28).getTime());
    expect(addDays(new Date(2026, 2, 28).getTime(), 2)).toBe(new Date(2026, 2, 30).getTime());
  });
});
