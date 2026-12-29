import { useState, type FormEvent } from 'react';
import { Icon } from '@/components/icons';
import { Drawing, Tile, useLook } from '@/components/picture';
import { useGot } from '@/components/row';
import { convert, discard, have, intoProject, patch, unhave } from '@/lib/actions';
import { ago, count, day, findLink, month } from '@/lib/format';
import { latest, newItem, parseTags, webUrl } from '@/lib/model';
import { matchPicture, picture, PICTURES, TINTS } from '@/lib/pictures';
import { aud, money, pointAud } from '@/lib/pricing';
import { allTags, type Step, type Thing } from '@/lib/things';
import { haptic, SHEET_AWAY, useApp } from '../state';
import { KitChips, useDraft } from './parts';

function Chart({ steps }: { steps: Step[] }) {
  const totals = steps.map(s => s.total), hi = Math.max(...totals), lo = Math.min(...totals);
  if (steps.length < 2 || hi - lo < .01) return null;
  const W = 340, H = 74, first = Date.parse(steps[0].at), now = Math.max(Date.now(), first + 1), last = steps.at(-1)!;
  const x = (at: string) => Math.round((Date.parse(at) - first) / (now - first) * (W - 8)), y = (v: number) => Math.round(12 + (hi - v) / (hi - lo) * (H - 24));
  const line = `M0 ${y(steps[0].total)}${steps.slice(1).map(s => `H${x(s.at)}V${y(s.total)}`).join('')}H${W - 8}`;
  return <div className="hist"><svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label={`The lowest price went from ${aud(steps[0].total)} in ${month(steps[0].at)} to ${aud(last.total)} now`}>
    <path d={`${line}V${H}H0z`} fill="var(--sf2)"/><path d={line} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round"/><circle cx={W - 8} cy={y(last.total)} r="6" fill="var(--lime)" stroke="var(--ink)" strokeWidth="2.5"/>
    <text x="0" y={H + 17}>{aud(steps[0].total)} {ago(steps[0].at)}</text><text x={W} y={H + 17} textAnchor="end">Now</text>
  </svg></div>;
}

function Hero({ thing }: { thing: Thing }) {
  const look = useLook(thing, 'photo');
  return <div className={`pic ${look.photo ? 'photo' : ''}`}>{look.node}</div>;
}
function Title({ thing }: { thing: Thing }) {
  const { push } = useApp();
  return <div className="ttl"><h2>{thing.name}</h2><button className="ib" aria-label="Name, tags, picture and more" onClick={() => push({ k: 'more', id: thing.id })}><Icon name="more"/></button></div>;
}
function Notes({ thing }: { thing: Thing }) {
  const { act } = useApp(), notes = useDraft(thing.notes, value => void act(d => patch(d, thing, { notes: value })));
  return <><label className="lb" htmlFor={`notes-${thing.id}`}>Notes</label><textarea className="fd" id={`notes-${thing.id}`} maxLength={4000} placeholder="Size, colour, why you liked it" {...notes.bind}/></>;
}

function Shops({ thing }: { thing: Thing }) {
  const { push, rates, canRead, checking, checkPrices } = useApp(), item = thing.item!, records = item.offers.flatMap(o => o.history.map(p => ({ ...p, shop: o.shop }))).sort((a, b) => b.at.localeCompare(a.at));
  const rows = item.offers.map(offer => { const point = latest(offer); return { offer, point, cost: point ? pointAud(point, rates) : null }; }).sort((a, b) => (a.cost?.total ?? Infinity) - (b.cost?.total ?? Infinity));
  return <>
    <div className="sec"><h3>Shops</h3><span className="inl" style={{ padding: 0 }}>{canRead && thing.state === 'want' && item.offers.some(o => o.url) && <button className="sm" style={{ height: 42 }} disabled={checking} onClick={() => void checkPrices(thing.id)}>{checking ? 'Checking' : 'Check now'}</button>}<button className="sm" style={{ height: 42 }} onClick={() => push({ k: 'shop', id: thing.id })}>Add a shop</button></span></div>
    {rows.map(({ offer, point, cost }) => <div className="shop" key={offer.id}>
      <span className="n">{offer.url ? <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.shop}</a> : offer.shop}<small>{[!point ? 'No price yet' : `Checked ${ago(offer.checkedAt ?? point.at)}`, point && point.currency !== 'AUD' && money(point.price, point.currency), point?.shipping ? `with ${point.currency === 'AUD' ? aud(point.shipping) : money(point.shipping, point.currency)} shipping` : ''].filter(Boolean).join(', ')}</small></span>
      {cost ? <b className="num">{cost.estimated && '≈ '}{aud(cost.total)}</b> : point && <span className="bad">Rate needed</span>}
      <button className="sm" onClick={() => push({ k: 'shop', id: thing.id, offer: offer.id })}>{point ? 'Update' : 'Add price'}</button>
    </div>)}
    {!rows.length && <p className="mut" style={{ padding: '6px 0' }}>None yet.</p>}
    {records.length > 1 && <details><summary>Every price recorded<Icon name="down"/></summary>{records.map(p => <div className="rec" key={p.id}><span>{p.shop}<small>{day(p.at)}{p.source === 'import' ? ', read from the shop' : ''}</small></span><span className="num">{p.currency === 'AUD' ? aud(p.price) : money(p.price, p.currency)}{p.shipping ? <small>+ {p.currency === 'AUD' ? aud(p.shipping) : money(p.shipping, p.currency)} shipping</small> : null}</span></div>)}</details>}
  </>;
}

