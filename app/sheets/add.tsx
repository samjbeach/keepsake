import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/icons';
import { Tile } from '@/components/picture';
import { Row } from '@/components/row';
import { blankPrice, cleanTitle, findLink, toPoint } from '@/lib/format';
import { miss, NO_PRICE } from '@/lib/check';
import { importProduct, nameFromLink, RelayError, shopName } from '@/lib/importer';
import { newItem, newProject, webUrl, type Offer } from '@/lib/model';
import type { Batch } from '@/lib/store';
import { matchPicture } from '@/lib/pictures';
import { buildWorld, placesFor, sameKind, sameThing } from '@/lib/things';
import { haptic, SHEET_AWAY, useApp } from '../state';
import { ArtPicker } from './art';
import { PriceFields, TagPicker } from './parts';

type Props = { text?: string; name?: string; project?: string; kit?: string; hint?: string };

/** One field. A link saves that product; a name on its own saves a placeholder. */
export function AddSheet({ text: first = '', name: givenName = '', project: forProject = '', kit: forKit = '', hint = '' }: Props) {
  const { world, data, act, close, push, go, view, canRead, getRates } = useApp();
  const [text, setText] = useState(first), [typed, setTyped] = useState<string | null>(givenName || null), [image, setImage] = useState(''), [art, setArt] = useState({ art: '', tint: '' }), [picking, setPicking] = useState(false), [shop, setShop] = useState(''), [price, setPrice] = useState(blankPrice);
  const [notes, setNotes] = useState(''), [exact, setExact] = useState(!!forProject), [have, setHave] = useState(false), [kits, setKits] = useState<string[]>(forKit ? [forKit] : []), [project, setProject] = useState(forProject), [list, setList] = useState<string | null>(null), [naming, setNaming] = useState(false), [tags, setTags] = useState(() => world.things.get(forProject)?.tags ?? []);
  const [reading, setReading] = useState(false), [unread, setUnread] = useState(''), [note, setNote] = useState(hint), [error, setError] = useState(''), [saving, setSaving] = useState(false);

  const found = findLink(text); let url = '';
  try { url = found ? webUrl(found.url) : ''; } catch { /* Not a public address, or not finished. */ }
  const name = (url ? typed ?? (cleanTitle(found!.rest) || nameFromLink(url)) : text).trim(), product = !!url || exact;
  const saved = url ? data.items.find(i => i.offers.some(o => o.url === url)) : undefined;
  // The decision may have been about the whole project this was an option for.
  const was = saved && world.things.get(saved.id), gone = [was, was?.of && world.things.get(was.of.id)].find(t => t?.state === 'passed');
  const target = world.things.get(project), near = placesFor(world, { name, picture: matchPicture(name) }), places = target && !near.includes(target) ? [target, ...near] : near;

  // A new shortlist can be named here. One that's already in Finds by that name is used instead.
  const made = product && !have && !target ? list?.trim() ?? '' : '', already = (called: string) => world.open.find(o => o.project && o.name.toLowerCase() === called.trim().toLowerCase());
  const named = () => { setNaming(false); const same = list?.trim() && already(list); if (same) compare(same.id); else if (!list?.trim()) setList(null); };

  // An option starts with its shortlist's tags, where you can see them and take them off.
  const compare = (id: string) => { setList(null); const was = target?.tags ?? [], next = id === project ? '' : id; setProject(next); setTags(t => [...new Set([...t.filter(x => !was.includes(x)), ...world.things.get(next)?.tags ?? []])]); };

  // With a relay set up, the shop's own page fills in the rest. Anything you've typed is left alone.
  const touched = useRef({ name: false, price: false }); // A shared title is only a guess, so the page can replace it.
  useEffect(() => {
    setNote(n => url ? '' : n); setImage(''); setUnread('');
    if (!url || saved) return;
    try { setShop(shopName(url)); } catch { /* Checked above. */ }
    if (!canRead) return;
    let live = true;
    const t = setTimeout(() => {
      setReading(true);
      importProduct(url).then(p => {
        if (!live) return;
        if (p.name && !touched.current.name) setTyped(cleanTitle(p.name));
        if (p.shop) setShop(p.shop);
        setImage(p.image); if (p.price === null) setUnread(NO_PRICE);
        if (p.price !== null && !touched.current.price) setPrice(d => ({ ...d, price: String(p.price), currency: p.currency || 'AUD', source: 'import' }));
        setNote(p.warning || (p.price !== null && !p.currency ? 'The page didn’t say which currency, so check it.' : ''));
      }, e => { if (!live) return; if (!(e instanceof RelayError)) setUnread((e as Error).message); setNote(e instanceof RelayError ? `${(e as Error).message} You can still fill it in.` : `${(e as Error).message} Fill in what you know.`); }).finally(() => { if (live) setReading(false); });
    }, 350);
    return () => { live = false; clearTimeout(t); setReading(false); };
  }, [url, canRead, !!saved]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e: FormEvent) {
    e.preventDefault(); if (saving || saved || !name) return;
    setError(''); setSaving(true);
    try {
      const at = have ? new Date().toISOString() : null, into = made ? already(made)?.id ?? '' : project, fresh = made && !into ? newProject({ name: made.slice(0, 80), shortlist: true }) : undefined; let make: () => Batch, id: string;
      if (product) {
        const point = toPoint(price, price.currency !== 'AUD' && !price.rate ? await getRates() : {});
        if (point && !shop.trim()) throw new Error('Which shop is that price from?');
        const offer: Offer = { id: crypto.randomUUID(), shop: shop.trim(), url, history: point ? [point] : [] };
        const item = newItem({ name: name.slice(0, 200), notes: notes.trim(), image, ...art, archivedAt: at, projectId: fresh?.id ?? (into || null), tags, offers: shop.trim() && (url || point) ? [unread ? miss(offer, unread) : offer] : [] });
        id = have ? item.id : fresh?.id ?? (into || item.id); make = () => ({ items: [item], projects: fresh && [fresh] });
      } else {
        const gap = newProject({ name: name.slice(0, 80), notes: notes.trim(), tags, haveAt: at, ...art });
        id = gap.id; make = () => ({ projects: [gap] });
      }
      const chooses = product && have && project;
      const ok = await act(d => {
        const batch = make();
        if (chooses) batch.projects = d.projects.filter(p => p.id === project && !p.chosenId).map(p => ({ ...p, chosenId: id }));
        // If the kit already holds this project, that place now stands for the new option.
        batch.kits = d.kits.filter(k => kits.includes(k.id) && !k.lines.includes(id) && !(into && k.lines.includes(into))).map(k => ({ ...k, lines: [...k.lines, id] }));
        return batch;
      }, target || made ? `${name} added to ${target?.name ?? made}` : `${name} saved`, true);
      if (!ok) return;
      haptic(10); close();
      const tab = have ? 'owned' : 'finds';
      if (view.tab !== 'kits' && view.tab !== tab) setTimeout(() => go(tab), SHEET_AWAY);
    } catch (e) { setError((e as Error).message); } finally { setSaving(false); }
  }

  // Shows the picture it would get before it's saved.
  const at = have ? new Date().toISOString() : null, preview = name ? [...buildWorld(product ? { items: [newItem({ name, image, archivedAt: at, ...art })], projects: [], kits: [] } : { items: [], projects: [newProject({ name, haveAt: at, ...art })], kits: [] }).things.values()][0] : null;
  // What you'd want to know first: you turned this down, you have one, or it's here under another link.
  const before = preview && !saved ? world.passed.filter(t => sameThing(preview, t)).slice(0, 2) : [], mine = preview && !saved && !have ? world.owned.filter(t => sameKind(preview, t)).slice(0, 2) : [];
  const same = !url && !forProject && name.length > 2 ? [...world.things.values()].filter(t => !t.chosen && !before.includes(t) && !mine.includes(t) && t.name.toLowerCase().includes(name.toLowerCase())).slice(0, 2) : [];
  const button = !name ? 'Save' : have ? 'Add to Owned' : target ? 'Add option' : product ? 'Save find' : 'Save placeholder';
  return <form className="pane" onSubmit={save}><div className="sb">
    <h2>{forProject && target ? `An option for ${target.name}` : 'Save something'}</h2>
    <input className="fd" data-focus={!first || undefined} aria-label="Paste a link, or just name it" placeholder="Paste a link, or just name it" autoComplete="off" enterKeyHint="done" value={text} onChange={e => { setText(e.target.value); setTyped(null); touched.current.name = false; }}/>
    {!text.trim() && <p className="hint">{hint ? `${hint} ` : ''}A link saves that product. A name on its own, like “headlamp”, saves a placeholder until you know which one.</p>}
    {found && !url && <p className="err" role="alert">That isn’t a public web address.</p>}
    {saved && <><p className="hint">{gone ? 'You’ve been here before, and decided against it.' : 'You’ve already saved this one.'}</p><Row thing={gone ?? world.things.get(saved.id)!} plain/></>}
    {name && !saved && <>
      {reading && <p className="hint" role="status"><Icon name="turn" className="spin"/>Reading the page</p>}
      {!reading && note && <p className="hint" role="status">{note}</p>}
      {url && <><label className="lb" htmlFor="name">Name</label><input className="fd" id="name" autoComplete="off" maxLength={200} value={typed ?? name} onChange={e => { touched.current.name = true; setTyped(e.target.value); }}/></>}
      {preview && <div className="pv"><Tile thing={preview}/><p>{!url && <b>{name}</b>}{have ? 'Something you own' : !product ? 'Placeholder. Pick a product whenever you like.' : image ? 'With the shop’s photo' : 'A drawing, unless you add a photo later'}</p><button type="button" className="sm" aria-expanded={picking} onClick={() => setPicking(p => !p)}>{picking ? 'Done' : 'Picture'}</button></div>}
      {preview && picking && <ArtPicker {...art} name={name} image={preview.image} set={change => setArt(a => ({ ...a, ...change }))}/>}
      {!url && !forProject && <button type="button" className="tb" onClick={() => setExact(x => !x)}>{exact ? 'It’s just a placeholder' : 'I know the exact product'}</button>}
      {before.length > 0 && <><p className="hint">You decided against something like this.</p>{before.map(t => <Row key={t.id} thing={t} plain/>)}</>}
      {mine.length > 0 && <><p className="hint">You already have something like this.</p>{mine.map(t => <Row key={t.id} thing={t} plain/>)}</>}
      {same.map(t => <Row key={t.id} thing={t} plain/>)}
      <label className="lb" htmlFor="notes">{have ? 'Notes' : 'Why it caught your eye'} <small>optional</small></label><input className="fd" id="notes" autoComplete="off" maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)}/>
      <div className="lb">Tags <small>optional</small></div><TagPicker tags={tags} set={setTags}/>
      {!url && exact && <><label className="lb" htmlFor="at">Shop <small>optional</small></label><input className="fd" id="at" autoComplete="off" maxLength={120} value={shop} onChange={e => setShop(e.target.value)}/></>}
      {product && !have && <PriceFields draft={price} set={d => { touched.current.price = true; setPrice(d); }} label={url && shop ? `Price at ${shop}` : 'Price'}/>}
      <div className="seg" role="group" aria-label="Do you have it?"><button type="button" aria-pressed={!have} onClick={() => setHave(false)}>Want it</button><button type="button" aria-pressed={have} onClick={() => setHave(true)}>Have it</button></div>
      {product && !forProject && (!have || places.length > 0) && <><div className="sec"><h3>Put it on a shortlist</h3></div><div className="chips wrap">{places.map(t => <button type="button" key={t.id} className="ch" aria-pressed={project === t.id} onClick={() => compare(t.id)}>{project === t.id && <Icon name="ok"/>}<span>{t.name}</span></button>)}{have ? null
        : naming ? <label className="ch ty wide"><Icon name="plus"/><input autoFocus aria-label="Name the new shortlist" placeholder="Tent, kettle…" maxLength={80} autoComplete="off" enterKeyHint="done" value={list ?? ''} onChange={e => setList(e.target.value)} onBlur={named} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); /* It never saves the whole form. */ e.currentTarget.blur(); } }}/></label>
        : <button type="button" className="ch" aria-pressed={!!made} onClick={() => { if (made) setList(null); else { compare(''); setNaming(true); } }}><Icon name={made ? 'ok' : 'plus'}/><span>{made || 'New shortlist'}</span></button>}</div></>}
      {!(target && !have) && world.kits.length > 0 && <><div className="sec"><h3>Put it in a kit</h3></div><div className="chips wrap">{world.kits.map(({ kit }) => { const on = kits.includes(kit.id); return <button type="button" key={kit.id} className="ch" aria-pressed={on} onClick={() => setKits(on ? kits.filter(k => k !== kit.id) : [...kits, kit.id])}>{on && <Icon name="ok"/>}<span>{kit.name}</span></button>; })}</div></>}
    </>}
    {error && <p className="err" role="alert">{error}</p>}
  </div><div className="sf">{saved ? <button type="button" className="go" onClick={() => push({ k: 'thing', id: saved.id })}>Open it</button> : <button className="go" disabled={!name || saving || (!!found && !url)}>{button}</button>}</div></form>;
}
