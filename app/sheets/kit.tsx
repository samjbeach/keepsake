import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '@/components/icons';
import { Tile } from '@/components/picture';
import { discard, have, intoProject, setInKit } from '@/lib/actions';
import { count, findLink } from '@/lib/format';
import { newKit, newProject } from '@/lib/model';
import { allTags, buildWorld, hasTag, type Thing } from '@/lib/things';
import { GROUNDS } from '../kits';
import { haptic, SHEET_AWAY, useApp } from '../state';
import { useDraft } from './parts';

const status = (t: Thing) => t.state === 'have' ? 'Have' : t.state === 'deciding' ? count(t.options.length, 'option') : t.state === 'gap' ? 'Placeholder' : 'On your list';

/** Search what's saved, or type something new. Taps are saved as you go. */
export function PickSheet({ id }: { id: string }) {
  const { world, act, close, push, say } = useApp(), kit = world.kits.find(k => k.kit.id === id), [text, setText] = useState(''), [tag, setTag] = useState('');
  const all = useMemo(() => [...world.open, ...world.owned].sort((a, b) => Number(b.state === 'have') - Number(a.state === 'have') || a.name.localeCompare(b.name)), [world.open, world.owned]);
  if (!kit) return null;
  const q = text.trim().toLowerCase(), tags = allTags(all), shown = tags.includes(tag) ? tag : '', list = all.filter(t => (!q || t.name.toLowerCase().includes(q)) && hasTag(t, shown)), exact = all.find(t => t.name.toLowerCase() === q);
  const preview = q && !exact ? [...buildWorld({ items: [], projects: [newProject({ name: text.trim() })], kits: [] }).things.values()][0] : null;
  const toggle = (t: Thing) => { haptic(6); const on = t.kits.some(k => k.id === id); void act(d => setInKit(d, id, on && t.of ? [t.id, t.of.id] : [t.id], !on)); };
  const add = (owned: boolean) => {
    const name = text.trim(); if (!name) return;
    if (findLink(name)) { push({ k: 'add', text: name, kit: id }); return; }
    if (exact) { if (!exact.kits.some(k => k.id === id)) toggle(exact); setText(''); return; }
    const made = newProject({ name: name.slice(0, 80), haveAt: owned ? new Date().toISOString() : null, tags: shown ? [shown] : [] });
    haptic(8); setText('');
    void act(d => ({ projects: [made], kits: d.kits.filter(k => k.id === id).map(k => ({ ...k, lines: [...k.lines, made.id] })) })).then(ok => { if (ok) say(`${name} added. ${count(kit.lines.length + 1, 'thing')} in ${kit.kit.name}`); });
  };
  return <><div className="sb"><h2>Add to {kit.kit.name}</h2>
    <form onSubmit={e => { e.preventDefault(); add(false); }}><input className="fd" data-focus aria-label="Search your things, or type a new one" placeholder="Search, or type a new one" autoComplete="off" enterKeyHint="done" value={text} onChange={e => setText(e.target.value)}/></form>
    {preview && <><div className="pv"><Tile thing={preview}/><p><b>{text.trim()}</b>{findLink(text) ? 'Saves this product and adds it here.' : 'New. No product needed.'}</p></div><div className="inl ev">{findLink(text) ? <button className="sm dk" onClick={() => add(false)}>Next</button> : <><button className="sm" onClick={() => add(true)}>Have it</button><button className="sm dk" onClick={() => add(false)}>Need it</button></>}</div></>}
    {tags.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{tags.map(t => <button className="ch" key={t} aria-pressed={shown === t} onClick={() => setTag(shown === t ? '' : t)}>{t}</button>)}</div>}
    {list.map(t => { const on = t.kits.some(k => k.id === id); return <div className="rw" key={t.id}><button className="op" aria-pressed={on} onClick={() => toggle(t)}><Tile thing={t}/><span className="tx"><b>{t.name}</b><span>{status(t)}</span></span><span className={`ck box ${on ? 'on' : ''}`}><i><Icon name="ok"/></i></span></button></div>; })}
    {!list.length && !q && <p className="emp">Nothing saved yet. Type the first thing this kit needs.</p>}
  </div><div className="sf"><button className="go" onClick={close}>Done</button></div></>;
}

export function KitSheet({ id }: { id: string }) {
  const { world, act, close, back, openKit } = useApp(), kit = world.kits.find(k => k.kit.id === id)?.kit;
  const name = useDraft(kit?.name ?? '', value => { if (value.trim()) void act(d => ({ kits: d.kits.filter(k => k.id === id).map(k => ({ ...k, name: value.trim() })) })); });
  if (!kit) return null;
  const copy = async () => { const made = newKit({ name: `${kit.name.slice(0, 74)} copy`, ground: (kit.ground + 1) % 4, lines: kit.lines }); if (await act(() => ({ kits: [made] }))) { close(); setTimeout(() => openKit(made.id), SHEET_AWAY); } };
  const remove = () => { close(); setTimeout(() => { back(); void act(d => ({ remove: d.kits.filter(k => k.id === id).map(k => ({ kind: 'kits' as const, id, revision: k.revision })) }), `${kit.name} deleted. Its things are still saved`, true); }, SHEET_AWAY); };
  return <><div className="sb"><h2>Kit options</h2>
    <label className="lb" htmlFor="kit-name" style={{ paddingTop: 0 }}>Name</label><input className="fd" id="kit-name" maxLength={80} autoComplete="off" {...name.bind}/>
    <div className="sec"><h3>Tray</h3></div><div className="sw">{GROUNDS.map(([title, colour], n) => <button key={title} style={{ '--k': colour } as React.CSSProperties} aria-label={title} aria-pressed={kit.ground === n} onClick={() => { haptic(5); void act(d => ({ kits: d.kits.filter(k => k.id === id).map(k => ({ ...k, ground: n })) })); }}/>)}</div>
  </div><div className="sf"><button className="go alt" onClick={remove}>Delete</button><button className="go alt" onClick={() => void copy()}>Duplicate</button></div></>;
}

