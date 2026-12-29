import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons';
import { Tile, useLook } from '@/components/picture';
import { Row } from '@/components/row';
import { ago, count, month } from '@/lib/format';
import { aud } from '@/lib/pricing';
import { markSeen, seenDrops } from '@/lib/seen';
import { allTags, hasTag, sortThings, type Sort, type Thing } from '@/lib/things';
import { lastBackupAt, useBackup } from './backup';
import { glide, useApp } from './state';

const SORTS: [Sort, string][] = [['new', 'Newest'], ['price', 'Cheapest'], ['kits', 'Fills most kits'], ['name', 'Name']];
const PREFS = 'keepsake.finds';
const savedSort = (): Sort => { try { const s = localStorage.getItem(PREFS) as Sort; return SORTS.some(([k]) => k === s) ? s : 'new'; } catch { return 'new'; } };

/** A drop you haven't seen yet. It counts as seen once it has been properly on screen for a moment, or opened. */
function Card({ thing: t, onOpen }: { thing: Thing; onOpen: () => void }) {
  const { open, sheets } = useApp(), look = useLook(t, 'photo'), card = useRef<HTMLButtonElement>(null), covered = sheets.length > 0;
  useEffect(() => {
    if (covered) return;
    let timer = 0;
    const watch = new IntersectionObserver(([e]) => { clearTimeout(timer); if (e.intersectionRatio >= .6) timer = window.setTimeout(() => { if (!document.hidden) markSeen(t.sale); }, 1500); }, { threshold: .6 });
    watch.observe(card.current!);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, [t.sale, covered]);
  return <button ref={card} className="drop" onClick={() => { markSeen(t.sale); open({ k: 'thing', id: t.id }); onOpen(); }}>
    <span className="art">{look.node}</span><h2>{t.name}</h2>
    <span className="big num">{t.price != null && <>{t.best?.estimated && '≈ '}{aud(t.price)}</>}</span>
    <p>Down {aud(t.drop)} since {month(t.since)}, {t.best!.offer.shop}</p>
  </button>;
}
function SmallCard({ thing: t }: { thing: Thing }) {
  const { open } = useApp();
  return <button className="dip" onClick={() => open({ k: 'thing', id: t.id })}><Tile thing={t}/><span><b>{t.name}</b><small className="num">{aud(t.price!)}, down {aud(t.drop)}</small></span></button>;
}

export function Finds() {
  const { data, world, open, canRead, checking, checked, checkPrices, select, selected } = useApp(), { drops } = world, backup = useBackup();
  const [tag, setTag] = useState(''), [sort, setSort] = useState(savedSort), [seen, setSeen] = useState(seenDrops);
  // Cards shrink while you're away or behind a sheet, never while you're looking at them.
  const settle = () => setSeen(seenDrops());
  useEffect(() => { const away = () => { if (document.hidden) settle(); }; document.addEventListener('visibilitychange', away); return () => document.removeEventListener('visibilitychange', away); }, []);
  const tags = allTags(world.open), shown = tags.includes(tag) ? tag : '';
  const list = sortThings(world.open.filter(t => hasTag(t, shown)), sort), projects = list.filter(t => t.state === 'deciding'), finds = list.filter(t => t.state !== 'deciding');
  if (sort === 'new') finds.sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(a.state === 'gap') - Number(b.state === 'gap'));
  const linked = data.items.some(i => !i.archivedAt && i.offers.some(o => o.url)), all = [...projects, ...finds].map(t => t.id), every = all.length > 0 && all.every(id => selected?.includes(id));
  const news = drops.filter(t => !seen.includes(t.sale)).slice(0, 8), old = drops.filter(t => seen.includes(t.sale)).slice(0, 8);
  const total = data.items.length + data.projects.length, last = lastBackupAt(), stale = last ? total > 0 && Date.now() - Date.parse(last) > 30 * 864e5 : total >= 10;
  const headline = news.length > 1 ? `${news.length} finds have dropped in price` : news.length ? `${news[0].name.length < 30 ? news[0].name : 'One find'} is ${aud(news[0].drop)} cheaper` : world.open.length ? `${count(world.open.length, 'thing')} on your list` : 'What are you after?';
  return <>
    <div className="top"><h1>{headline}</h1><button className="ib" aria-label="Search" onClick={() => open({ k: 'search' })}><Icon name="find"/></button><button className="ib" aria-label="Settings and backup" onClick={() => open({ k: 'settings' })}><Icon name="set"/></button></div>
    {canRead && linked && <div className="chk"><span role="status">{checking ? 'Checking prices' : checked && !checked.problem ? `Prices checked ${ago(checked.at)}` : 'Prices not checked yet'}</span><button className="tb" disabled={checking} onClick={() => void checkPrices('all')}>Check all</button></div>}
    {news.length > 0 && <div className="rail">{news.map(t => <Card key={t.id} thing={t} onOpen={() => setTimeout(settle, 500)}/>)}</div>}
    {old.length > 0 && <div className="rail dips">{old.map(t => <SmallCard key={t.id} thing={t}/>)}</div>}
    {stale && <div className="nudge"><span>{last ? `Your last backup was ${ago(last)}.` : 'You haven’t backed up yet.'} Everything is only on this phone.</span><button className="sm" disabled={backup.busy} onClick={() => void backup.save()}>Back up</button></div>}
    {checked?.problem && <div className="nudge"><span>Prices weren’t checked. {checked.problem}</span><button className="sm" onClick={() => open({ k: 'settings' })}>Settings</button></div>}
    {tags.length > 0 && <div className="chips" style={{ marginTop: 16 }}><button className="ch" aria-pressed={!shown} onClick={() => glide(() => setTag(''))}>All</button>{tags.map(t => <button className="ch" key={t} aria-pressed={shown === t} onClick={() => glide(() => setTag(shown === t ? '' : t))}>{t}</button>)}</div>}
    {projects.length > 0 && <><div className="sec"><h2>Projects</h2></div>{projects.map(t => <Row key={t.id} thing={t}/>)}</>}
    {finds.length > 0 && <><div className="sec"><h2>Finds</h2>
      <span className="so"><button className="tb" style={{ marginRight: 18 }} onClick={() => select(!selected || every ? [] : all)}>{!selected ? 'Select' : every ? 'Select none' : 'Select all'}</button><select aria-label="Sort finds" value={sort} onChange={e => { const next = e.target.value as Sort; try { localStorage.setItem(PREFS, next); } catch { /* Optional. */ } glide(() => setSort(next)); }}>{SORTS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select><Icon name="down"/></span></div>
      {finds.map(t => <Row key={t.id} thing={t}/>)}</>}
    {!world.open.length && <div className="emp"><p style={{ paddingBottom: 18 }}>Share a page from Chrome or a shop’s app, paste a link, or just name something you need.</p><button className="new" onClick={() => open({ k: 'add' })}><Icon name="plus"/>Save something</button>{!total && <button className="tb" style={{ marginTop: 14 }} onClick={() => open({ k: 'settings' })}>Restore a backup</button>}</div>}
  </>;
}
