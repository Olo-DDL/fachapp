/** Walidacja formularzy. Każda funkcja zwraca obiekt błędów: pole → komunikat (pusty = OK). */
import { parseDecimal, parseMoney } from './money';

export type Errors<K extends string> = Partial<Record<K, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Telefon: cyfry, spacje, myślniki, nawiasy, opcjonalny „+” na początku; 7–15 cyfr.
const PHONE_CHARS_RE = /^\+?[\d\s\-()]+$/;

export function isValidEmail(v: string): boolean {
  return EMAIL_RE.test(v.trim());
}

export function isValidPhone(v: string): boolean {
  const t = v.trim();
  if (!PHONE_CHARS_RE.test(t)) return false;
  const digits = t.replace(/\D/g, '').length;
  return digits >= 7 && digits <= 15;
}

export interface JobFormValues {
  title: string;
  price: string;
  estimatedHours: string;
  lat: string;
  lng: string;
}

export function validateJob(v: JobFormValues): Errors<keyof JobFormValues> {
  const e: Errors<keyof JobFormValues> = {};
  const title = v.title.trim();
  if (title.length < 3) e.title = 'Tytuł musi mieć co najmniej 3 znaki.';
  else if (title.length > 120) e.title = 'Tytuł może mieć najwyżej 120 znaków.';

  if (v.price.trim() !== '') {
    const p = parseMoney(v.price);
    if (p === null) e.price = 'Wpisz kwotę, np. 1500 lub 1499,99.';
    else if (p < 0) e.price = 'Cena nie może być ujemna.';
    else if (p > 100_000_000_00) e.price = 'Kwota jest zbyt duża.';
  }
  if (v.estimatedHours.trim() !== '') {
    const h = parseDecimal(v.estimatedHours);
    if (h === null) e.estimatedHours = 'Wpisz liczbę godzin, np. 4 lub 2,5.';
    else if (h < 0 || h > 10_000) e.estimatedHours = 'Podaj od 0 do 10 000 godzin.';
  }
  const latEmpty = v.lat.trim() === '';
  const lngEmpty = v.lng.trim() === '';
  if (latEmpty !== lngEmpty) {
    e.lat = 'Podaj obie współrzędne albo żadnej.';
  } else if (!latEmpty) {
    const lat = parseDecimal(v.lat);
    const lng = parseDecimal(v.lng);
    if (lat === null || lat < -90 || lat > 90) e.lat = 'Szerokość musi być od -90 do 90.';
    if (lng === null || lng < -180 || lng > 180) e.lng = 'Długość musi być od -180 do 180.';
  }
  return e;
}

export interface ClientFormValues {
  name: string;
  phone: string;
  email: string;
}

export function validateClient(v: ClientFormValues): Errors<keyof ClientFormValues> {
  const e: Errors<keyof ClientFormValues> = {};
  const name = v.name.trim();
  if (name.length < 2) e.name = 'Podaj imię i nazwisko lub nazwę firmy (min. 2 znaki).';
  else if (name.length > 120) e.name = 'Nazwa może mieć najwyżej 120 znaków.';
  if (v.phone.trim() !== '' && !isValidPhone(v.phone)) e.phone = 'Nieprawidłowy numer telefonu.';
  if (v.email.trim() !== '' && !isValidEmail(v.email)) e.email = 'Nieprawidłowy adres e-mail.';
  return e;
}

export interface ExpenseFormValues {
  name: string;
  amount: string;
}

export function validateExpense(v: ExpenseFormValues): Errors<keyof ExpenseFormValues> {
  const e: Errors<keyof ExpenseFormValues> = {};
  if (v.name.trim().length < 2) e.name = 'Podaj nazwę (min. 2 znaki).';
  const a = parseMoney(v.amount);
  if (a === null) e.amount = 'Wpisz kwotę, np. 49,99.';
  else if (a <= 0) e.amount = 'Kwota musi być większa od zera.';
  return e;
}

export function hasErrors(e: object): boolean {
  return Object.values(e).some(Boolean);
}
