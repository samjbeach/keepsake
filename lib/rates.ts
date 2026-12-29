// Exchange rates straight from Frankfurter (free, no key, CORS-enabled), cached on
// the device. When offline, the last rates are reused; each keeps its own date.
import type { Rates } from './pricing.ts';

const KEY = 'keepsake.rates.v1', FRESH_FOR = 60 * 60 * 1000;
type Cached = { fetchedAt: number; rates: Rates };

function cached(): Cached | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value.fetchedAt === 'number' && value.rates && typeof value.rates === 'object' ? value : null;
  } catch { return null; }
}

export async function loadRates(force = false): Promise<Rates> {
  const saved = cached();
  if (saved && !force && Date.now() - saved.fetchedAt < FRESH_FOR) return saved.rates;
  try {
    const res = await fetch('https://api.frankfurter.dev/v2/rates?base=AUD', { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('Rates unavailable');
    const rows = await res.json() as { base: string; quote: string; rate: number; date: string }[];
    if (!Array.isArray(rows)) throw new Error('Invalid rates');
    const rates: Rates = { AUD: { rate: 1, date: new Date().toISOString().slice(0, 10) } };
    for (const row of rows) if (row.base?.toUpperCase() === 'AUD' && /^[A-Z]{3}$/.test(row.quote?.toUpperCase()) && Number.isFinite(row.rate) && row.rate > 0 && /^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
      rates[row.quote.toUpperCase()] = { rate: 1 / row.rate, date: row.date };
    }
    if (Object.keys(rates).length < 2) throw new Error('No rates');
    try { localStorage.setItem(KEY, JSON.stringify({ fetchedAt: Date.now(), rates })); } catch { /* Cache is optional. */ }
    return rates;
  } catch {
    if (saved) return saved.rates;
    throw new Error('Exchange rates are unavailable. You can enter an AUD conversion rate manually.');
  }
}
