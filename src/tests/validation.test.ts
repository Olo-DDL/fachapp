import { describe, expect, it } from 'vitest';
import { hasErrors, isValidEmail, isValidPhone, validateClient, validateExpense, validateJob } from '../lib/validation';
import { applyStatus, nextStatus } from '../lib/status';
import { navLink, telLink } from '../lib/links';
import { fitSize } from '../lib/image';

describe('walidacja zlecenia', () => {
  const ok = { title: 'Wymiana baterii', price: '', estimatedHours: '', lat: '', lng: '' };
  it('poprawne dane', () => expect(hasErrors(validateJob(ok))).toBe(false));
  it('krótki tytuł', () => expect(validateJob({ ...ok, title: ' a ' }).title).toBeTruthy());
  it('zła cena', () => expect(validateJob({ ...ok, price: 'dużo' }).price).toBeTruthy());
  it('ujemna cena', () => expect(validateJob({ ...ok, price: '-5' }).price).toBeTruthy());
  it('godziny z przecinkiem', () => expect(validateJob({ ...ok, estimatedHours: '2,5' }).estimatedHours).toBeUndefined());
  it('tylko jedna współrzędna', () => expect(validateJob({ ...ok, lat: '52.2' }).lat).toBeTruthy());
  it('współrzędne poza zakresem', () => expect(validateJob({ ...ok, lat: '95', lng: '21' }).lat).toBeTruthy());
});

describe('walidacja klienta i kosztu', () => {
  it('telefon', () => {
    expect(isValidPhone('+48 600 100 200')).toBe(true);
    expect(isValidPhone('600-100-200')).toBe(true);
    expect(isValidPhone('12')).toBe(false);
    expect(isValidPhone('abc123456')).toBe(false);
  });
  it('email', () => {
    expect(isValidEmail('jan@firma.pl')).toBe(true);
    expect(isValidEmail('jan@')).toBe(false);
  });
  it('klient', () => {
    expect(hasErrors(validateClient({ name: 'Jan Kowalski', phone: '', email: '' }))).toBe(false);
    expect(validateClient({ name: 'J', phone: '1', email: 'x' })).toMatchObject({
      name: expect.any(String),
      phone: expect.any(String),
      email: expect.any(String),
    });
  });
  it('koszt', () => {
    expect(hasErrors(validateExpense({ name: 'Silikon', amount: '24,99' }))).toBe(false);
    expect(validateExpense({ name: 'Silikon', amount: '0' }).amount).toBeTruthy();
  });
});

describe('statusy', () => {
  it('następny status', () => {
    expect(nextStatus('nowe')).toBe('wycena');
    expect(nextStatus('zakonczone')).toBe('rozliczone');
    expect(nextStatus('rozliczone')).toBeNull();
    expect(nextStatus('anulowane')).toBeNull();
  });
  it('completedAt ustawiane raz i czyszczone przy cofnięciu', () => {
    const a = applyStatus({ status: 'w_trakcie', completedAt: null }, 'zakonczone', 100);
    expect(a.completedAt).toBe(100);
    const b = applyStatus(a, 'rozliczone', 200);
    expect(b.completedAt).toBe(100);
    const c = applyStatus(b, 'w_trakcie', 300);
    expect(c.completedAt).toBeNull();
  });
});

describe('linki i obrazy', () => {
  it('tel', () => expect(telLink('+48 600-100-200')).toBe('tel:+48600100200'));
  it('nawigacja – współrzędne mają pierwszeństwo', () => {
    expect(navLink({ address: 'x', lat: 52.1, lng: 21 })).toContain('destination=52.1,21');
    expect(navLink({ address: 'ul. Długa 1, Kraków' })).toContain('ul.%20D%C5%82uga');
    expect(navLink({ address: ' ' })).toBeNull();
  });
  it('fitSize', () => {
    expect(fitSize(4000, 3000, 1200)).toEqual({ width: 1200, height: 900 });
    expect(fitSize(3000, 4000, 1200)).toEqual({ width: 900, height: 1200 });
    expect(fitSize(800, 600, 1200)).toEqual({ width: 800, height: 600 });
  });
});
