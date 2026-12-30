import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Icon } from '@/components/icons';
import { Tile } from '@/components/picture';
import { intoProject, outOfProject, setInKit } from '@/lib/actions';
import { count, type PriceDraft } from '@/lib/format';
import { parseTags } from '@/lib/model';
import { allTags, placesFor, type Thing } from '@/lib/things';
import { haptic, useApp } from '../state';

/** A field that saves itself when you leave it, close the sheet or switch apps. */
export function useDraft(saved: string, save: (value: string) => void) {
  const [value, set] = useState(saved), now = useRef({ value, saved, save });
  now.current = { value, saved, save };
  const flush = useCallback(() => { const n = now.current; if (n.value !== n.saved) n.save(n.value); }, []);
  useEffect(() => {
    const hidden = () => { if (document.hidden) flush(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); flush(); };
  }, [flush]);
  return { set, flush, bind: { value, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(e.target.value), onBlur: flush } };
}

export function KitChips({ thing }: { thing: Thing }) {
  const { world, act, push } = useApp();
  return <><div className="sec"><h3>In these kits</h3></div><div className="chips wrap">{world.kits.map(({ kit }) => {
    const on = thing.kits.some(k => k.id === kit.id);
    // A chosen option can be in a kit through its project, so taking it out takes both.
    return <button key={kit.id} className="ch" aria-pressed={on} onClick={() => { haptic(6); void act(d => setInKit(d, kit.id, on && thing.of ? [thing.id, thing.of.id] : [thing.id], !on)); }}>{on && <Icon name="ok"/>}<span>{kit.name}</span></button>;
  })}<button className="ch" onClick={() => push({ k: 'newkit', ids: [thing.id] })}><Icon name="plus"/>New kit</button></div></>;
}

/** The shortlist it's on, if any, and others it could go on. It's on one at a time. */
export function ShortlistChips({ thing: t }: { thing: Thing }) {
  const { world, act, push } = useApp(), list = t.of && world.things.get(t.of.id), kits = (k: Thing['kits']) => k.length > 1 ? count(k.length, 'kit') : k[0].name;
  const tap = (p: Thing) => {
    haptic(6);
    if (p === list) { void act(d => outOfProject(d, t.id), `${t.name} is off ${p.name}`); return; }
    void act(d => { const row = d.projects.find(x => x.id === p.id); return row ? intoProject(d, [t.id], row) : {}; }, `On ${p.name} now${!list && t.kits.length ? `, which takes its place in ${kits(t.kits)}` : ''}`);
  };
  return <><div className="sec"><h3>Shortlist</h3></div><div className="chips wrap" role="group" aria-label="Shortlist">{[...(list ? [list] : []), ...placesFor(world, t).filter(p => p !== list)].map(p => <button key={p.id} className="ch" aria-pressed={p === list} onClick={() => tap(p)}>{p === list && <Icon name="ok"/>}<span>{p.name}</span></button>)}<button className="ch" onClick={() => push({ k: 'shortlist', ids: [t.id] })}><Icon name="plus"/>New shortlist</button></div>
    {list?.state === 'deciding' && list.kits.length > 0 && <p className="hint">{list.name} is in {kits(list.kits)}. Whichever you choose takes that place.</p>}
  </>;
}

/** Tap the tags you use, or type a new one. Leaving the field keeps what you typed. */
export function TagPicker({ tags, set }: { tags: string[]; set: (tags: string[]) => void }) {
  const { world } = useApp(), all = [...world.things.values()], uses = (tag: string) => all.filter(t => t.tags.includes(tag)).length;
  // One you've just taken off stays in reach, even if nothing else has it.
  const [here, setHere] = useState(tags), known = allTags(all).sort((a, b) => uses(b) - uses(a)).slice(0, 16).sort();
  const add = (text: string) => { const more = parseTags(text); draft.set(''); setHere(h => [...h, ...more]); if (more.some(t => !tags.includes(t))) set([...new Set([...tags, ...more])]); };
  const draft: ReturnType<typeof useDraft> = useDraft('', add);
  return <div className="chips wrap" role="group" aria-label="Tags">{[...new Set([...known, ...here, ...tags])].map(t => {
    const on = tags.includes(t);
    return <button type="button" className="ch" key={t} aria-pressed={on} onClick={() => { haptic(5); set(on ? tags.filter(x => x !== t) : [...tags, t]); }}>{on && <Icon name="ok"/>}<span>{t}</span></button>;
  })}<label className="ch ty"><Icon name="plus"/><input aria-label="New tag" placeholder="New tag" maxLength={32} autoComplete="off" autoCapitalize="off" enterKeyHint="done" {...draft.bind} onChange={e => e.target.value.includes(',') ? add(e.target.value) : draft.set(e.target.value)} onKeyDown={e => { if (e.key !== 'Enter') return; e.preventDefault(); /* It never saves the whole form. */ if (draft.bind.value) add(draft.bind.value); else e.currentTarget.blur(); }}/></label></div>;
}

/** A row with a box, for choosing several. */
export function PickRow({ thing, about, on, toggle }: { thing: Thing; about: string; on: boolean; toggle: () => void }) {
  return <div className="rw"><button type="button" className="op" aria-pressed={on} onClick={toggle}><Tile thing={thing}/><span className="tx"><b>{thing.name}</b><span>{about}</span></span><span className={`ck box ${on ? 'on' : ''}`}><i><Icon name="ok"/></i></span></button></div>;
}

const COMMON = ['NZD', 'USD', 'EUR', 'GBP', 'JPY', 'CAD'];
export function PriceFields({ draft, set, label, focus = false }: { draft: PriceDraft; set: (draft: PriceDraft) => void; label: string; focus?: boolean }) {
  const { rates } = useApp(), [shipping, setShipping] = useState(!!draft.shipping), others = Object.keys(rates).filter(c => c !== 'AUD');
  const currencies = [...new Set(['AUD', ...COMMON.filter(c => !others.length || others.includes(c)), ...others.sort(), draft.currency])];
  const change = (more: Partial<PriceDraft>) => set({ ...draft, source: 'manual', ...more });
  const foreign = draft.currency !== 'AUD', rate = rates[draft.currency]?.rate;
  return <>
    <label className="lb" htmlFor="price">{label}</label>
    <div className="cols"><input className="fd num" id="price" data-focus={focus || undefined} inputMode="decimal" autoComplete="off" placeholder="Optional" value={draft.price} onChange={e => change({ price: e.target.value })}/><select className="fd" aria-label="Currency" value={draft.currency} onChange={e => change({ currency: e.target.value, rate: '' })}>{currencies.map(c => <option key={c}>{c}</option>)}</select></div>
    {foreign && (!rate || draft.rate) ? <><label className="lb" htmlFor="rate">1 {draft.currency} in Australian dollars</label><input className="fd num" id="rate" inputMode="decimal" autoComplete="off" value={draft.rate} onChange={e => change({ rate: e.target.value })}/></> : foreign && <p className="hint">Converted at 1 {draft.currency} = {rate!.toFixed(rate! < .1 ? 4 : 2)} AUD.</p>}
    {shipping ? <><label className="lb" htmlFor="shipping">Shipping <small>added to the total</small></label><input className="fd num" id="shipping" inputMode="decimal" autoComplete="off" value={draft.shipping} onChange={e => change({ shipping: e.target.value })}/></> : <button type="button" className="tb" onClick={() => setShipping(true)}><Icon name="plus"/>Shipping</button>}
  </>;
}
