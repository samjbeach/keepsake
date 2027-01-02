import { useEffect, useState, type FormEvent } from 'react';
import { Copy } from '@/components/copy';
import { Icon } from '@/components/icons';
import { patch } from '@/lib/actions';
import { findLink } from '@/lib/format';
import { linkSource, linkTitle, readLink, reviewsOn, thumbnail, tidyLink } from '@/lib/links';
import type { Link } from '@/lib/model';
import type { Thing } from '@/lib/things';
import { haptic, useApp } from '../state';
import { useDraft } from './parts';

/** Changes a thing's links, starting from what's saved now rather than what was on screen. */
function useLinks(t?: Thing) {
  const { act } = useApp();
  return (next: (links: Link[]) => Link[], note?: string) => act(d => { const row = t && (d.items.find(i => i.id === t.id) ?? d.projects.find(p => p.id === t.id)); return row ? patch(d, t, { links: next(row.links) }) : {}; }, note, !note);
}
/** Asked for once each time the app is open, so a title missed while offline turns up later. */
const asked = new Set<string>();

function Thumb({ url }: { url: string }) {
  const src = thumbnail(url), [gone, setGone] = useState(false);
  return <span className="th">{src && !gone ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setGone(true)}/> : <Icon name={src ? 'play' : 'page'}/>}</span>;
}

export function Links({ thing: t }: { thing: Thing }) {
  const { push } = useApp(), change = useLinks(t), [text, setText] = useState(''), [error, setError] = useState('');
  const untitled = t.links.filter(l => !l.title).map(l => l.id).join();
  useEffect(() => {
    if (!navigator.onLine) return;
    for (const link of t.links) if (!link.title && !asked.has(link.id)) {
      asked.add(link.id);
      // Only fills a gap: a title you typed in the meantime stays.
      readLink(link.url).then(found => { if (found?.title) void change(links => links.map(l => l.id === link.id && !l.title ? { ...l, ...found } : l)); }, () => { /* It keeps the plain name. */ });
    }
  }, [untitled]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (e: FormEvent) => {
    e.preventDefault(); const found = findLink(text); let url = '';
    try { url = found ? tidyLink(found.url) : ''; } catch { /* Not a public address. */ }
    if (!url) { setError('That isn’t a web link.'); return; }
    if (t.links.some(l => l.url === url)) { setError('That one’s already here.'); return; }
    setText(''); setError(''); haptic(8);
    void change(links => [...links, { id: crypto.randomUUID(), url, title: found!.rest.slice(0, 200), by: '', at: new Date().toISOString() }]);
  };
  return <><div className="sec"><h3>Reviews and links</h3></div>
    {t.links.map(l => <div className="shop lk" key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer"><Thumb url={l.url}/><span className="n">{linkTitle(l)}<small>{linkSource(l)}</small></span></a><button className="ib" aria-label={`Rename or remove ${linkTitle(l)}`} onClick={() => push({ k: 'link', id: t.id, link: l.id })}><Icon name="more"/></button></div>)}
    <form className="inl" onSubmit={add}><input className="fd" aria-label="Add a link" placeholder="Paste a link" inputMode="url" autoComplete="off" autoCapitalize="off" enterKeyHint="done" value={text} onChange={e => { setText(e.target.value); setError(''); }}/><button className="sm" aria-label="Add link" disabled={!text.trim() || t.links.length >= 60}>Add</button></form>
    {error && <p className="err" role="alert" style={{ marginTop: 0 }}>{error}</p>}
    <p className="mut">Look for reviews on <a href={reviewsOn('YouTube', t.name)} target="_blank" rel="noopener noreferrer">YouTube</a> or <a href={reviewsOn('Google', t.name)} target="_blank" rel="noopener noreferrer">Google</a></p>
  </>;
}

export function LinkSheet({ id, link: linkId }: { id: string; link: string }) {
  const { world, pop } = useApp(), t = world.things.get(id), link = t?.links.find(l => l.id === linkId), change = useLinks(t);
  const title = useDraft(link?.title ?? '', value => void change(links => links.map(l => l.id === linkId ? { ...l, title: value.trim() } : l)));
  if (!link) return null;
  return <><div className="sb"><h2>Link</h2>
    <label className="lb" htmlFor="link-title" style={{ paddingTop: 0 }}>Title</label><input className="fd" id="link-title" maxLength={200} autoComplete="off" placeholder={linkTitle({ ...link, title: '' })} {...title.bind}/>
    <div className="hint"><span style={{ flex: 1, overflowWrap: 'anywhere' }}>{link.url}</span><Copy text={link.url} label="Copy the link" done="Link copied"/></div>
  </div><div className="sf"><button className="go alt" onClick={() => { pop(); void change(links => links.filter(l => l.id !== linkId), 'Link removed'); }}>Remove</button><button className="go" onClick={pop}>Done</button></div></>;
}
