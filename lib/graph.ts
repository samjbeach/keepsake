// Works out what the price graph shows. Drawing it is up to app/sheets/graph.tsx.
import { shortDay } from './format.ts';
import type { Step } from './things.ts';

/** A stretch of time at one price. The last one runs to now. */
export type Span = Step & { until: string | null };

/** Joins neighbouring steps at the same price, so the graph has one stretch per price change. */
export function spans(steps: Step[]): Span[] {
  const out: Span[] = [];
  for (const step of steps) {
    const last = out.at(-1);
    if (last && Math.abs(last.total - step.total) < .01) continue;
    if (last) last.until = step.at;
    out.push({ ...step, until: null });
  }
  return out;
}

/** The lowest price's most recent stretch: the sale you'd want to know about. */
export const lowest = (all: Span[]) => all.reduce((low, s, i) => s.total <= all[low].total + .001 ? i : low, 0);

/** Prices this close count as the same, and it takes this long to say what's usual. */
export const NEAR = 1.02, ENOUGH = 28 * 864e5;
/** How long a price lasted, where to is when it was last checked. */
export const lasted = (s: Span, to: number) => (s.until ? Date.parse(s.until) : to) - Date.parse(s.at);
const share = (part: number) => { const n = Math.round(part * 20) * 5; return n < 5 ? 'less than 5%' : n > 95 ? 'more than 95%' : `about ${n}%`; };
/**
 * How ordinary the current price is. A "sale" that's on half the time is just the price.
 * Prices within 2% count as the same, and time only counts up to the last check.
 */
export function usual(all: Span[], seen: string, today = Date.now()): string {
  const now = all.at(-1); if (!now) return '';
  const first = shortDay(all[0].at);
  if (all.length === 1) return `The lowest and only price seen since ${first}.`;
  const from = Date.parse(all[0].at), to = Math.max(Date.parse(now.at), Date.parse(seen) || 0), last = new Date(to).toISOString();
  if (to - from < ENOUGH) return `It’s too soon to say what’s usual, with prices only since ${first}.`;
  const since = today - to < 7 * 864e5 ? `since ${first}` : `from ${first} to ${shortDay(last)}, when it was last checked`;
  const cheaper = (s: Span) => s.total < now.total / NEAR, dearer = (s: Span) => s.total > now.total * NEAR;
  const time = (fits: (s: Span) => boolean) => share(all.filter(fits).reduce((sum, s) => sum + lasted(s, to), 0) / (to - from));
  if (all.some(dearer)) return `It’s been this price or lower ${time(s => !dearer(s))} of the time ${since}.`;
  return all.some(cheaper) ? `It’s been cheaper than this ${time(cheaper)} of the time ${since}.` : `It’s been about this price ${since}.`;
}

/** Prices to write up the side: lowest, highest and current first, then any others with room. */
export function ticks(all: Span[], y: (total: number) => number, room: number) {
  const totals = all.map(s => s.total), out: number[] = [];
  for (const t of [Math.min(...totals), Math.max(...totals), totals.at(-1)!, ...totals.toReversed()]) if (out.every(o => Math.abs(y(o) - y(t)) >= room)) out.push(t);
  return out;
}

/** The stretch under a finger. A short sale is too thin to hit exactly, so being close is enough. */
export function spanAt(x: number, edges: [number, number][], reach = 13) {
  let best = -1, near = reach;
  edges.forEach(([a, b], i) => { const off = Math.abs(x - (a + b) / 2); if (b - a < reach * 2 && off < near) { near = off; best = i; } });
  if (best >= 0) return best;
  const under = edges.findIndex(([, b]) => x < b);
  return under < 0 ? edges.length - 1 : under;
}
