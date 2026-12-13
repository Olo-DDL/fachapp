import { describe, expect, it } from 'vitest';
import { jobRevenue, moneyToInput, parseDecimal, parseMoney, profit, profitPerHour } from '../lib/money';
import { formatPLN } from '../lib/format';

const H = 3_600_000;

describe('parseMoney', () => {
  it.each([
    ['1500', 150000],
    ['1499,99', 149999],
    ['1 234,5', 123450],
    ['12.30', 1230],
    ['250 zł', 25000],
    ['0', 0],
  ])('%s → %i gr', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });
  it.each(['', 'abc', '1,234', '12,345', '1.2.3'])('nieprawidłowe: „%s”', (input) => {
    expect(parseMoney(input)).toBeNull();
  });
  it('unika błędów float (0,1 + 0,2)', () => {
    expect(parseMoney('0,29')).toBe(29);
    expect(parseMoney('1,15')).toBe(115);
  });
});

describe('moneyToInput / parseDecimal', () => {
  it('moneyToInput', () => {
    expect(moneyToInput(150000)).toBe('1500');
    expect(moneyToInput(149999)).toBe('1499,99');
    expect(moneyToInput(null)).toBe('');
  });
  it('parseDecimal', () => {
    expect(parseDecimal('2,5')).toBe(2.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('x')).toBeNull();
  });
});

describe('przychód i zysk', () => {
  it('cena stała ma pierwszeństwo przed godzinami', () => {
    expect(jobRevenue({ price: 50000 }, 10 * H, 10000)).toBe(50000);
  });
  it('bez ceny: godziny × stawka', () => {
    expect(jobRevenue({ price: null }, 2.5 * H, 12000)).toBe(30000);
  });
  it('cena 0 to cena (np. gwarancja), nie brak ceny', () => {
    expect(jobRevenue({ price: 0 }, 3 * H, 10000)).toBe(0);
  });
  it('zaokrągla do pełnych groszy', () => {
    expect(jobRevenue({ price: null }, 20 * 60_000, 10000)).toBe(3333);
  });
  it('zysk i zysk na godzinę', () => {
    const p = profit(100000, 25000);
    expect(p).toBe(75000);
    expect(profitPerHour(p, 5 * H)).toBe(15000);
  });
  it('zysk/h bez czasu pracy = null', () => {
    expect(profitPerHour(1000, 0)).toBeNull();
  });
  it('strata daje ujemny zysk/h', () => {
    expect(profitPerHour(-20000, 2 * H)).toBe(-10000);
  });
});

describe('formatPLN', () => {
  it('polski format waluty', () => {
    // Polska norma: liczby 4-cyfrowe bez separatora tysięcy, od 5 cyfr ze spacją.
    expect(formatPLN(123450).replace(/\s/g, ' ')).toBe('1234,50 zł');
    expect(formatPLN(1234500).replace(/\s/g, ' ')).toBe('12 345,00 zł');
  });
});
