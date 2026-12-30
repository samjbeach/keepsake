import { useEffect, useLayoutEffect, useRef } from 'react';
import { Icon } from '@/components/icons';
import { cleanTitle, findLink } from '@/lib/format';
import { webUrl } from '@/lib/model';
import * as store from '@/lib/store';
import { Finds } from './finds';
import { GROUNDS, KitPage, Kits } from './kits';
import { Owned } from './owned';
import { SheetHost, Toast } from './sheets';
import { AppState, useApp, type Tab } from './state';

// Android's share sheet opens ./?title=…&text=…&url=… (see share_target in the
// manifest). Read it once, then tidy the address.
const shared = (() => {
  const q = new URLSearchParams(location.search);
  if (!['url', 'text', 'title'].some(k => q.has(k))) return null;
  history.replaceState(null, '', location.pathname);
  const text = q.get('text') ?? '', link = findLink(q.get('url') ?? '') ?? findLink(text);
  return { url: link?.url ?? '', title: cleanTitle(q.get('title') || (link ? text.replace(link.url, '') : text)) };
})();

const TABS: [Tab, 'tag' | 'kit' | 'own', string][] = [['finds', 'tag', 'Finds'], ['kits', 'kit', 'Kits'], ['owned', 'own', 'Owned']];

function Bar() {
  const { view, go, open, selected, select } = useApp();
  if (selected) return <nav id="bar" className="sel" aria-label="Selection"><button className="sm" onClick={() => select(null)}>Cancel</button><b aria-live="polite">{selected.length ? `${selected.length} selected` : 'Tap what you want'}</b><button className="sm dk" disabled={!selected.length} onClick={() => open({ k: 'bulk', ids: selected })}>Next</button></nav>;
  return <nav id="bar" aria-label="Main">{TABS.map(([tab, icon, name]) => <button key={tab} aria-current={view.tab === tab ? 'page' : undefined} onClick={() => go(tab)}><Icon name={icon}/>{name}</button>)}<button className="plus" aria-label="Save something" onClick={() => open({ k: 'add' })}><Icon name="plus"/></button></nav>;
}

function Shell() {
  const app = useApp(), { view, world, ready, loadError, open, say } = app;
  const kit = view.tab === 'kits' && view.kit ? world.kits.find(k => k.kit.id === view.kit) : undefined;

  // Each screen keeps its place, except that a kit always opens at the top.
  const scroller = useRef<HTMLElement>(null), places = useRef<Record<string, number>>({}), key = view.kit ?? view.tab, keyNow = useRef(key);
  useLayoutEffect(() => { keyNow.current = key; if (scroller.current) scroller.current.scrollTop = view.kit ? 0 : places.current[key] ?? 0; }, [key, view.kit]);

  const ground = kit ? kit.complete ? '#d3ea9b' : GROUNDS[kit.kit.ground][1] : '';
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)'), set = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', ground || (dark.matches ? '#111916' : '#f6f7f4'));
    set(); dark.addEventListener('change', set);
    return () => dark.removeEventListener('change', set);
  }, [ground]);

  const handled = useRef(false);
  useEffect(() => {
    if (!ready || handled.current || !shared) return;
    handled.current = true;
    let url = '';
    try { url = webUrl(shared.url); } catch { /* Nothing usable was shared. */ }
    open(url ? { k: 'add', text: url, name: shared.title } : { k: 'add', text: shared.title, hint: 'There was no product link in what you shared.' });
  }, [ready, open]);

  useEffect(() => {
    // Ask Chrome not to clear this phone's list when space runs low. Installed apps normally get this without a prompt.
    void navigator.storage?.persist?.().catch(() => {});
    if (!window.isSecureContext || !('serviceWorker' in navigator) || import.meta.env.DEV) return;
    let registration: ServiceWorkerRegistration | undefined;
    const hadOne = !!navigator.serviceWorker.controller;
    const update = () => { if (!document.hidden) void registration?.update().catch(() => {}); };
    const updated = () => { if (hadOne) say('A new version is ready', { label: 'Reload', run: () => location.reload() }, true); };
    void navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(r => { registration = r; }, e => console.warn('Offline support is unavailable.', e));
    navigator.serviceWorker.addEventListener('controllerchange', updated); document.addEventListener('visibilitychange', update);
    return () => { navigator.serviceWorker.removeEventListener('controllerchange', updated); document.removeEventListener('visibilitychange', update); };
  }, [say]);

  // Lets a browser assistant read the list or open the editor, where the browser supports it.
  useEffect(() => {
    const context = (document as any).modelContext; if (!context?.registerTool) return;
    const controller = new AbortController();
    const register = (tool: any) => { try { Promise.resolve(context.registerTool(tool, { signal: controller.signal })).catch(() => {}); } catch { /* Not supported. */ } };
    register({ name: 'list_wishlist_products', description: 'Read saved products, shortlists (stored as projects), kits, offers and price history.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, untrustedContentHint: true }, execute: () => store.loadAll() });
    register({ name: 'start_wishlist_product', description: 'Open the form for saving something, with an optional URL. This does not save it.', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, additionalProperties: false }, annotations: { readOnlyHint: false, untrustedContentHint: false }, execute: async (input: any) => { if (input?.url !== undefined && typeof input.url !== 'string') throw new Error('Expected an optional URL.'); open({ k: 'add', text: input?.url ? webUrl(input.url) : '' }); return { status: 'editor_open', saved: false }; } });
    return () => controller.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <div id="app">
    <main id="scr" ref={scroller} onScroll={e => { places.current[keyNow.current] = e.currentTarget.scrollTop; }}>
      {loadError ? <div className="emp" role="alert"><p style={{ paddingBottom: 18 }}>{loadError}</p><button className="new" onClick={app.reload}>Try again</button></div>
        : !ready ? null : kit ? <KitPage key={kit.kit.id} view={kit}/> : view.tab === 'kits' ? <Kits/> : view.tab === 'owned' ? <Owned/> : <Finds/>}
    </main>
    {kit ? <div className="dock"><button className="go" onClick={() => open({ k: 'pick', kit: kit.kit.id })}><Icon name="plus"/>Add to this kit</button></div> : <Bar/>}
    <SheetHost/>
    <Toast show={!app.sheets.length}/>
  </div>;
}

export const App = () => <AppState><Shell/></AppState>;