function Product({ thing: t }: { thing: Thing }) {
  const { world, push } = useApp(), got = useGot(), project = t.of && world.things.get(t.of.id), owned = t.state === 'have', settled = project?.state === 'have';
  return <><div className="sb">
    <Hero thing={t}/><Title thing={t}/>
    {project && <button className="tb" onClick={() => push({ k: 'thing', id: project.id })}>{project.chosen?.id === t.id ? `Chosen from ${count(project.options.length, 'option')} for ${project.name}` : settled ? `Not chosen for ${project.name}` : `An option for ${project.name}`}</button>}
    {owned ? <p className="mut">Yours since {day(t.item!.archivedAt!)}</p> : t.price != null && <><div className="cost"><b className="num">{t.best!.estimated && '≈ '}{aud(t.price)}</b>{t.drop > 0 && <span>Down {aud(t.drop)} since {month(t.since)}</span>}</div><Chart steps={t.steps}/></>}
    <Shops thing={t}/>
    {(!project || project.chosen?.id === t.id) && <KitChips thing={t}/>}
    <Notes thing={t}/>
  </div><div className="sf">{owned ? <button className="go alt" onClick={() => got(t)}>Move back to finds</button> : <button className="go" onClick={() => got(t)}><Icon name="ok"/>Got it</button>}</div></>;
}

/** A name, or a link, becomes an option for this project. */
function AddOption({ thing, focus }: { thing: Thing; focus?: boolean }) {
  const { act, push } = useApp(), [text, setText] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault(); const value = text.trim(); if (!value) return;
    setText('');
    if (findLink(value)) { push({ k: 'add', text: value, project: thing.id }); return; }
    haptic(8); void act(() => ({ items: [newItem({ name: value.slice(0, 200), projectId: thing.id, tags: thing.tags })] }));
  };
  return <form className="inl" onSubmit={submit}><input className="fd" data-focus={focus || undefined} aria-label="Add an option by name or link" placeholder="Its name, or a link" autoComplete="off" enterKeyHint="done" value={text} onChange={e => setText(e.target.value)}/><button className="sm" disabled={!text.trim()}>Add</button></form>;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3).map(w => w.replace(/s$/, ''));
/** Loose finds that sound like what a placeholder is after. */
export const alike = (a: { name: string }, b: { name: string }) => { const theirs = words(b.name); return words(a.name).filter(w => theirs.includes(w)).length; };

function Placeholder({ thing: t }: { thing: Thing }) {
  const { world, act } = useApp(), got = useGot(), owned = t.state === 'have', look = useLook(t, 'drawing');
  const near = owned ? [] : world.open.filter(o => o.state === 'want' && !o.of && (alike(t, o) || (t.picture && o.picture === t.picture))).slice(0, 3);
  return <><div className="sb">
    <div className={`pic ${owned ? '' : 'gap'}`}>{look.node}</div><Title thing={t}/>
    <p className="mut">{owned ? 'You have one. It doesn’t need product details.' : 'A placeholder. It holds a spot until you know which one.'}</p>
    {!owned && <><div className="sec"><h3>Seen one you like?</h3></div><AddOption thing={t}/>
      {near.map(o => <div className="shop" key={o.id}><Tile thing={o}/><span className="n">{o.name}<small>{o.price != null ? aud(o.price) : 'On your list'}</small></span><button className="sm" onClick={() => { haptic(8); void act(d => intoProject(d, [o.id], t.project!)); }}>Add</button></div>)}</>}
    <KitChips thing={t}/><Notes thing={t}/>
  </div><div className="sf">{owned ? <button className="go alt" onClick={() => got(t)}>I still need one</button> : <button className="go" onClick={() => got(t)}><Icon name="ok"/>I have one</button>}</div></>;
}

