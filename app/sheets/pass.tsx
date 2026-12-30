import { useState, type FormEvent } from 'react';
import { Row } from '@/components/row';
import { pass } from '@/lib/actions';
import { count } from '@/lib/format';
import { haptic, SHEET_AWAY, useApp } from '../state';

/** The moment of deciding. A reason is worth having later, but never required. */
export function PassSheet({ ids }: { ids: string[] }) {
  const { world, act, pop, select, sheets } = useApp(), things = ids.flatMap(id => world.things.get(id) ?? []), one = things.length === 1 ? things[0] : undefined, [why, setWhy] = useState(one?.why ?? '');
  if (!things.length) return null;
  const kits = one && !one.of ? one.kits : [], list = one?.of?.chosenId === one?.id ? one?.of : undefined;
  const decide = (e: FormEvent) => {
    e.preventDefault(); haptic(10); select(null);
    // Leaves this sheet and the one it came from, so an option takes you back to its project.
    pop(); pop();
    const note = one ? `Decided against ${one.name}${kits.length ? `. It’s out of ${kits.length > 1 ? count(kits.length, 'kit') : kits[0].name}` : ''}${list ? `. ${list.name} is open again` : ''}` : `Decided against ${count(things.length, 'thing')}`;
    setTimeout(() => void act(d => pass(d, things, why), note), sheets.length > 2 ? 0 : SHEET_AWAY);
  };
  return <form className="pane" onSubmit={decide}><div className="sb">
    <h2>Decided against {one ? one.name : count(things.length, 'thing')}</h2>
    <p className="mut">{one ? 'It leaves your finds, and its notes and prices are kept. If you come across it again, Keepsake will remind you.' : 'They leave your finds, and their notes and prices are kept.'}</p>
    <label className="lb" htmlFor="why">Why? <small>optional</small></label><input className="fd" id="why" data-focus maxLength={500} autoComplete="off" enterKeyHint="done" placeholder="Too heavy, or the one I have is fine" value={why} onChange={e => setWhy(e.target.value)}/>
  </div><div className="sf"><button className="go">Decided against</button></div></form>;
}

export function PassedSheet() {
  const { world } = useApp();
  return <div className="sb"><h2>Decided against</h2>
    {world.passed.map(t => <Row key={t.id} thing={t} plain/>)}
    {!world.passed.length && <p className="emp">Nothing here now.</p>}
  </div>;
}
