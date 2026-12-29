import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { picture } from '@/lib/pictures';
import type { Thing } from '@/lib/things';

export function Drawing({ id, tint = '' }: { id: string; tint?: string }) {
  const found = picture(id);
  // The markup is Keepsake's own, from lib/pictures.ts; nothing you type or import reaches it.
  return found ? <svg className="dr" viewBox="0 0 64 64" aria-hidden="true" style={{ '--c': (found.colour && tint) || found.colour || '#8c9490' } as CSSProperties} dangerouslySetInnerHTML={{ __html: found.svg }}/> : null;
}

/** Photos that wouldn't load, so other tiles don't try them again. Cleared when the phone is back online. */
const broken = new Set<string>();
if (typeof addEventListener === 'function') addEventListener('online', () => broken.clear());

/** Lists lead with the shop photo. Trays lead with the drawing, which also works with no signal. */
export function useLook(thing: Thing, prefer: 'photo' | 'drawing') {
  const [, redraw] = useState(0);
  const photo = thing.image && thing.art !== 'words' && !broken.has(thing.image) ? thing.image : '';
  const chosen = thing.art && thing.art !== 'photo' && thing.art !== 'words';
  const drawing = thing.art === 'words' ? '' : thing.picture;
  const usePhoto = !!photo && (thing.art === 'photo' || (!chosen && prefer === 'photo') || !drawing);
  useEffect(() => { const again = () => redraw(n => n + 1); addEventListener('online', again); return () => removeEventListener('online', again); }, []);
  const node: ReactNode = usePhoto ? <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false} onError={() => { broken.add(photo); redraw(n => n + 1); }}/> : drawing ? <Drawing id={drawing} tint={thing.tint}/> : <em>{thing.name}</em>;
  return { node, photo: usePhoto };
}
export function Look({ thing, prefer }: { thing: Thing; prefer: 'photo' | 'drawing' }) { return useLook(thing, prefer).node; }

export function Tile({ thing, tray = false }: { thing: Thing; tray?: boolean }) {
  const prefer = tray ? 'drawing' : 'photo', shown = thing.chosen ?? thing;
  return <span className={`tl ${thing.state}`}>{thing.state === 'deciding' && !thing.project?.art
    ? thing.options.filter(o => o.state !== 'have').slice(0, 3).map(o => <span className="fan" key={o.id}><Look thing={o} prefer="drawing"/></span>)
    : <Look thing={shown} prefer={prefer}/>}</span>;
}
