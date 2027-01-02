import { useState, type FormEvent } from 'react';
import { Copy } from '@/components/copy';
import { Icon } from '@/components/icons';
import { Tile, useLook } from '@/components/picture';
import { Flag, Row, useByHand, useGot } from '@/components/row';
import { choose, convert, discard, have, intoProject, outOfProject, patch, reopen, unpass } from '@/lib/actions';
import { age, ago, count, day, findLink } from '@/lib/format';
import { spans, usual } from '@/lib/graph';
import { latest, newItem, webUrl } from '@/lib/model';
import { matchPicture } from '@/lib/pictures';
import { aud, money, pointAud } from '@/lib/pricing';
import { alike, isShortlist, sameKind, type Thing } from '@/lib/things';
import { haptic, SHEET_AWAY, useApp } from '../state';
import { ArtPicker } from './art';
import { Graph } from './graph';
import { Links } from './links';
import { KitChips, ShortlistChips, TagPicker, useDraft } from './parts';

function Hero({ thing }: { thing: Thing }) {
  const { push } = useApp(), look = useLook(thing, thing.item ? 'photo' : 'drawing');
  return <button className={`pic ${look.photo ? 'photo' : ''} ${thing.state === 'gap' ? 'gap' : ''}`} aria-label="Change the picture" onClick={() => push({ k: 'picture', id: thing.id })}>{look.node}<span className="ch">Picture</span></button>;
}
function Title({ thing }: { thing: Thing }) {
  const { push } = useApp();
  return <div className="ttl"><h2>{thing.name}</h2><Copy text={thing.name} label="Copy the name" done="Name copied"/><button className="ib" aria-label="Name, tags, picture and more" onClick={() => push({ k: 'more', id: thing.id })}><Icon name="more"/></button></div>;
}
function Notes({ thing }: { thing: Thing }) {
  const { act } = useApp(), notes = useDraft(thing.notes, value => void act(d => patch(d, thing, { notes: value })));
  return <><label className="lb" htmlFor={`notes-${thing.id}`}>Notes</label><textarea className="fd" id={`notes-${thing.id}`} maxLength={4000} placeholder="Why it caught your eye, what it’s for" {...notes.bind}/></>;
}

/** When you decided against it, and why. */
function Against({ thing: t }: { thing: Thing }) {
  const { act } = useApp(), why = useDraft(t.why, value => void act(d => patch(d, t, { passedWhy: value.trim() })));
  return <><p className="mut">You decided against this {ago(t.passedAt)}.</p><label className="lb" htmlFor={`why-${t.id}`}>Why</label><input className="fd" id={`why-${t.id}`} maxLength={500} autoComplete="off" placeholder="If you’d like to remember" {...why.bind}/></>;
}
function Again({ thing: t }: { thing: Thing }) {
  const { act } = useApp();
  return <button className="go alt" onClick={() => { haptic(8); void act(d => unpass(d, t), t.of ? `Back in ${t.of.name}` : 'Back in Finds'); }}>Consider it again</button>;
}
function Decide({ thing: t }: { thing: Thing }) {
  const { push } = useApp();
  return <button className="go alt" onClick={() => push({ k: 'pass', ids: [t.id] })}>Decided against</button>;
}
/** Settles on an option, bought or not. The sheet closes, so you see the shortlist fold into it. */
function useChoose() {
  const { act, close } = useApp();
  return (o: Thing) => { haptic(10); close(); setTimeout(() => void act(d => choose(d, o), `You chose ${o.name} for ${o.of!.name}`), SHEET_AWAY); };
}
/** Options you've ruled out stay with their shortlist, out of the way. */
function RuledOut({ thing: t }: { thing: Thing }) {
  return t.passed.length ? <><div className="sec"><h3>Decided against</h3></div>{t.passed.map(o => <Row key={o.id} thing={o} plain/>)}</> : null;
}

/** Worth knowing before you get another. */
function Similar({ thing: t }: { thing: Thing }) {
  const { world, push } = useApp(), mine = world.owned.filter(o => sameKind(t, o)), first = mine[0];
  return first ? <button className="tb" onClick={() => push({ k: 'thing', id: first.id })}>You already have {first.name}{mine.length > 1 && ` and ${count(mine.length - 1, 'other')} like this`}</button> : null;
}

