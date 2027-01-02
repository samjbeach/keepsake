// Which sales Finds mentions. It would rather mention a poor one than miss a good one, so
// any clear fall counts, and what has been seen of the price only decides how sure to
// sound. A shop's own "was" price isn't evidence of anything, so it's never used.
import { ENOUGH, lasted, NEAR, spans, type Span } from './graph.ts';
import { lastSeen } from './model.ts';
import { pointAud, type Rates } from './pricing.ts';
import { considering, type Step, type Thing, type World } from './things.ts';

/**
 * rare: well below the usual price, and seldom this low, with weeks of prices to go by.
 * was: that usual price, or just the price it fell from when it isn't known to be rare.
 * id: the first price after the fall. It's the same sale until it falls clearly again.
 */
export type Sale = { id: string; thing: Thing; price: number; was: number; rare: boolean };

/** How far is a clear fall, and how far is well below usual: a share of the price, and dollars. */
const CLEAR = [.05, 2], WELL = [.1, 5];
/** How much of the time a rare price can have been on, and how lately it must have been read. */
const RARE = .25, FRESH = 2 * 864e5;
const below = (price: number, was: number, [part, least]: number[]) => was - price >= Math.max(least, was * part);

/** What it last fell clearly from, and when. After four weeks that isn't a sale any more, just the price. */
function fall(all: Span[], now: number) {
  const from = all.findLastIndex(s => below(all.at(-1)!.total, s.total, CLEAR)), at = all[from + 1]?.at;
  return from < 0 || now - Date.parse(at) > ENOUGH ? null : { was: all[from].total, at };
}

/** The usual price, if this is well below it and seldom seen. Usual is the price in the middle, by how long each lasted. */
function usually(all: Span[], seen: string): number | null {
  const last = all.at(-1)!, to = Math.max(Date.parse(last.at), Date.parse(seen) || 0), whole = to - Date.parse(all[0].at);
  const low = all.filter(s => s.total <= last.total * NEAR).reduce((sum, s) => sum + lasted(s, to), 0);
  if (whole < ENOUGH || low > whole * RARE) return null;
  let left = whole / 2;
  const middle = [...all].sort((a, b) => a.total - b.total).find(s => (left -= lasted(s, to)) <= 0)!.total;
  return below(last.total, middle, WELL) ? middle : null;
}

function saleOn(thing: Thing, rates: Rates, now: number): Sale | null {
  const offer = thing.best?.offer;
  if (!offer || now - Date.parse(lastSeen(offer)) > FRESH) return null;
  const steps: Step[] = offer.history.flatMap(p => { const t = pointAud(p, rates); return t ? [{ at: p.at, total: t.total, shop: offer.shop }] : []; });
  // A fall at this shop, or finding a cheaper shop would look like a sale. And a fall overall, or it has only caught up with another.
  const here = spans(steps), anywhere = spans(thing.steps), fell = fall(here, now), first = fell && offer.history.find(p => p.at === fell.at);
  // You already know about a price you typed in.
  if (!fell || first?.source !== 'import' || !fall(anywhere, now)) return null;
  const usual = [usually(here, lastSeen(offer)), usually(anywhere, thing.seen)], rare = usual.every(u => u != null);
  return { id: first.id, thing, price: thing.price!, was: rare ? Math.min(...usual as number[]) : fell.was, rare };
}

/** Sales on things you might still choose, furthest below what they were first. */
export const sales = (world: World, rates: Rates = {}, now = Date.now()): Sale[] => considering(world).flatMap(t => saleOn(t, rates, now) ?? []).sort((a, b) => a.price / a.was - b.price / b.was);

const KEY = 'keepsake.sales';
/** Sales whose mention you've dismissed. */
export function dismissed(): string[] { try { const ids = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(ids) ? ids : []; } catch { return []; } }
export function dismiss(ids: string[]) {
  const all = [...new Set([...dismissed(), ...ids])].slice(-300);
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* It's back next time. */ }
  return all;
}
