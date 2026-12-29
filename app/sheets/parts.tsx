import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Icon } from '@/components/icons';
import { setInKit } from '@/lib/actions';
import type { PriceDraft } from '@/lib/format';
import type { Thing } from '@/lib/things';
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