function Option({ option: o, least, chosen }: { option: Thing; least?: number; chosen: boolean }) {
  const { push } = useApp(), got = useGot(), look = useLook(o, 'photo');
  const note = o.price != null && least != null ? o.price > least ? `${aud(o.price - least)} more. ` : 'Cheapest. ' : '';
  return <div className="opt"><button className="to" onClick={() => push({ k: 'thing', id: o.id })}><span className={`im ${look.photo ? 'photo' : ''}`}>{look.node}</span><h3>{o.name}</h3></button>
    <span className="big num">{o.price != null ? <>{o.best!.estimated && '≈ '}{aud(o.price)}</> : 'No price'}</span><p>{note}{o.notes}</p>
    {chosen ? <span className="sm" style={{ display: 'grid', placeItems: 'center' }}>You got this</span> : o.state === 'have' ? <Choose option={o}/> : <button className="sm" onClick={() => got(o)}>Got this one</button>}</div>;
}
/** An option you already owned before the project was settled. */
function Choose({ option }: { option: Thing }) {
  const { act } = useApp();
  return <button className="sm" onClick={() => { haptic(8); void act(d => have(d, [option])); }}>You have this. Choose it</button>;
}

function Compare({ thing: t, ask }: { thing: Thing; ask?: boolean }) {
  const { act, close, world } = useApp(), prices = t.prices, settled = !!t.chosen;
  const other = () => { haptic([14, 40, 22]); close(); setTimeout(() => void act(d => ({ projects: d.projects.filter(p => p.id === t.id).map(p => ({ ...p, haveAt: new Date().toISOString() })) }), `${t.name} is sorted`), SHEET_AWAY); };
  const reopen = () => { haptic(8); void act(d => unhave(d, t)); };
  return <div className="sb"><Title thing={t}/>
    <p className="mut num" style={{ padding: '4px 0 14px' }}>{ask && !settled ? 'Which one did you get?' : `${count(t.options.length, 'option')}${prices.length > 1 ? `, ${aud(prices[0])} to ${aud(prices.at(-1)!)}` : ''}`}</p>
    <div className="rail">{t.options.map(o => <Option key={o.id} option={world.things.get(o.id)!} least={prices.length > 1 ? prices[0] : undefined} chosen={t.chosen?.id === o.id}/>)}</div>
    {settled || t.state === 'have' ? <button className="tb" onClick={reopen} style={{ marginTop: 10 }}>Keep looking</button> : <button className="tb" onClick={other} style={{ marginTop: 10 }}>I got something else</button>}
    {t.state !== 'have' && <><div className="sec"><h3>Add an option</h3></div><AddOption thing={t}/></>}
    <KitChips thing={t}/><Notes thing={t}/>
  </div>;
}

export function ThingSheet({ id, ask }: { id: string; ask?: boolean }) {
  const { world } = useApp(), t = world.things.get(id);
  if (!t) return <div className="sb"><p className="emp">This was removed.</p></div>;
  return t.item ? <Product key={id} thing={t}/> : t.options.length ? <Compare key={id} thing={t} ask={ask}/> : <Placeholder key={id} thing={t}/>;
}