/** What the flag in the lists means for this one. Why it can't be read is beside the shop. */
function CheckIt({ thing: t }: { thing: Thing }) {
  const hand = useByHand(t), shops = [...new Set(t.byHand.map(o => o.shop))];
  return hand && <p className={`by ${hand.recent ? '' : 'due'}`}><Icon name="flag"/><span>Keepsake can’t check {shops.length > 1 ? `${shops.slice(0, -1).join(', ')} or ${shops.at(-1)}` : shops[0]} for you. {hand.seen ? `The price is from ${age(hand.seen)}.` : 'There’s no price yet.'}</span></p>;
}

function Shops({ thing }: { thing: Thing }) {
  const { push, rates, canRead, checking, checkPrices } = useApp(), item = thing.item!, records = item.offers.flatMap(o => o.history.map(p => ({ ...p, shop: o.shop }))).sort((a, b) => b.at.localeCompare(a.at));
  const rows = item.offers.map(offer => { const point = latest(offer); return { offer, point, cost: point ? pointAud(point, rates) : null }; }).sort((a, b) => (a.cost?.total ?? Infinity) - (b.cost?.total ?? Infinity));
  return <>
    <div className="sec"><h3>Shops</h3><span className="inl" style={{ padding: 0 }}>{canRead && thing.state === 'want' && item.offers.some(o => o.url) && <button className="sm" style={{ height: 42 }} disabled={checking} onClick={() => void checkPrices(thing.id)}>{checking ? 'Checking' : 'Check now'}</button>}<button className="sm" style={{ height: 42 }} onClick={() => push({ k: 'shop', id: thing.id })}>Add a shop</button></span></div>
    {rows.map(({ offer, point, cost }) => <div className="shop" key={offer.id}>
      <span className="n">{offer.url ? <><a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.shop}</a><Copy text={offer.url} label={`Copy the link to ${offer.shop}`} done="Link copied"/></> : offer.shop}<small>{[!point ? 'No price yet' : `Checked ${ago(offer.checkedAt ?? point.at)}`, point && point.currency !== 'AUD' && money(point.price, point.currency), point?.shipping ? `with ${point.currency === 'AUD' ? aud(point.shipping) : money(point.shipping, point.currency)} shipping` : ''].filter(Boolean).join(', ')}</small>{canRead && thing.byHand.includes(offer) && <small className="by"><Icon name="flag"/><span>{offer.missed?.why ?? 'There’s no link to read.'}</span></small>}</span>
      {cost ? <b className="num">{cost.estimated && '≈ '}{aud(cost.total)}</b> : point && <span className="bad">Rate needed</span>}
      <button className="sm" onClick={() => push({ k: 'shop', id: thing.id, offer: offer.id })}>{point ? 'Update' : 'Add price'}</button>
    </div>)}
    {!rows.length && <p className="mut" style={{ padding: '6px 0' }}>None yet.</p>}
    {records.length > 1 && <details><summary>Every price recorded<Icon name="down"/></summary>{records.map(p => <div className="rec" key={p.id}><span>{p.shop}<small>{day(p.at)}{p.source === 'import' ? ', read from the shop' : ''}</small></span><span className="num">{p.currency === 'AUD' ? aud(p.price) : money(p.price, p.currency)}{p.shipping ? <small>+ {p.currency === 'AUD' ? aud(p.shipping) : money(p.shipping, p.currency)} shipping</small> : null}</span></div>)}</details>}
  </>;
}

