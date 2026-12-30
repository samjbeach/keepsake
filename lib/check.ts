// Re-reads shop pages through your relay, so its price is right when you come back
// to it. Runs at most once a day, and only for things you still want.
import { lastSeen, latest, type Data, type Offer, type Item, type Point } from './model.ts';
import type { Rates } from './pricing.ts';
import type { World } from './things.ts';

const DUE = 20 * 36e5, AT_ONCE = 3, MOST = 60, KEY = 'keepsake.priceCheck';
export type Due = { item: string; offer: string; url: string };
export type Reading = Due & { price: number | null; currency: string; /** Why there is no price. */ why?: string };
export type Summary = { at: string; read: number; missed: number; problem?: string };

export function lastCheck(): Summary | null { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
export function rememberCheck(summary: Summary) { try { localStorage.setItem(KEY, JSON.stringify(summary)); } catch { /* Only for display. */ } }

/** Shop links worth reading again, longest unread first. With force, everything. */
export function dueOffers(world: World, { force = false, only = '', now = Date.now() } = {}): Due[] {
  return [...world.things.values()].filter(t => t.item && t.state === 'want' && !(t.of && ['have', 'passed'].includes(world.things.get(t.of.id)!.state)) && (!only || t.id === only))
    .flatMap(t => t.item!.offers.filter(o => o.url).map(o => ({ item: t.id, offer: o.id, url: o.url, at: [lastSeen(o), o.missed?.at ?? ''].sort()[1] })))
    .filter(o => force || !o.at || now - Date.parse(o.at) > DUE)
    .sort((a, b) => a.at.localeCompare(b.at)).slice(0, MOST).map(({ item, offer, url }) => ({ item, offer, url }));
}

export const NO_PRICE = 'The page loaded, but Keepsake couldn’t find one clear price on it.';
/** Notes that a shop's page couldn't be read, and why. */
export const miss = (offer: Offer, why: string, at = new Date().toISOString()): Offer => ({ ...offer, missed: { at, why: why.slice(0, 300), times: (offer.missed?.times ?? 0) + 1 } });

/** Reads a few pages at a time. Stops early if stop(error) says the relay itself is the problem. */
export async function readPrices(due: Due[], read: (url: string) => Promise<{ price: number | null; currency: string }>, stop: (e: unknown) => boolean) {
  const readings: Reading[] = [], queue = [...due]; let problem: Error | undefined;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next; !problem && (next = queue.shift());) {
      try { const { price, currency } = await read(next.url); readings.push({ ...next, price, currency }); }
      catch (e) { if (stop(e)) problem = e as Error; else readings.push({ ...next, price: null, currency: '', why: (e as Error).message }); }
    }
  }));
  return { readings, problem };
}

/**
 * The products to save after a check. A price is only recorded when it moved. One in
 * another currency, or wildly different from before, is probably a different size or a
 * misread page, so it is left for you to check, and the shop remembers why.
 */
export function applyReadings(data: Data, readings: Reading[], rates: Rates, at = new Date().toISOString()) {
  const items: Item[] = [], why: string[] = []; let read = 0, missed = 0;
  for (const item of data.items) {
    const mine = readings.filter(r => r.item === item.id);
    if (!mine.length) continue;
    let changed = false;
    const offers = item.offers.map(offer => {
      const reading = mine.find(r => r.offer === offer.id && r.url === offer.url), last = latest(offer);
      if (!reading) return offer;
      // A page that names no currency is taken to mean the same one as last time.
      const { price } = reading, currency = reading.currency || last?.currency || '', odd = price === null || !currency || (last && (last.currency !== currency || (last.price > 0 && (price < last.price / 4 || price > last.price * 4))));
      const audRate = currency === 'AUD' ? 1 : rates[currency]?.rate ?? last?.audRate;
      if (odd || !audRate) {
        const said = reading.why ?? (price === null ? NO_PRICE : `The page says ${currency} ${price}, which looks wrong, so it wasn’t saved.`);
        missed++; changed = true; why.push(said);
        return miss(offer, said, at);
      }
      read++; changed = true;
      const { missed: _, ...fine } = offer;
      if (last && last.price === price) return { ...fine, checkedAt: at };
      const point: Point = { id: crypto.randomUUID(), price: price!, currency, shipping: last?.shipping ?? 0, audRate, rateDate: rates[currency]?.date, at, source: 'import' };
      return { ...fine, checkedAt: at, history: [...offer.history, point] };
    });
    if (changed) items.push({ ...item, offers });
  }
  return { items, read, missed, why };
}