export function MoreSheet({ id }: { id: string }) {
  const { world, act, pop, push, close, sheets } = useApp(), t = world.things.get(id);
  const name = useDraft(t?.name ?? '', value => { if (value.trim() && t) void act(d => patch(d, t, { name: value.trim() })); });
  const tags = useDraft(t?.tags.join(', ') ?? '', value => { if (t) void act(d => patch(d, t, { tags: parseTags(value) })); });
  if (!t) return null;
  const mine = parseTags(tags.bind.value), known = allTags([...world.things.values()]).filter(x => !mine.includes(x)).slice(0, 12), project = t.of;
  const later = (run: () => void) => { close(); setTimeout(run, SHEET_AWAY); };
  // The sheet underneath shows the old record, so converting closes both.
  const turn = () => later(() => void act(d => convert(d, t), t.item ? `${t.name} is a placeholder now` : `${t.name} is a product now`));
  return <><div className="sb">
    <h2>{t.item ? 'Details' : t.options.length ? 'Project' : 'Placeholder'}</h2>
    <label className="lb" htmlFor="rename" style={{ paddingTop: 0 }}>Name</label><input className="fd" id="rename" autoComplete="off" maxLength={t.item ? 200 : 80} {...name.bind}/>
    <label className="lb" htmlFor="tags">Tags <small>separated by commas</small></label><input className="fd" id="tags" autoComplete="off" autoCapitalize="off" {...tags.bind}/>
    {known.length > 0 && <div className="chips wrap" style={{ paddingTop: 10 }}>{known.map(x => <button className="ch" key={x} onClick={() => { haptic(5); tags.set([...mine, x].join(', ')); void act(d => patch(d, t, { tags: [...mine, x] })); }}><Icon name="plus"/>{x}</button>)}</div>}
    <div style={{ paddingTop: 12 }}>
      <div className="shop"><Tile thing={t.chosen ?? t}/><span className="n">Picture</span><button className="sm" onClick={() => push({ k: 'picture', id })}>Change</button></div>
      {t.state !== 'have' && <div className="shop"><span className="n">Keep at the top of the list</span><button className={`ck ${t.pinned ? 'on' : ''}`} style={{ marginRight: 0 }} aria-pressed={t.pinned} aria-label="Keep at the top of the list" onClick={() => { haptic(6); void act(d => patch(d, t, { pinned: !t.pinned })); }}><i><Icon name="ok"/></i></button></div>}
      {project && <div className="shop"><span className="n">{t.state === 'have' ? 'Part of' : 'An option for'} {project.name}</span><button className="sm" onClick={() => later(() => void act(d => ({ items: d.items.filter(i => i.id === id).map(i => ({ ...i, projectId: null })), projects: d.projects.filter(p => p.id === project.id && p.chosenId === id).map(p => ({ ...p, chosenId: null })) }), `${t.name} stands on its own now`))}>Take out</button></div>}
      {t.project && !t.options.length && <div className="shop"><span className="n">This is one exact product<small>So you can give it shops and prices</small></span><button className="sm" onClick={turn}>Switch</button></div>}
      {t.item && !project && !t.item.offers.length && !t.image && <div className="shop"><span className="n">This isn’t one exact product<small>Makes it a placeholder you can add options to</small></span><button className="sm" onClick={turn}>Switch</button></div>}
    </div>
  </div><div className="sf">
    <button className="go alt" onClick={() => later(() => void act(d => discard(d, [t]), t.options.length ? `${t.name} removed. Its options are still saved` : `${t.name} removed`))}>Remove</button>
    <button className="go" onClick={sheets.length > 1 ? pop : close}>Done</button>
  </div></>;
}

export function PictureSheet({ id }: { id: string }) {
  const { world, act, pop } = useApp(), t = world.things.get(id), [filter, setFilter] = useState(''), [error, setError] = useState('');
  const photo = useDraft(t?.image ?? '', value => {
    if (!t) return;
    try { const image = value.trim() ? webUrl(value.trim()) : ''; setError(''); void act(d => patch(d, t, { image })); } catch { setError('Use the full address of a picture, starting with https://.'); }
  });
  if (!t) return null;
  const set = (changes: { art?: string; tint?: string }) => { haptic(5); void act(d => patch(d, t, changes)); };
  const current = picture(t.picture), q = filter.trim().toLowerCase(), auto = matchPicture(t.name);
  const list = q ? PICTURES.filter(p => p.id.includes(q) || p.id === matchPicture(q)) : [...PICTURES].sort((a, b) => Number(b.id === auto) - Number(a.id === auto));
  return <><div className="sb">
    <h2>Picture</h2>
    <div className="pv" style={{ paddingTop: 0 }}><Tile thing={t}/><div className="chips wrap">
      <button className="ch" aria-pressed={!t.art} onClick={() => set({ art: '' })}>Automatic</button>
      {t.image && <button className="ch" aria-pressed={t.art === 'photo'} onClick={() => set({ art: 'photo' })}>Shop photo</button>}
      <button className="ch" aria-pressed={t.art === 'words'} onClick={() => set({ art: 'words' })}>Just the name</button>
    </div></div>
    {current?.colour && t.art !== 'words' && t.art !== 'photo' && <><div className="sec"><h3>Colour</h3></div><div className="sw">{[...new Set([current.colour, ...TINTS])].map((c, n) => <button key={c} style={{ '--k': c } as React.CSSProperties} aria-label={n ? `Colour ${n}` : 'Its own colour'} aria-pressed={n ? t.tint === c : !t.tint || t.tint === c} onClick={() => set({ tint: n ? c : '' })}/>)}</div></>}
    <div className="sec"><h3>Drawings</h3></div>
    <input className="fd" type="search" aria-label="Find a drawing" placeholder="Tent, mug, drill…" autoComplete="off" value={filter} onChange={e => setFilter(e.target.value)}/>
    <div className="set">{list.map(p => <button key={p.id} aria-label={p.id} aria-pressed={t.art === p.id} onClick={() => set({ art: p.id })}><Drawing id={p.id} tint={t.art === p.id || t.picture === p.id ? t.tint : ''}/></button>)}</div>
    {!list.length && <p className="emp">No drawing of that yet.</p>}
    {t.item && <><label className="lb" htmlFor="photo">Photo link</label><input className="fd" id="photo" inputMode="url" autoComplete="off" placeholder="https://" {...photo.bind}/>{error && <p className="err" role="alert">{error}</p>}</>}
  </div><div className="sf"><button className="go" onClick={pop}>Done</button></div></>;
}
