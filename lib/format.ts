import type { Point } from './model.ts';
import type { Rates } from './pricing.ts';

export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const month = (at: string) => new Date(at).toLocaleString('en-AU', { month: 'long' });
export const day = (at: string) => new Date(at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
export function ago(at: string, now = new Date()) {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), days = Math.round((start(now) - start(new Date(at))) / 864e5);
  return days < 1 ? 'today' : days === 1 ? 'yesterday' : days < 32 ? `${days} days ago` : `in ${month(at)}${days > 300 ? ' ' + new Date(at).getFullYear() : ''}`;
}

export type PriceDraft = { price: string; currency: string; shipping: string; rate: string; source: Point['source'] };
export const blankPrice = (): PriceDraft => ({ price: '', currency: 'AUD', shipping: '', rate: '', source: 'manual' });
export function draftFrom(p?: Point): PriceDraft {
  return p ? { price: String(p.price), currency: p.currency, shipping: p.shipping ? String(p.shipping) : '', rate: p.rateDate === 'manual' && p.audRate ? String(p.audRate) : '', source: 'manual' } : blankPrice();
}
const number = (text: string, problem: string) => {
  const n = Number(text.replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new Error(problem);
  return n;
};
/** The price typed into a form, or undefined if it was left blank. */
export function toPoint(d: PriceDraft, rates: Rates): Point | undefined {
  if (!d.price.trim()) { if (d.shipping.trim()) throw new Error('Add a price as well as shipping.'); return undefined; }
  const price = number(d.price, 'Enter the price as a number.'), shipping = d.shipping.trim() ? number(d.shipping, 'Enter shipping as a number.') : 0;
  const typed = d.rate.trim() ? number(d.rate, 'Enter the exchange rate as a number.') : 0, audRate = d.currency === 'AUD' ? 1 : typed || rates[d.currency]?.rate;
  if (!audRate) throw new Error(`Enter what 1 ${d.currency} is worth in AUD.`);
  return { id: crypto.randomUUID(), price, shipping, currency: d.currency, audRate, rateDate: d.currency === 'AUD' ? undefined : typed ? 'manual' : rates[d.currency]?.date, at: new Date().toISOString(), source: d.source };
}

/** A link in what was typed, pasted or shared, along with any words around it. */
export function findLink(text: string): { url: string; rest: string } | null {
  const full = text.match(/https?:\/\/\S+/i)?.[0], bare = full ? undefined : text.trim().match(/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|co|shop|store|io|au|nz|uk|us|ca|de|eu)(?:\/\S*)?$/i)?.[0];
  const url = full ?? (bare && `https://${bare}`);
  return url ? { url, rest: text.replace(full ?? bare!, '').trim() } : null;
}
/** "Jetboil MiniMo | Snowys Outdoors" → "Jetboil MiniMo" */
export const cleanTitle = (title: string) => { const first = title.split(/\s[|–—]\s/)[0].trim(); return (first.length > 3 ? first : title.trim()).slice(0, 200); };
