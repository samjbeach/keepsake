import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { shortDay } from '@/lib/format';
import { lowest, spanAt, spans, ticks, type Span } from '@/lib/graph';
import { aud } from '@/lib/pricing';
import type { Step } from '@/lib/things';

const W = 340, TOP = 9, H = 104, FOOT = 22;
const when = (s: Span) => { const from = shortDay(s.at), to = s.until && shortDay(s.until); return !to ? `since ${from}` : from === to ? `on ${from}` : `${from} to ${to}`; };

/** The cheapest price over time. Starts on the lowest it has been; touch anywhere else to read that instead. */
export function Graph({ steps, shops }: { steps: Step[]; shops: number }) {
  const all = spans(steps), low = lowest(all), [picked, pick] = useState<string | null>(null);
  if (all.length < 2) return null;
  const totals = all.map(s => s.total), hi = Math.max(...totals), lo = Math.min(...totals), y = (v: number) => TOP + (hi - v) / (hi - lo) * (H - TOP - 16);
  const marks = ticks(all, y, 16), left = Math.max(...marks.map(t => aud(t).length)) * 7.3 + 10, right = W - 7;
  const first = Date.parse(all[0].at), now = Math.max(Date.now(), first + 1), x = (at: string | null) => at ? left + (Date.parse(at) - first) / (now - first) * (right - left) : right;
  const edges = all.map((s): [number, number] => [x(s.at), x(s.until)]), found = all.findIndex(s => s.at === picked), on = found < 0 ? low : found, span = all[on], [a, b] = edges[on];
  const line = `M${left} ${y(all[0].total)}${all.slice(1).map(s => `H${x(s.at)}V${y(s.total)}`).join('')}H${right}`;
  const isLow = span.total - lo < .01, words = `${isLow ? 'Lowest ' : ''}${aud(span.total)}, ${when(span)}${shops > 1 ? `, ${span.shop}` : ''}`;

  const touch = (e: PointerEvent<HTMLDivElement>) => { const box = e.currentTarget.getBoundingClientRect(); pick(all[spanAt((e.clientX - box.left) / box.width * W, edges)].at); };
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: on - 1, ArrowDown: on - 1, ArrowRight: on + 1, ArrowUp: on + 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); pick(all[Math.min(all.length - 1, Math.max(0, to))].at);
  };
  return <div className="hist">
    <p aria-hidden="true">{isLow && 'Lowest '}<b className="num">{aud(span.total)}</b><span>{when(span)}{shops > 1 && `, ${span.shop}`}</span></p>
    <div role="slider" tabIndex={0} aria-label="Price history" aria-valuemin={1} aria-valuemax={all.length} aria-valuenow={on + 1} aria-valuetext={words} onKeyDown={key}
      onPointerDown={touch} onPointerMove={e => { if (e.pointerType === 'mouse' || e.buttons) touch(e); }}>
      <svg viewBox={`0 0 ${W} ${H + FOOT}`} aria-hidden="true">
        {marks.map(t => <g key={t}><path d={`M${left} ${y(t)}H${W}`} stroke="var(--line)"/><text x="0" y={y(t) + 4.5} className={Math.abs(t - span.total) < .01 ? 'on' : ''}>{aud(t)}</text></g>)}
        <path d={`${line}V${H}H${left}z`} fill="var(--sf2)"/>
        <rect x={Math.min(a, right - 4)} width={Math.max(4, b - a)} y={y(span.total)} height={H - y(span.total)} fill="var(--lime)"/>
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round"/>
        <circle cx={right} cy={y(totals.at(-1)!)} r="5" fill="var(--ink)" stroke="var(--bg)" strokeWidth="2"/>
        {span.until && <circle cx={(a + b) / 2} cy={y(span.total)} r="5" fill="var(--lime)" stroke="#20332e" strokeWidth="2"/>}
        <text x={left} y={H + 17}>{shortDay(all[0].at)}</text><text x={W} y={H + 17} textAnchor="end">Now</text>
      </svg>
    </div>
  </div>;
}