export function NewKitSheet({ ids }: { ids?: string[] }) {
  const { world, act, close, openKit, select } = useApp(), [name, setName] = useState(''), [start, setStart] = useState(''), given = ids?.flatMap(i => world.things.get(i) ?? []) ?? [];
  const all = [...world.open, ...world.owned], tags = allTags(all);
  const chip = (key: string, label: string) => <button type="button" key={key} className="ch" aria-pressed={start === key} onClick={() => setStart(key)}><span>{label}</span></button>;
  async function create(e: FormEvent) {
    e.preventDefault(); if (!name.trim()) return;
    const [kind, value] = [start.slice(0, 1), start.slice(2)];
    const lines = given.length ? given.map(t => t.id) : kind === 'k' ? world.kits.find(k => k.kit.id === value)?.kit.lines ?? [] : kind === 't' ? all.filter(t => hasTag(t, value)).map(t => t.id) : [];
    const made = newKit({ name: name.trim(), ground: world.kits.length % 4, lines });
    if (await act(() => ({ kits: [made] }))) { haptic(10); close(); select(null); setTimeout(() => openKit(made.id), SHEET_AWAY); }
  }
  return <form className="pane" onSubmit={create}><div className="sb"><h2>New kit</h2><input className="fd" data-focus aria-label="Kit name" placeholder="Weekend away, first-aid, espresso…" maxLength={80} autoComplete="off" enterKeyHint="done" value={name} onChange={e => setName(e.target.value)}/>
    {given.length ? <p className="hint">Starts with {given.length === 1 ? given[0].name : count(given.length, 'thing')}.</p> : (world.kits.length > 0 || tags.length > 0) && <><div className="sec"><h3>Start with</h3></div><div className="chips wrap">{chip('', 'Empty')}{world.kits.map(({ kit }) => chip(`k:${kit.id}`, `A copy of ${kit.name}`))}{tags.map(t => chip(`t:${t}`, `Tagged ${t}`))}</div></>}
  </div><div className="sf"><button className="go" disabled={!name.trim()}>Lay it out</button></div></form>;
}

export function BulkSheet({ ids }: { ids: string[] }) {
  const { world, act, close, push, select } = useApp(), [name, setName] = useState(''), things = ids.flatMap(i => world.things.get(i) ?? []);
  const products = things.every(t => t.item), open = things.filter(t => t.state === 'want' || t.state === 'gap'), n = count(things.length, 'thing');
  const finish = (run: () => void) => { haptic(10); close(); select(null); setTimeout(run, SHEET_AWAY); };
  const project = (e: FormEvent) => { e.preventDefault(); const made = newProject({ name: name.trim() }); if (made.name) finish(() => void act(d => intoProject(d, ids, made), `${n} in ${made.name}`)); };
  const undecided = things.every(t => t.state !== 'have' && t.state !== 'passed');
  return <><div className="sb"><h2>{n}</h2>
    <div className="sec" style={{ paddingTop: 0 }}><h3>Add to a kit</h3></div><div className="chips wrap">{world.kits.map(({ kit }) => <button className="ch" key={kit.id} onClick={() => finish(() => void act(d => setInKit(d, kit.id, ids, true), `${n} added to ${kit.name}`))}><span>{kit.name}</span></button>)}<button className="ch" onClick={() => push({ k: 'newkit', ids })}><Icon name="plus"/>New kit</button></div>
    {products && things.some(t => t.state !== 'have') && <><div className="sec"><h3>Compare in a project</h3></div><div className="chips wrap">{world.open.filter(t => t.project).map(t => <button className="ch" key={t.id} onClick={() => finish(() => void act(d => intoProject(d, ids, t.project!), `${n} added to ${t.name}`))}><span>{t.name}</span></button>)}</div>
      <form className="inl" onSubmit={project}><input className="fd" aria-label="New project" placeholder="New project" maxLength={80} autoComplete="off" value={name} onChange={e => setName(e.target.value)}/><button className="sm" disabled={!name.trim()}>Create</button></form></>}
    {things.some(t => t.image && t.picture) && <><div className="sec"><h3>Picture</h3></div><div className="chips wrap">{([['photo', 'Photo everywhere'], ['drawing', 'Drawing everywhere'], ['', 'Photo in lists, drawing in kits']] as const).map(([kind, label]) => <button className="ch" key={kind} onClick={() => finish(() => void act(d => ({ items: d.items.filter(i => ids.includes(i.id)).flatMap(i => { const t = world.things.get(i.id)!, art = kind === 'drawing' ? t.picture : kind; return t.image && t.picture ? [{ ...i, art }] : []; }) }), 'Pictures changed'))}><span>{label}</span></button>)}</div></>}
    {undecided && <button className="tb" style={{ marginTop: 14 }} onClick={() => push({ k: 'pass', ids })}>Decided against {things.length > 1 ? 'these' : 'this'}</button>}
  </div><div className="sf"><button className="go alt" onClick={() => finish(() => void act(d => discard(d, things), `${n} removed`))}>Remove</button>{open.length === things.length && <button className="go" onClick={() => finish(() => void act(d => have(d, things), `Got ${n}`))}><Icon name="ok"/>Got them</button>}</div></>;
}