function Product({ thing: t }: { thing: Thing }) {
  const { world, push } = useApp(), got = useGot(), pick = useChoose(), project = t.of && world.things.get(t.of.id), owned = t.state === 'have', against = t.state === 'passed', settled = project?.state === 'have', mine = project?.chosen?.id === t.id;
  return <><div className="sb">
    <Hero thing={t}/><Title thing={t}/>
    {project && <div className="tbs" style={{ marginTop: 0 }}><button className="tb" onClick={() => push({ k: 'thing', id: project.id })}>{mine ? `Chosen ${project.options.length > 1 ? `from ${count(project.options.length, 'option')} ` : ''}for ${project.name}` : settled || project.chosen ? `Not chosen for ${project.name}` : `An option for ${project.name}${project.state === 'passed' ? ', which you decided against' : ''}`}</button>{!owned && !against && !mine && !settled && project.state !== 'passed' && <button className="tb" onClick={() => pick(t)}>Choose this one</button>}</div>}
    {owned ? <p className="mut">Yours since {day(t.item!.archivedAt!)}</p> : against ? <Against thing={t}/> : <p className="mut">Saved {age(t.createdAt)}</p>}
    {!owned && !against && !settled && <Similar thing={t}/>}
    <Notes thing={t}/>
    {!owned && !against && t.price != null && <><div className="cost"><b className="num">{t.best!.estimated && '≈ '}{aud(t.price)}</b></div><p className="mut">{usual(spans(t.steps), t.seen)}</p><Graph steps={t.steps} shops={t.item!.offers.length}/></>}
    <CheckIt thing={t}/>
    <Shops thing={t}/>
    <Links thing={t}/>
    {!owned && !against && <ShortlistChips thing={t}/>}
    {!against && (!project || mine) && <KitChips thing={t}/>}
  </div><div className="sf">{owned ? <button className="go alt" onClick={() => got(t)}>Move back to finds</button> : against ? <Again thing={t}/> : <><Decide thing={t}/><button className="go" onClick={() => got(t)}><Icon name="ok"/>Got it</button></>}</div></>;
}

/** A name, or a link, becomes an option on this shortlist. */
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
function FromFinds({ thing: t }: { thing: Thing }) {
  const { world, push } = useApp();
  return world.open.some(o => o.item) || t.options.length ? <button className="tb" onClick={() => push({ k: 'shortlist', id: t.id })}>Choose from your finds</button> : null;
}

function Placeholder({ thing: t }: { thing: Thing }) {
  const { world, act } = useApp(), got = useGot(), owned = t.state === 'have', against = t.state === 'passed', list = isShortlist(t);
  const near = owned || against ? [] : world.open.filter(o => o.state === 'want' && !o.of && (alike(t, o) || (t.picture && o.picture === t.picture))).slice(0, 3);
  return <><div className="sb">
    <Hero thing={t}/><Title thing={t}/>
    {against ? <Against thing={t}/> : <p className="mut">{owned ? 'You have one. It doesn’t need product details.' : list ? `Nothing on it yet. Saved ${age(t.createdAt)}.` : `A placeholder, saved ${age(t.createdAt)}. It holds a spot until you know which one.`}</p>}
    {!owned && !against && <Similar thing={t}/>}
    <Notes thing={t}/>
    {!owned && !against && <><div className="sec"><h3>{list ? 'Add an option' : 'Seen one you like?'}</h3></div><AddOption thing={t}/>
      {near.map(o => <div className="shop" key={o.id}><Tile thing={o}/><span className="n">{o.name}<small>{o.price != null ? `${aud(o.price)}, lowest ${aud(o.low!)}` : 'In Finds'}</small></span><button className="sm" onClick={() => { haptic(8); void act(d => intoProject(d, [o.id], t.project!)); }}>Add</button></div>)}<FromFinds thing={t}/></>}
    <Links thing={t}/>
    <RuledOut thing={t}/>
    {!against && <KitChips thing={t}/>}
  </div><div className="sf">{owned ? <button className="go alt" onClick={() => got(t)}>I still need one</button> : against ? <Again thing={t}/> : <><Decide thing={t}/><button className="go" onClick={() => got(t)}><Icon name="ok"/>I have one</button></>}</div></>;
}

