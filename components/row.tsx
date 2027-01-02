import { useEffect, useRef, useState } from 'react';
import { haptic, SHEET_AWAY, useApp } from '@/app/state';
import { have, unhave } from '@/lib/actions';
import { age, ago, count } from '@/lib/format';
import { lastSeen } from '@/lib/model';
import { aud } from '@/lib/pricing';
import { isShortlist, type Thing } from '@/lib/things';
import { Icon } from './icons';
import { Tile } from './picture';

/** "I've got this", from a kit or from the thing itself. A shortlist asks which one first. */
export function useGot() {
  const { act, open, sheets, close, world } = useApp();
  return (thing: Thing) => {
    if (thing.state === 'deciding') { open({ k: 'thing', id: thing.id, ask: true }); return; }
    const on = thing.state !== 'have', done = new Set(world.kits.filter(k => k.complete).map(k => k.kit.id));
    haptic(on ? [14, 40, 22] : 8);
    if (sheets.length) close();
    setTimeout(() => void act(d => on ? have(d, [thing]) : unhave(d, thing), after => {
      const finished = after.kits.find(k => k.complete && !done.has(k.kit.id)), n = thing.kits.length;
      return finished ? `${finished.kit.name} is complete` : !on ? 'Back in Finds' : n > 1 ? `Got it. That fills a gap in ${n} kits` : n ? `Got it. ${thing.kits[0].name} is one closer` : 'Got it. Moved to Owned';
    }), sheets.length ? SHEET_AWAY : 240);
  };
}

export function Check({ thing }: { thing: Thing }) {
  const got = useGot(), on = thing.state === 'have', [flip, setFlip] = useState(false), name = (thing.chosen ?? thing).name;
  useEffect(() => setFlip(false), [on]);
  useEffect(() => { if (!flip) return; const t = setTimeout(() => setFlip(false), 1500); return () => clearTimeout(t); }, [flip]);
  return <button className={`ck ${flip ? 'pop' : ''}`} aria-pressed={on !== flip} aria-label={on ? `You have ${name}. Undo` : `Got ${name}`} disabled={flip}
    onClick={() => { if (thing.state !== 'deciding') setFlip(true); got(thing); }}><i><Icon name="ok"/></i></button>;
}

/** Press and hold to start selecting. */
export function useHold(run: () => void) {
  const timer = useRef(0), held = useRef(false), stop = () => clearTimeout(timer.current);
  return {
    onPointerDown: () => { held.current = false; stop(); timer.current = window.setTimeout(() => { held.current = true; run(); }, 480); },
    onPointerUp: stop, onPointerCancel: stop, onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (!held.current) { stop(); held.current = true; run(); } },
    onClickCapture: (e: React.MouseEvent) => { if (held.current) { e.stopPropagation(); held.current = false; } },
  };
}
export function useSelect(id: string) {
  const { selected, select } = useApp(), on = !!selected?.includes(id);
  const toggle = () => { haptic(6); const next = on ? selected!.filter(x => x !== id) : [...selected ?? [], id]; select(next.length || !on ? next : null); };
  const hold = useHold(() => { if (!selected) { haptic(18); select([id]); } });
  return { selecting: !!selected, on, toggle, hold };
}

/** The prices only you can check, by the one seen longest ago. Nothing without a relay, when that's all of them. */
export function useByHand(t: Thing) {
  const { canRead } = useApp();
  if (!canRead || !t.byHand.length) return null;
  const seen = t.byHand.map(lastSeen).sort()[0];
  return { seen, recent: !!seen && Date.now() - Date.parse(seen) < 7 * 864e5 };
}
/** Only a mark, coloured once the price is over a week old. What it means is on the thing's own page. */
export function Flag({ thing }: { thing: Thing }) {
  const hand = useByHand(thing);
  return hand && <span className={`flag ${hand.recent ? '' : 'due'}`} role="img" aria-label={hand.recent ? `Price from ${age(hand.seen)}` : 'Check price yourself'}><Icon name="flag"/></span>;
}

function about(t: Thing, inKit: boolean) {
  if (t.state === 'passed') return `Decided against ${ago(t.passedAt)}${t.why ? `: ${t.why}` : ''}`;
  const n = t.kits.length, where = n > 1 || (!inKit && n) ? `in ${count(n, 'kit')}` : '';
  const what = t.chosen ? `${t.name}, chosen` : t.state === 'deciding' ? count(t.options.filter(o => o.state !== 'have').length, 'option') : isShortlist(t) ? 'No options yet' : t.state === 'gap' ? 'Placeholder' : t.state === 'have' ? inKit ? '' : 'Yours' : t.best ? t.best.offer.shop : t.unpriced ? 'AUD rate needed' : t.item?.offers[0]?.shop ?? 'No price yet';
  const text = [what, where].filter(Boolean).join(', ');
  return /^[\w-]+\./.test(text) ? text : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Only a kit has ticks, because putting something in one says you need it. Anywhere else, a find isn't a task. */
export function Row({ thing: t, inKit = false, plain = false, note }: { thing: Thing; inKit?: boolean; plain?: boolean; /** Said in place of the usual line about it, where it's shown as well as in its list. */ note?: string }) {
  const { open, push, sheets } = useApp(), { selecting, on, toggle, hold } = useSelect(t.id), picking = selecting && !plain && !inKit;
  const show = () => (sheets.length ? push : open)({ k: 'thing', id: t.chosen?.id ?? t.id });
  const price = t.state === 'have' || t.state === 'passed' ? null : t.price;
  const saved = !inKit && t.state !== 'have' && t.state !== 'passed' ? `saved ${age(t.createdAt)}` : '';
  return <div className="rw" data-g={note ? undefined : t.id}>
    <button className="op" onClick={picking ? toggle : show} aria-pressed={picking ? on : undefined} {...(plain || inKit ? {} : hold)}>
      <Tile thing={t}/>
      <span className="tx"><b>{t.pinned && t.state !== 'have' && <Icon name="pin" className="pin"/>}{(t.chosen ?? t).name}</b>{t.notes && !inKit && <q>{t.notes}</q>}<span>{note ?? <>{about(t, inKit)}{saved && <>, <i>{saved}</i></>}</>}</span></span>
      {price != null ? <span className="pr num"><span className="now"><Flag thing={t}/>{t.prices.length > 1 && <span className="fr">from </span>}{t.best?.estimated && <span className="fr">≈ </span>}{aud(price)}</span>{t.low != null && <small>lowest {aud(t.low)}</small>}</span> : <span className="pr"><Flag thing={t}/></span>}
    </button>
    {picking ? <span className={`ck box ${on ? 'on' : ''}`} onClick={toggle}><i><Icon name="ok"/></i></span> : inKit && <Check thing={t}/>}
  </div>;
}
