import { useState } from 'react';
import { Icon } from '@/components/icons';
import { Row } from '@/components/row';
import { lastBackupAt } from '@/lib/backups';
import { ago, count } from '@/lib/format';
import { aud } from '@/lib/pricing';
import { dismiss, dismissed, sales, type Sale } from '@/lib/sales';
import { allTags, hasTag, isShortlist, sortThings, type Sort } from '@/lib/things';
import { useBackup } from './backup';
import { SaleRow, saleTitle, wasPrice } from './sheets/sales';
import { glide, useApp } from './state';

const SORTS: [Sort, string][] = [['new', 'Newest'], ['price', 'Cheapest'], ['kits', 'Fills most kits'], ['name', 'Name']];
const PREFS = 'keepsake.finds';
const savedSort = (): Sort => { try { const s = localStorage.getItem(PREFS) as Sort; return SORTS.some(([k]) => k === s) ? s : 'new'; } catch { return 'new'; } };

/** Room for this many in the larger banner. The rest are a tap away. */
const ROOM = 2;
/** Sales on things here: a larger banner for prices that are rare, and a small one for those that might not be. Each stays until the sale ends or you dismiss it. */
function SaleNotes() {
  const { world, rates, open } = useApp(), [gone, setGone] = useState(dismissed), on = sales(world, rates).filter(s => !gone.includes(s.id)), rare = on.filter(s => s.rare), maybe = on.filter(s => !s.rare), [one] = maybe;
  const all = (list: Sale[]) => open({ k: 'sales', rare: list === rare, ids: list.map(s => s.id) });
  const close = (list: Sale[]) => <button className="ib" aria-label={`Dismiss ${list === rare ? 'rare prices' : 'lower prices'}`} onClick={() => glide(() => setGone(dismiss(list.map(s => s.id))))}><Icon name="x"/></button>;
  return <>
    {rare.length > 0 && <div className="rare"><div className="hd"><h3>{saleTitle(true)}</h3>{close(rare)}</div>{rare.slice(0, ROOM).map(s => <SaleRow key={s.id} sale={s}/>)}{rare.length > ROOM && <button className="tb" onClick={() => all(rare)}>See the rest</button>}</div>}
    {one && <div className="nudge sale"><button className="to" onClick={() => maybe.length > 1 ? all(maybe) : open({ k: 'thing', id: one.thing.id })}>
      {maybe.length > 1 ? <><b>{saleTitle(false)}</b><span>{maybe.map(s => s.thing.name).join(', ')}</span></>
        : <><b>{one.thing.name}</b><span className="num">{one.thing.best!.estimated && '≈ '}{aud(one.price)}, {wasPrice(one)}, <i>lowest {aud(one.thing.low!)}</i></span></>}
    </button>{close(maybe)}</div>}
  </>;
}

export function Finds() {
  const { data, world, open, checked, select, selected, drive: { drive } } = useApp(), backup = useBackup();
  const [tag, setTag] = useState(''), [sort, setSort] = useState(savedSort);
  const tags = allTags(world.open), shown = tags.includes(tag) ? tag : '';
  const list = sortThings(world.open.filter(t => hasTag(t, shown)), sort), shortlists = list.filter(isShortlist), finds = list.filter(t => !isShortlist(t));
  if (sort === 'new') finds.sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(a.state === 'gap') - Number(b.state === 'gap'));
  const total = data.items.length + data.projects.length, last = lastBackupAt(), stale = last ? total > 0 && Date.now() - Date.parse(last) > 30 * 864e5 : total >= 10;
  // One bad day is let go. A backup that has quietly stopped is worth knowing about.
  const stopped = drive?.since && Date.now() - Date.parse(drive.since) > 2 * 864e5;
  return <>
    <div className="top"><h1>{world.open.length ? 'Caught your eye' : 'What’s caught your eye?'}</h1><button className="ib" aria-label="Search" onClick={() => open({ k: 'search' })}><Icon name="find"/></button><button className="ib" aria-label="Settings and backup" onClick={() => open({ k: 'settings' })}><Icon name="set"/></button></div>
    {stopped && <div className="nudge"><span>{drive.at ? `The last backup to Google Drive was ${ago(drive.at)}.` : 'Nothing has reached Google Drive.'} {drive.problem}</span><button className="sm" onClick={() => open({ k: 'settings' })}>Settings</button></div>}
    {stale && !stopped && <div className="nudge"><span>{last ? `Your last backup was ${ago(last)}.` : 'You haven’t backed up yet.'} Everything is only on this phone.</span><button className="sm" disabled={backup.busy} onClick={() => void backup.save()}>Back up</button></div>}
    {checked?.problem && <div className="nudge"><span>Prices weren’t checked. {checked.problem}</span><button className="sm" onClick={() => open({ k: 'settings' })}>Settings</button></div>}
    <SaleNotes/>
    {tags.length > 0 && <div className="chips" style={{ marginTop: 16 }}><button className="ch" aria-pressed={!shown} onClick={() => glide(() => setTag(''))}>All</button>{tags.map(t => <button className="ch" key={t} aria-pressed={shown === t} onClick={() => glide(() => setTag(shown === t ? '' : t))}>{t}</button>)}</div>}
    {world.open.length > 0 && <><div className="sec"><h2>Shortlists</h2>{!selected && <button className="tb" aria-label="New shortlist" onClick={() => open({ k: 'shortlist', tags: shown ? [shown] : [] })}><Icon name="plus"/>New</button>}</div>
      {shortlists.map(t => <Row key={t.id} thing={t}/>)}{!shortlists.length && <p className="mut">{shown ? `None tagged ${shown}.` : 'Choosing between a few? Compare them side by side.'}</p>}</>}
    {finds.length > 0 && <><div className="sec"><h2>Finds</h2>
      <span className="so">{!selected && <button className="tb" style={{ marginRight: 18 }} onClick={() => select([])}>Select</button>}<select aria-label="Sort finds" value={sort} onChange={e => { const next = e.target.value as Sort; try { localStorage.setItem(PREFS, next); } catch { /* Optional. */ } glide(() => setSort(next)); }}>{SORTS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select><Icon name="down"/></span></div>
      {finds.map(t => <Row key={t.id} thing={t}/>)}</>}
    {!world.open.length && <div className="emp"><p style={{ paddingBottom: 18 }}>Share a page from Chrome or a shop’s app, paste a link, or just name something.</p><button className="new" onClick={() => open({ k: 'add' })}><Icon name="plus"/>Save something</button>{!total && <button className="tb" style={{ marginTop: 14 }} onClick={() => open({ k: 'settings' })}>Restore a backup</button>}</div>}
    {world.passed.length > 0 && <button className="tb" style={{ marginTop: 20 }} onClick={() => open({ k: 'passed' })}>{count(world.passed.length, 'thing')} you decided against</button>}
  </>;
}
