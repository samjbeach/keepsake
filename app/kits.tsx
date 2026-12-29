import { useEffect, useRef, type CSSProperties } from 'react';
import { Icon } from '@/components/icons';
import { Tile } from '@/components/picture';
import { Row } from '@/components/row';
import { count } from '@/lib/format';
import { aud } from '@/lib/pricing';
import type { KitView } from '@/lib/things';
import { calm, useApp } from './state';

export const GROUNDS = [['Forest', '#203b32'], ['Moss', '#4d6b38'], ['Lagoon', '#2c5a5c'], ['Olive', '#5a5433']] as const;
const look = (v: KitView) => ({ '--k': GROUNDS[v.kit.ground][1], viewTransitionName: `t-${v.kit.id}` } as CSSProperties);
const FIT = 18;

export function Kits() {
  const { world, open, openKit } = useApp(), { kits } = world;
  const near = kits.filter(k => k.lines.length && !k.complete).sort((a, b) => a.missing.length - b.missing.length)[0];
  return <>
    <div className="top"><h1>{near ? `${near.kit.name} is ${count(near.missing.length, 'thing')} short` : kits.some(k => k.complete) ? 'Every kit is complete' : 'Lay out a kit'}</h1></div>
    {!kits.length && <p className="mut" style={{ paddingBottom: 20 }}>A kit is a tray for things that go together, like backpacking, car camping or a first-aid box. What you have is filled in. What’s missing is outlined, with what it would cost.</p>}
    {kits.map(v => <button key={v.kit.id} className={`tray ${v.complete ? 'full' : ''}`} style={look(v)} onClick={() => openKit(v.kit.id)}>
      <span className="hd"><h2>{v.kit.name}</h2><span className="num">{v.complete ? 'Complete' : v.lines.length ? `${v.ready} of ${v.lines.length}` : 'Empty'}</span></span>
      <span className="g">{v.lines.slice(0, v.lines.length > FIT ? FIT - 1 : FIT).map(t => <Tile key={t.id} thing={t} tray/>)}{v.lines.length > FIT && <span className="more">+{v.lines.length - FIT + 1}</span>}</span>
    </button>)}
    <button className="new" onClick={() => open({ k: 'newkit' })}><Icon name="plus"/>New kit</button>
  </>;
}

export function KitPage({ view: v }: { view: KitView }) {
  const { open, back } = useApp(), tray = useRef<HTMLDivElement>(null);
  // A tile lands when you get the thing; the whole tray ripples when that was the last one.
  const had = useRef(new Set(v.lines.filter(t => t.state === 'have').map(t => t.id))), complete = useRef(v.complete);
  useEffect(() => {
    const now = new Set(v.lines.filter(t => t.state === 'have').map(t => t.id)), done = v.complete && !complete.current;
    if (!calm()) v.lines.forEach((t, n) => {
      if (done || (now.has(t.id) && !had.current.has(t.id))) tray.current?.children[n]?.animate([{ scale: .72 }, { scale: 1 }], { duration: 520, delay: done ? n * 35 : 60, easing: 'cubic-bezier(.3,1.7,.5,1)', fill: 'backwards' });
    });
    had.current = now; complete.current = v.complete;
  }, [v]);
  const missing = [...v.missing].sort((a, b) => (b.price ?? -1) - (a.price ?? -1)), have = v.lines.filter(t => t.state === 'have');
  const cost = v.cost ? `About ${aud(Math.round(v.cost))} to go${v.unpriced ? `, plus ${v.unpriced} with no price` : ''}` : 'Nothing priced yet';
  return <>
    <section className={`tray hero ${v.complete ? 'full' : ''}`} style={look(v)}>
      <div className="nav"><button className="ib" aria-label="Back" onClick={back}><Icon name="back"/></button><button className="ib" aria-label="Kit options" onClick={() => open({ k: 'kit', kit: v.kit.id })}><Icon name="more"/></button></div>
      <h1>{v.kit.name}</h1>
      <p className="num">{!v.lines.length ? 'An empty tray. Add what goes in it.' : v.complete ? v.lines.length === 1 ? 'The one thing in it is here' : `All ${v.lines.length} things are here` : `${v.ready} of ${v.lines.length} here. ${cost}`}</p>
      <div className="g" ref={tray}>{v.lines.map(t => <button key={t.id} onClick={() => open({ k: 'thing', id: t.chosen?.id ?? t.id })} aria-label={`${(t.chosen ?? t).name}, ${t.state === 'have' ? 'have' : 'still to get'}`}><Tile thing={t} tray/></button>)}</div>
    </section>
    {missing.length > 0 && <><div className="sec"><h2>Still to get</h2></div>{missing.map(t => <Row key={t.id} thing={t} inKit/>)}</>}
    {have.length > 0 && <><div className="sec"><h2>Have</h2></div>{have.map(t => <Row key={t.id} thing={t} inKit/>)}</>}
  </>;
}
