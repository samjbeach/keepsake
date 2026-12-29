import { useState, type CSSProperties } from 'react';
import { Icon } from '@/components/icons';
import { Drawing } from '@/components/picture';
import { matchPicture, picture, PICTURES, TINTS } from '@/lib/pictures';
import { haptic } from '../state';

type Art = { art: string; tint: string };
type Props = Art & { name: string; /** What it falls back to: its own match, or its project's. */ auto?: string; image: string; set: (change: Partial<Art>) => void };

/** Photo, drawing or just the name. Used when saving something and when changing it later. */
export function ArtPicker({ art, tint, name, auto = matchPicture(name), image, set }: Props) {
  const [filter, setFilter] = useState(''), own = !!picture(art), shown = own ? art : art ? '' : auto, colour = picture(shown)?.colour;
  const choose = (change: Partial<Art>) => { haptic(5); set(change); };
  const q = filter.trim().toLowerCase(), list = q ? PICTURES.filter(p => p.id.includes(q) || p.id === matchPicture(q)) : [...PICTURES].sort((a, b) => Number(b.id === auto) - Number(a.id === auto));
  const note = art === 'photo' ? 'The photo everywhere, kits too.' : art === 'words' ? '' : own ? 'This drawing everywhere.' : image && auto ? 'The photo in lists, the drawing in kits.' : '';
  const chip = (label: string, on: boolean, value: string) => <button type="button" className="ch" aria-pressed={on} onClick={() => choose({ art: value })}>{on && <Icon name="ok"/>}{label}</button>;
  return <>
    <div className="chips wrap" role="group" aria-label="Picture">{chip('Automatic', !art, '')}{image && chip('Photo', art === 'photo', 'photo')}{(auto || own) && image && chip('Drawing', own, own ? art : auto)}{chip('Just the name', art === 'words', 'words')}</div>
    {note && <p className="hint" style={{ paddingTop: 6 }}>{note}</p>}
    {colour && <><div className="sec"><h3>Colour</h3></div><div className="sw">{[...new Set([colour, ...TINTS])].map((c, n) => <button type="button" key={c} style={{ '--k': c } as CSSProperties} aria-label={n ? `Colour ${n}` : 'Its own colour'} aria-pressed={n ? tint === c : !tint || tint === c} onClick={() => choose({ tint: n ? c : '' })}/>)}</div></>}
    <div className="sec"><h3>Drawings</h3></div>
    <input className="fd" type="search" aria-label="Find a drawing" placeholder="Tent, mug, drill…" autoComplete="off" value={filter} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} onChange={e => setFilter(e.target.value)}/>
    <div className="set">{list.map(p => <button type="button" key={p.id} aria-label={p.id} aria-pressed={art === p.id} onClick={() => choose({ art: p.id })}><Drawing id={p.id} tint={shown === p.id ? tint : ''}/></button>)}</div>
    {!list.length && <p className="emp">No drawing of that yet.</p>}
  </>;
}
