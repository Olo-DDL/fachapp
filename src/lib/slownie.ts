/** Kwota słownie po polsku, np. 123450 gr → „jeden tysiąc dwieście trzydzieści cztery złote 50/100”. */

const ONES = ['', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć', 'siedem', 'osiem', 'dziewięć'];
const TEENS = ['dziesięć', 'jedenaście', 'dwanaście', 'trzynaście', 'czternaście', 'piętnaście', 'szesnaście', 'siedemnaście', 'osiemnaście', 'dziewiętnaście'];
const TENS = ['', '', 'dwadzieścia', 'trzydzieści', 'czterdzieści', 'pięćdziesiąt', 'sześćdziesiąt', 'siedemdziesiąt', 'osiemdziesiąt', 'dziewięćdziesiąt'];
const HUNDREDS = ['', 'sto', 'dwieście', 'trzysta', 'czterysta', 'pięćset', 'sześćset', 'siedemset', 'osiemset', 'dziewięćset'];
const GROUPS: [string, string, string][] = [
  ['', '', ''],
  ['tysiąc', 'tysiące', 'tysięcy'],
  ['milion', 'miliony', 'milionów'],
];

/** Odmiana: 1 → forma 0, 2–4 (bez 12–14) → forma 1, reszta → forma 2. */
export function plural(n: number, forms: [string, string, string]): string {
  if (n === 1) return forms[0];
  const last = n % 10;
  const lastTwo = n % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return forms[1];
  return forms[2];
}

function triple(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts = [HUNDREDS[h]];
  if (rest >= 10 && rest < 20) parts.push(TEENS[rest - 10]);
  else parts.push(TENS[Math.floor(rest / 10)], ONES[rest % 10]);
  return parts.filter(Boolean).join(' ');
}

export function numberToWords(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'zero';
  const words: string[] = [];
  let g = 0;
  while (n > 0 && g < GROUPS.length) {
    const t = n % 1000;
    if (t > 0) {
      const name = g === 0 ? '' : plural(t, GROUPS[g]);
      // „tysiąc” zamiast „jeden tysiąc” jest też poprawne; na dokumentach częściej „jeden tysiąc”.
      words.unshift([triple(t), name].filter(Boolean).join(' '));
    }
    n = Math.floor(n / 1000);
    g++;
  }
  return words.join(' ');
}

export function amountInWords(grosze: number): string {
  const zl = Math.floor(Math.abs(grosze) / 100);
  const gr = Math.abs(grosze) % 100;
  return `${numberToWords(zl)} ${plural(zl, ['złoty', 'złote', 'złotych'])} ${String(gr).padStart(2, '0')}/100`;
}
