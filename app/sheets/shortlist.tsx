import { useState, type FormEvent } from 'react';
import { setOptions } from '@/lib/actions';
import { newProject } from '@/lib/model';
import { matchPicture } from '@/lib/pictures';
import { aud } from '@/lib/pricing';
import { alike, type Thing } from '@/lib/things';
import { haptic, useApp } from '../state';
import { PickRow, TagPicker } from './parts';

const price = (t: Thing) => t.state === 'have' ? 'Yours' : t.price != null ? `${aud(t.price)}, lowest ${aud(t.low!)}` : 'No price yet';

/** Makes a shortlist, or changes what's on one. Nothing is saved until the end, so a stray tap costs nothing. */
export function ShortlistSheet({ id, ids = [], tags: first = [] }: { id?: string; ids?: string[]; tags?: string[] }) {
  const { world, act, open, pop, select } = useApp(), t = id ? world.things.get(id) : undefined;
  const [now] = useState(() => t ? t.options.filter(o => o.state === 'want').map(o => o.id) : ids), [picked, setPicked] = useState(now), [name, setName] = useState(''), [tags, setTags] = useState(first), [text, setText] = useState(''), [saving, setSaving] = useState(false);
  if (id && !t) return null;
  const called = (t?.name ?? name).trim(), q = text.trim().toLowerCase(), drawn = matchPicture(called);
  // Making one that's already here, even as a placeholder, adds to it and keeps its place in any kit.
  const same = t ? undefined : [...world.things.values()].find(o => o.project && ['gap', 'deciding', 'want'].includes(o.state) && o.name.toLowerCase() === called.toLowerCase());
  // What's already on it comes first, then whatever sounds like it.
  const near = (o: Thing) => now.includes(o.id) ? 99 : alike({ name: called }, o) * 2 + Number(!!drawn && o.picture === drawn);
  const all = [...new Set([...now.flatMap(i => world.things.get(i) ?? []), ...world.open.filter(o => o.item)])], list = all.filter(o => o.name.toLowerCase().includes(q)).sort((a, b) => near(b) - near(a));
  const toggle = (o: Thing) => { haptic(6); setPicked(p => p.includes(o.id) ? p.filter(x => x !== o.id) : [...p, o.id]); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!called || saving) return;
    setSaving(true);
    const made = newProject({ name: called.slice(0, 80), tags }), into = t ?? same, keep = same ? same.options.map(o => o.id) : [];
    const ok = await act(d => { const row = into && d.projects.find(p => p.id === into.id); return setOptions(d, row ? { ...row, tags: [...new Set([...row.tags, ...tags])] } : made, [...keep, ...picked]); }, t ? `${t.name} updated` : same ? `Added to ${same.name}` : `${called} is ready`, true);
    setSaving(false); if (!ok) return;
    haptic(10); select(null);
    if (t) pop(); else open({ k: 'thing', id: into?.id ?? made.id });
  };
  return <form className="pane" onSubmit={save}><div className="sb">
    <h2>{t ? `Options for ${t.name}` : 'New shortlist'}</h2>
    {!t && <><input className="fd" data-focus aria-label="What are you choosing?" placeholder="What are you choosing? Tent, kettle…" maxLength={80} autoComplete="off" enterKeyHint="done" value={name} onChange={e => setName(e.target.value)}/>
      <p className="hint">{same ? `You already have ${same.name}, so this adds to it.` : 'For comparing a few of the same thing, side by side.'}</p>
      <div className="lb">Tags <small>optional</small></div><TagPicker tags={tags} set={setTags}/></>}
    {all.length > 0 && <div className="sec"><h3>{t ? 'Tick what belongs on it' : 'Put these on it'}</h3></div>}
    {all.length > 8 && <input className="fd" type="search" aria-label="Search your finds" placeholder="Search your finds" autoComplete="off" value={text} onChange={e => setText(e.target.value)}/>}
    {list.map(o => <PickRow key={o.id} thing={o} about={price(o)} on={picked.includes(o.id)} toggle={() => toggle(o)}/>)}
    {!all.length && <p className="hint">You can add options to it next.</p>}
    {all.length > 0 && !list.length && <p className="emp">Nothing matches.</p>}
  </div><div className="sf"><button className="go" disabled={!called || saving}>{t ? 'Save' : same ? 'Add to it' : 'Create'}</button></div></form>;
}
