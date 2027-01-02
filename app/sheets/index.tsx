import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { sheetLeaving, useApp, type OpenSheet } from '../state';
import { AddSheet } from './add';
import { BulkSheet, KitSheet, NewKitSheet, PickSheet } from './kit';
import { LinkSheet } from './links';
import { PassedSheet, PassSheet } from './pass';
import { SalesSheet } from './sales';
import { SearchSheet } from './search';
import { SettingsSheet } from './settings';
import { ShortlistSheet } from './shortlist';
import { ShopSheet } from './shop';
import { MoreSheet, PictureSheet, ThingSheet } from './thing';

function Body({ sheet: s }: { sheet: OpenSheet }) {
  switch (s.k) {
    case 'thing': return <ThingSheet id={s.id} ask={s.ask}/>;
    case 'more': return <MoreSheet id={s.id}/>;
    case 'picture': return <PictureSheet id={s.id}/>;
    case 'shop': return <ShopSheet id={s.id} offer={s.offer}/>;
    case 'link': return <LinkSheet id={s.id} link={s.link}/>;
    case 'add': return <AddSheet {...s}/>;
    case 'pick': return <PickSheet id={s.kit}/>;
    case 'kit': return <KitSheet id={s.kit}/>;
    case 'bulk': return <BulkSheet ids={s.ids}/>;
    case 'newkit': return <NewKitSheet ids={s.ids}/>;
    case 'shortlist': return <ShortlistSheet id={s.id} ids={s.ids} tags={s.tags}/>;
    case 'pass': return <PassSheet ids={s.ids}/>;
    case 'passed': return <PassedSheet/>;
    case 'sales': return <SalesSheet rare={s.rare} ids={s.ids}/>;
    case 'search': return <SearchSheet/>;
    case 'settings': return <SettingsSheet/>;
  }
}

/** Shown inside an open sheet too, because a modal dialog covers the rest of the page. */
export function Toast({ show }: { show: boolean }) {
  const { toast } = useApp(), on = show && !!toast;
  return <div id={show ? 'toast' : undefined} className={on ? 'on' : ''} role="status" hidden={!show}><span>{toast?.text}</span>{on && toast.action && <button key={toast.key} onClick={toast.action.run}>{toast.action.label}</button>}</div>;
}

/**
 * One modal dialog holding a stack of sheets. Back (Android's gesture or Escape) goes
 * down one; pulling down, or tapping outside, closes the lot.
 */
export function SheetHost() {
  const { sheets, pop, close } = useApp(), dialog = useRef<HTMLDialogElement>(null), open = sheets.length > 0;
  // What was showing stays put while the sheet slides away.
  const [leaving, setLeaving] = useState<OpenSheet[]>([]), shown = open ? sheets : leaving, top = sheets.at(-1)?.n;
  useEffect(() => { if (open) setLeaving(sheets); else { const t = setTimeout(() => setLeaving([]), 450); return () => clearTimeout(t); } }, [open, sheets]);
  useLayoutEffect(() => {
    const d = dialog.current!;
    if (!open) { if (d.open) { sheetLeaving(); d.close(); } return; }
    if (!d.open) d.showModal();
    (d.querySelector<HTMLElement>('.pane:not([hidden]) [data-focus]') ?? d).focus({ preventScroll: true });
  }, [open, top]);

  const drag = useRef<{ y: number; t: number } | null>(null);
  const down = (e: PointerEvent) => { drag.current = { y: e.clientY, t: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); dialog.current!.style.transition = 'none'; };
  const move = (e: PointerEvent) => { if (!drag.current) return; const by = e.clientY - drag.current.y; dialog.current!.style.transform = `translateY(${by > 0 ? by : by / 8}px)`; };
  const up = (e: PointerEvent) => {
    if (!drag.current) return;
    const by = e.clientY - drag.current.y, speed = by / Math.max(1, e.timeStamp - drag.current.t), style = dialog.current!.style;
    drag.current = null; style.transition = ''; style.transform = '';
    if (by > 110 || (by > 24 && speed > .6)) close();
  };
  return <dialog ref={dialog} tabIndex={-1} aria-label="Details" onCancel={e => { if (e.target !== dialog.current) return; if (sheets.length > 1 && e.cancelable) { e.preventDefault(); pop(); } }} onClose={e => { if (e.target === dialog.current && open) close(); }} onClick={e => { if (e.target === dialog.current) close(); }}>
    <button className="grab" aria-label="Close" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={e => { if (!e.detail) close(); }}/>
    {shown.map((s, n) => <div className={`pane ${n ? 'next' : ''}`} key={s.n} hidden={n < shown.length - 1}><Body sheet={s}/></div>)}
    <Toast show={open}/>
  </dialog>;
}