function Option({ option: o, chosen, shut, got: bought }: { option: Thing; chosen: boolean; shut: boolean; got: boolean }) {
  const { push } = useApp(), got = useGot(), pick = useChoose(), look = useLook(o, 'photo');
  const shop = (o.best?.offer ?? o.item!.offers[0])?.shop;
  return <div className="opt"><button className="to" onClick={() => push({ k: 'thing', id: o.id })}><span className={`im ${look.photo ? 'photo' : ''}`}>{look.node}</span><h3>{o.pinned && <Icon name="pin" className="pin"/>}{o.name}</h3></button>
    <span className="big num">{o.price != null ? <>{o.best!.estimated && '≈ '}{aud(o.price)}<Flag thing={o}/><small>lowest {aud(o.low!)}</small></> : <>No price<Flag thing={o}/></>}</span>{shop && <span className="at">{shop}</span>}<p>{o.notes}</p>
    {chosen ? <span className="is"><Icon name="ok"/>{o.state === 'have' ? 'You got this' : 'Your choice'}</span> : shut ? null : o.state === 'have' ? <Choose option={o}/> : bought ? <button className="sm" onClick={() => got(o)}>Got this one</button> : <button className="sm" onClick={() => pick(o)}>Choose this one</button>}</div>;
}
/** An option you already owned before the project was settled. */
function Choose({ option }: { option: Thing }) {
  const { act } = useApp();
  return <button className="sm" onClick={() => { haptic(8); void act(d => have(d, [option])); }}>You have this. Choose it</button>;
}

function Compare({ thing: t, ask }: { thing: Thing; ask?: boolean }) {
  const { act, close, world, push } = useApp(), settled = t.state === 'have', picked = settled ? undefined : t.chosen, against = t.state === 'passed', cheapest = t.options.find(o => o.state !== 'have' && o.price != null && o.price === t.price);
  const other = () => { haptic([14, 40, 22]); close(); setTimeout(() => void act(d => ({ projects: d.projects.filter(p => p.id === t.id).map(p => ({ ...p, haveAt: new Date().toISOString() })) }), `${t.name} is sorted`), SHEET_AWAY); };
  const again = () => { haptic(8); void act(d => reopen(d, t)); };
  return <><div className="sb"><Title thing={t}/>
    {against && <Against thing={t}/>}
    <p className="mut num" style={{ padding: '4px 0 14px' }}>{picked ? `You chose ${picked.name}.${t.options.length > 1 ? ' The rest are kept here in case you change your mind.' : ''}` : ask && !settled ? 'Which one did you get?' : `${count(t.options.length, 'option')}${cheapest ? `, cheapest at ${cheapest.best!.offer.shop}` : ''}${t.state === 'deciding' ? `, saved ${age(t.createdAt)}` : ''}`}</p>
    <div className="rail">{[...t.options].sort((a, b) => Number(b === t.chosen) - Number(a === t.chosen)).map(o => <Option key={o.id} option={world.things.get(o.id)!} chosen={t.chosen?.id === o.id} shut={against} got={settled || !!ask}/>)}</div>
    {settled || picked ? <button className="tb" onClick={again} style={{ marginTop: 10 }}>Keep looking</button> : !against && <div className="tbs"><button className="tb" onClick={other}>I got something else</button><button className="tb" onClick={() => push({ k: 'pass', ids: [t.id] })}>Decided against all of them</button></div>}
    <Notes thing={t}/>
    {t.state === 'deciding' && <><div className="sec"><h3>Add an option</h3></div><AddOption thing={t}/><FromFinds thing={t}/></>}
    <Links thing={t}/>
    <RuledOut thing={t}/>
    {!against && <KitChips thing={t}/>}
  </div>{against && <div className="sf"><Again thing={t}/></div>}</>;
}

export function ThingSheet({ id, ask }: { id: string; ask?: boolean }) {
  const { world } = useApp(), t = world.things.get(id);
  if (!t) return <div className="sb"><p className="emp">This was removed.</p></div>;
  return t.item ? <Product key={id} thing={t}/> : t.options.length ? <Compare key={id} thing={t} ask={ask}/> : <Placeholder key={id} thing={t}/>;
}

