// Works out what the price graph shows. Drawing it is up to app/sheets/graph.tsx.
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
