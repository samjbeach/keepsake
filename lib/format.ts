import type { Point } from './model.ts';
import type { Rates } from './pricing.ts';

export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const month = (at: string) => new Date(at).toLocaleString('en-AU', { month: 'long' });
export const day = (at: string) => new Date(at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
/** "3 Nov", with the year only when it isn't this one. */
export const shortDay = (at: string, now = new Date()) => { const d = new Date(at); return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); };
export function ago(at: string, now = new Date()) {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), days = Math.round((start(now) - start(new Date(at))) / 864e5);
  return days < 1 ? 'today' : days === 1 ? 'yesterday' : days < 32 ? `${days} days ago` : `in ${month(at)}${days > 300 ? ' ' + new Date(at).getFullYear() : ''}`;
}
/** How long something has been on your mind: "5 months ago", where ago() would name the month. Kept on one line. */
export function age(at: string, now = new Date()) {
  const days = Math.round((now.getTime() - Date.parse(at)) / 864e5), about = (n: number, word: string) => `${count(Math.round(n), word)} ago`;
  return (days < 14 ? ago(at, now) : days < 60 ? about(days / 7, 'week') : days < 700 ? about(days / 30.44, 'month') : about(days / 365.25, 'year')).replaceAll(' ', '\u00a0');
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
const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
/** Shops leave codes like "&amp;" in the names on their pages. */
export const plain = (text: string) => text.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(amp|quot|apos|lt|gt|nbsp));/gi, (all, dec, hex, word) => { try { return word ? ENTITIES[word.toLowerCase()] : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)); } catch { return all; } });
const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
/** "Camp Rug | Acme" → "Camp Rug", when Acme is a shop it's saved from. Only for show; the saved name is left alone. */
export function showName(name: string, shops: string[]) {
  const parts = plain(name).split(' | '), last = letters(parts.at(-1)!);
  const shorter = parts.length > 1 && last.length > 2 && shops.some(s => letters(s).startsWith(last)) ? parts.slice(0, -1).join(' | ') : parts.join(' | ');
  return shorter.replace(/[\s:|–-]+$/, '') || name;
}
/** Some shops send a "no image" picture instead of none. */
export const isBlankPhoto = (url: string) => /(?<![a-z])(?:default|placeholder|missing|no)[-_]?image|image[-_]?(?:not[-_]?available|coming)/i.test(url);

/** "Jetboil MiniMo | Snowys Outdoors" → "Jetboil MiniMo" */
export const cleanTitle = (title: string) => { const first = title.split(/\s[|–—]\s/)[0].trim(); return (first.length > 3 ? first : title.trim()).slice(0, 200); };