export function MoreSheet({ id }: { id: string }) {
  const { world, act, pop, push, close, sheets } = useApp(), t = world.things.get(id);
  const name = useDraft(t?.name ?? '', value => { if (value.trim() && t) void act(d => patch(d, t, { name: value.trim() })); });
  if (!t) return null;
  const open = t.state !== 'have' && t.state !== 'passed', project = t.of;
  const later = (run: () => void) => { close(); setTimeout(run, SHEET_AWAY); };
  // Only what this tap changed, so two quick ones both count.
  const retag = (next: string[]) => void act(d => { const now = (d.items.find(i => i.id === id) ?? d.projects.find(p => p.id === id))?.tags ?? []; return patch(d, t, { tags: [...new Set([...now.filter(x => next.includes(x) || !t.tags.includes(x)), ...next.filter(x => !t.tags.includes(x))])] }); });
  // The sheet underneath shows the old record, so converting closes both.
  const turn = () => later(() => void act(d => convert(d, t), t.item ? `${t.name} is a placeholder now` : `${t.name} is a product now`));
  return <><div className="sb">
    <h2>{t.item ? 'Details' : t.options.length || isShortlist(t) ? 'Shortlist' : 'Placeholder'}</h2>
    <label className="lb" htmlFor="rename" style={{ paddingTop: 0 }}>Name</label><input className="fd" id="rename" autoComplete="off" maxLength={t.item ? 200 : 80} {...name.bind}/>
    <div className="lb">Tags</div><TagPicker tags={t.tags} set={retag}/>
    <div style={{ paddingTop: 12 }}>
      <div className="shop"><Tile thing={t.chosen ?? t}/><span className="n">Picture</span><button className="sm" onClick={() => push({ k: 'picture', id })}>Change</button></div>
      {open && <div className="shop"><span className="n">{project ? `Keep first in ${project.name}` : 'Keep at the top of the list'}</span><button className={`ck ${t.pinned ? 'on' : ''}`} style={{ marginRight: 0 }} aria-pressed={t.pinned} aria-label={project ? `Keep first in ${project.name}` : 'Keep at the top of the list'} onClick={() => { haptic(6); void act(d => patch(d, t, { pinned: !t.pinned })); }}><i><Icon name="ok"/></i></button></div>}
      {project && <div className="shop"><span className="n">{t.state === 'have' ? 'Part of' : 'An option for'} {project.name}</span><button className="sm" onClick={() => later(() => void act(d => outOfProject(d, id), `${t.name} stands on its own now`))}>Take out</button></div>}
      {t.project && !t.options.length && !t.passed.length && <div className="shop"><span className="n">This is one exact product<small>So you can give it shops and prices</small></span><button className="sm" onClick={turn}>Switch</button></div>}
      {t.item && !project && !t.item.offers.length && !t.image && <div className="shop"><span className="n">This isn’t one exact product<small>Makes it a placeholder you can add options to</small></span><button className="sm" onClick={turn}>Switch</button></div>}
    </div>
    {open && <p className="hint">{t.options.length ? 'Remove deletes the shortlist, and what’s on it goes back to Finds.' : 'Remove deletes it for good.'} To keep a record, choose Decided against instead.</p>}
  </div><div className="sf">
    <button className="go alt" onClick={() => later(() => void act(d => discard(d, [t]), t.options.length + t.passed.length ? `${t.name} removed. Its options are still saved` : `${t.name} removed`))}>Remove</button>
    <button className="go" onClick={sheets.length > 1 ? pop : close}>Done</button>
  </div></>;
}

export function PictureSheet({ id }: { id: string }) {
  const { world, act, pop } = useApp(), t = world.things.get(id), [error, setError] = useState('');
  const photo = useDraft(t?.image ?? '', value => {
    if (!t) return;
    try { const image = value.trim() ? webUrl(value.trim()) : ''; setError(''); void act(d => patch(d, t, { image })); } catch { setError('Use the full address of a picture, starting with https://.'); }
  });
  if (!t) return null;
  return <><div className="sb">
    <h2>Picture</h2>
    <div className="pv" style={{ paddingTop: 0 }}><Tile thing={t}/><p><b>{t.name}</b></p></div>
    <ArtPicker art={t.art} tint={t.item?.tint ?? t.project?.tint ?? ''} name={t.name} auto={matchPicture(t.name) || (t.of ? world.things.get(t.of.id)?.picture : '')} image={t.image} set={change => void act(d => patch(d, t, change))}/>
    {t.item && <><label className="lb" htmlFor="photo">Photo link</label><input className="fd" id="photo" inputMode="url" autoComplete="off" placeholder="https://" {...photo.bind}/>{error && <p className="err" role="alert">{error}</p>}</>}
  </div><div className="sf"><button className="go" onClick={pop}>Done</button></div></>;
}
