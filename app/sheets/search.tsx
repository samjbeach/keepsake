import { useState } from 'react';
import { Row } from '@/components/row';
import { search } from '@/lib/things';
import { useApp } from '../state';

export function SearchSheet() {
  const { world, close, openKit } = useApp(), [query, setQuery] = useState(''), q = query.trim().toLowerCase();
  const kits = q ? world.kits.filter(k => k.kit.name.toLowerCase().includes(q)) : [], things = search(world.things.values(), query).slice(0, 60);
  return <div className="sb" style={{ minHeight: '70dvh' }}><input className="fd" type="search" data-focus aria-label="Search everything" placeholder="Search everything" autoComplete="off" enterKeyHint="search" value={query} onChange={e => setQuery(e.target.value)}/>
    {kits.map(v => <div className="shop" key={v.kit.id}><span className="n">{v.kit.name}<small>Kit, {v.ready} of {v.lines.length}</small></span><button className="sm" onClick={() => { close(); openKit(v.kit.id); }}>Open</button></div>)}
    {things.map(t => <Row key={t.id} thing={t} plain/>)}
    {!kits.length && !things.length && <p className="emp">{q ? 'Nothing matches.' : 'Looks through names, shops, tags and notes.'}</p>}
  </div>;
}
