import { useState } from 'react';
import { Tile } from '@/components/picture';
import { useSelect } from '@/components/row';
import { count } from '@/lib/format';
import { allTags, hasTag, type Thing } from '@/lib/things';
import { glide, useApp } from './state';

function Piece({ thing: t }: { thing: Thing }) {
  const { open } = useApp(), { selecting, on, toggle, hold } = useSelect(t.id);
  return <button className={on ? 'on' : ''} aria-pressed={selecting ? on : undefined} data-g={t.id} onClick={selecting ? toggle : () => open({ k: 'thing', id: t.id })} {...hold}><Tile thing={t}/><span className="nm">{t.name}</span></button>;
}

export function Owned() {
  const { world } = useApp(), { owned } = world, [filter, setFilter] = useState('');
  const tags = allTags(owned), loose = world.kits.length ? owned.filter(t => !t.kits.length) : [], active = filter === '-' ? (loose.length ? '-' : '') : tags.includes(filter) ? filter : '';
  const list = active === '-' ? loose : owned.filter(t => hasTag(t, active));
  const chip = (key: string, name: string) => <button key={key} className="ch" aria-pressed={active === key} onClick={() => glide(() => setFilter(active === key ? '' : key))}>{name}</button>;
  return <>
    <div className="top"><h1>{!owned.length ? 'Nothing here yet' : `${count(owned.length, 'thing')} you own${!world.kits.length ? '' : loose.length ? `, ${loose.length} not in a kit` : ', all in a kit'}`}</h1></div>
    {!owned.length && <p className="mut">Open something and choose Got it when it’s yours, or add what you already have with +.</p>}
    {(tags.length > 0 || loose.length > 0) && <div className="chips">{chip('', 'All')}{loose.length > 0 && loose.length < owned.length && chip('-', 'Not in a kit')}{tags.map(t => chip(t, t))}</div>}
    <div className="shelf">{list.map(t => <Piece key={t.id} thing={t}/>)}</div>
  </>;
}
