// Which sales are worth mentioning on Finds. Most aren't: a price that's often this low
// is just the price, and a shop's own "was" price isn't evidence, so only prices
// Keepsake has seen for itself count.
import { ENOUGH, lasted, NEAR, spans, type Span } from './graph.ts';
import { lastSeen } from './model.ts';
import { pointAud, type Rates } from './pricing.ts';
import { considering, type Step, type Thing, type World } from './things.ts';

/** id is the recorded price behind it, so a further drop, or the next sale, is a new one. */
export type Sale = { id: string; thing: Thing; price: number; usually: number };

/** At least this far below the usual price, this rarely, and seen this recently. */
const OFF = .1, LEAST = 5, RARE = .25, FRESH = 2 * 864e5;

/** What something usually costs, if it's now well below that and seldom has been. The usual price is the one in the middle, by how long each lasted. */
function usually(all: Span[], seen: string): number | null {
  const now = all.at(-1); if (!now) return null;
  const to = Math.max(Date.parse(now.at), Date.parse(seen) || 0), whole = to - Date.parse(all[0].at);
  const time = (list: Span[]) => list.reduce((sum, s) => sum + lasted(s, to), 0);
  if (whole < ENOUGH || time(all.filter(s => s.total <= now.total * NEAR)) > whole * RARE) return null;
  let left = whole / 2;
  const middle = [...all].sort((a, b) => a.total - b.total).find(s => (left -= lasted(s, to)) <= 0)!.total;
  return middle - now.total >= Math.max(LEAST, middle * OFF) ? middle : null;
}

function saleOn(thing: Thing, rates: Rates, now: number): Sale | null {
  const offer = thing.best?.offer, last = offer?.history.at(-1), before = offer?.history.at(-2);
  // Only a price read from the shop, recently, and on its way down. You already know about one you typed in.
  if (!offer || !last || !before || last.source !== 'import' || now - Date.parse(lastSeen(offer)) > FRESH) return null;
  const price = thing.price!, was = pointAud(before, rates)?.total;
  if (was == null || was <= price) return null;
  // Low for this shop, or finding a cheaper shop would look like a sale. And low for anywhere, or it's only catching up with the others.
  const here: Step[] = offer.history.flatMap(p => { const t = pointAud(p, rates); return t ? [{ at: p.at, total: t.total, shop: offer.shop }] : []; });
  const shop = usually(spans(here), lastSeen(offer)), anywhere = usually(spans(thing.steps), thing.seen);
  return shop == null || anywhere == null ? null : { id: last.id, thing, price, usually: Math.min(shop, anywhere) };
}

/** Sales on things still being considered, furthest below their usual price first. */
export const sales = (world: World, rates: Rates = {}, now = Date.now()): Sale[] => considering(world).flatMap(t => saleOn(t, rates, now) ?? []).sort((a, b) => a.price / a.usually - b.price / b.usually);

const KEY = 'keepsake.sales';
/** Sales whose mention you've dismissed. */
export function dismissed(): string[] { try { const ids = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(ids) ? ids : []; } catch { return []; } }
export function dismiss(ids: string[]) {
  const all = [...new Set([...dismissed(), ...ids])].slice(-300);
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* It's back next time. */ }
  return all;
}
