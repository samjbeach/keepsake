import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { importProduct, importSettings, RelayError } from '@/lib/importer';
import { applyReadings, dueOffers, lastCheck, readPrices, rememberCheck, type Summary } from '@/lib/check';
import type { Data } from '@/lib/model';
import type { Rates } from '@/lib/pricing';
import { loadRates } from '@/lib/rates';
import * as store from '@/lib/store';
import type { Batch } from '@/lib/store';
import { buildWorld, type World } from '@/lib/things';
import { useAutoBackup } from './autobackup';

export type Tab = 'finds' | 'kits' | 'owned';
export type View = { tab: Tab; kit?: string; depth: number };
export type Sheet =
  | { k: 'thing' | 'more' | 'picture'; id: string; ask?: boolean }
  | { k: 'shop'; id: string; offer?: string }
  | { k: 'link'; id: string; link: string }
  | { k: 'add'; text?: string; name?: string; project?: string; kit?: string; hint?: string }
  | { k: 'pick' | 'kit'; kit: string }
  | { k: 'bulk' | 'pass'; ids: string[] }
  | { k: 'sales'; rare: boolean; ids: string[] }
  | { k: 'newkit'; ids?: string[] }
  | { k: 'shortlist'; id?: string; ids?: string[]; tags?: string[] }
  | { k: 'search' | 'settings' | 'passed' };
export type OpenSheet = Sheet & { n: number };
type Toast = { text: string; action?: { label: string; run: () => void }; key: number };
type Note = string | ((world: World) => string);

type App = {
  data: Data; world: World; rates: Rates; ready: boolean; loadError: string; reload: () => void;
  view: View; go: (tab: Tab) => void; openKit: (id: string) => void; back: () => void;
  sheets: OpenSheet[]; open: (sheet: Sheet) => void; push: (sheet: Sheet) => void; pop: () => void; close: () => void;
  /** Works out a batch from the latest data, saves it, and offers Undo beside the note. */
  act: (make: (data: Data) => Batch, note?: Note, quiet?: boolean) => Promise<boolean>;
  say: (text: string, action?: Toast['action'], stay?: boolean) => void; toast: Toast | null;
  selected: string[] | null; select: (ids: string[] | null) => void;
  canRead: boolean; setCanRead: (on: boolean) => void;
  checking: boolean; checked: Summary | null; checkPrices: (only?: string) => Promise<void>;
  /** Backing up to a file you picked, if you have. */
  backup: ReturnType<typeof useAutoBackup>;
  replaceAll: (data: Data) => void; getRates: () => Promise<Rates>;
};
const Context = createContext<App>(null!);
export const useApp = () => useContext(Context);

export const haptic = (pattern: number | number[]) => { try { navigator.vibrate?.(pattern); } catch { /* Not on this device. */ } };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How long a sheet needs to get out of the way before the screen behind it moves. */
export const SHEET_AWAY = 260;
let sheetGone = 0;
export const sheetLeaving = () => { sheetGone = performance.now() + SHEET_AWAY - 20; };
const still = () => calm() || document.hidden || performance.now() < sheetGone || !!document.querySelector('dialog[open]');

/**
 * Changes a list and slides whatever moved to its new place. The rows themselves move,
 * so the next tap always lands, even halfway through.
 */
export function glide(change: () => void) {
  if (still()) { change(); return; }
  const all = () => document.querySelectorAll<HTMLElement>('#scr [data-g]'), was = new Map([...all()].map(e => [e.dataset.g, e.getBoundingClientRect()]));
  flushSync(change);
  for (const e of all()) {
    const from = was.get(e.dataset.g), to = e.getBoundingClientRect(), easing = 'cubic-bezier(.2,.8,.2,1)';
    if (to.top > innerHeight && (!from || from.top > innerHeight)) continue;
    if (!from) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    else if (Math.abs(from.top - to.top) + Math.abs(from.left - to.left) > 1) e.animate([{ transform: `translate(${from.left - to.left}px,${from.top - to.top}px)` }, { transform: 'none' }], { duration: 360, easing });
  }
}

let turning: ViewTransition | undefined, cut = 0;
/** Moves between screens. Chrome ignores taps while this plays, so a tap ends it early and is passed on. */
export function turnTo(change: () => void) {
  if (!document.startViewTransition || still()) { change(); return; }
  const t = turning = document.startViewTransition(() => flushSync(change)), done = () => { if (turning === t) turning = undefined; };
  t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {}); t.finished.then(done, done);
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => { if (turning) { turning.skipTransition(); cut = performance.now(); } }, true);
  document.addEventListener('click', e => { if (e.target === document.documentElement && performance.now() - cut < 600) document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('button, a')?.click(); });
}

const EMPTY: Data = { items: [], projects: [], kits: [] };
const firstView = (): View => { const v = history.state as View | null; return v?.tab ? v : { tab: 'finds', depth: 0 }; };

export function AppState({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY), latest = useRef(data), [ready, setReady] = useState(false), [loadError, setLoadError] = useState('');
  const [rates, setRates] = useState<Rates>({}), ratesNow = useRef(rates);
  const [view, setView] = useState<View>(firstView), viewNow = useRef(view);
  const [sheets, setSheets] = useState<OpenSheet[]>([]), serial = useRef(0), [toast, setToast] = useState<Toast | null>(null), [selected, select] = useState<string[] | null>(null);
  const [canRead, setCanRead] = useState(() => !!importSettings()), [checking, setChecking] = useState(false), [checked, setChecked] = useState(lastCheck);
  const world = useMemo(() => buildWorld(data, rates), [data, rates]), backup = useAutoBackup(data, ready), { ask } = backup;

  const show = useCallback((next: Data, moving = true) => { latest.current = next; if (moving) glide(() => setData(next)); else setData(next); }, []);
  const reload = useCallback(async () => {
    try { show(await store.loadAll(), false); setLoadError(''); }
    catch (e) { setLoadError((e as Error).message); }
    finally { setReady(true); }
  }, [show]);
  const getRates = useCallback(async () => {
    try { ratesNow.current = await loadRates(); setRates(ratesNow.current); } catch { /* Only foreign prices need them, and those say so. */ }
    return ratesNow.current;
  }, []);
  useEffect(() => { void reload(); void getRates(); return store.onExternalChange(() => void reload()); }, [reload, getRates]);

  const timer = useRef(0);
  const say = useCallback((text: string, action?: Toast['action'], stay = false) => {
    clearTimeout(timer.current); setToast({ text, action, key: Date.now() });
    if (!stay) timer.current = window.setTimeout(() => setToast(null), action ? 6500 : 3000);
  }, []);

  // Changes are saved one after another, each worked out from the result of the last.
  const queue = useRef(Promise.resolve(true)), running = useRef(false);
  const act: App['act'] = useCallback((make, note, quiet = false) => queue.current = queue.current.then(async () => {
    try {
      const { data: next, undo } = await store.commit(make(latest.current));
      show(next, !quiet);
      if (!running.current) void ask(); // Not for prices Keepsake checked by itself.
      if (note) say(typeof note === 'string' ? note : note(buildWorld(next, ratesNow.current)), { label: 'Undo', run: () => { haptic(8); void act(() => undo); setToast(null); } });
      return true;
    } catch (e) { say((e as Error).message); void reload(); return false; }
  }), [reload, say, show, ask]);

  // Kits and tabs are browser history, so Android's back gesture steps out of them.
  useEffect(() => {
    const popped = () => { const next = firstView(); viewNow.current = next; select(null); turnTo(() => setView(next)); };
    addEventListener('popstate', popped);
    return () => removeEventListener('popstate', popped);
  }, []);
  const move = useCallback((next: View, replace = false) => {
    history[replace ? 'replaceState' : 'pushState'](next, ''); viewNow.current = next; select(null); turnTo(() => setView(next));
  }, []);
  const back = useCallback(() => { if (viewNow.current.depth) history.back(); else move({ tab: viewNow.current.kit ? 'kits' : 'finds', depth: 0 }, true); }, [move]);
  const go = useCallback((tab: Tab) => {
    const { tab: from, kit, depth } = viewNow.current;
    if (tab === from && !kit) { document.getElementById('scr')?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return; }
    haptic(5);
    if (tab === 'finds' && depth === 1) history.back();
    else if (tab === 'finds') move({ tab, depth }, true);
    else move({ tab, depth: Math.max(1, depth) }, from !== 'finds' || !!kit);
  }, [move]);
  const openKit = useCallback((kit: string) => { haptic(5); move({ tab: 'kits', kit, depth: viewNow.current.depth + 1 }); }, [move]);

  const checkPrices = useCallback(async (only = '') => {
    if (running.current || !importSettings()) return;
    const due = dueOffers(buildWorld(latest.current, ratesNow.current), { force: !!only, only: only === 'all' ? '' : only });
    if (!due.length) return;
    running.current = true; setChecking(true);
    try {
      const fresh = await getRates();
      const { readings, problem } = await readPrices(due, importProduct, e => e instanceof RelayError);
      let result = { items: [] as Data['items'], read: 0, missed: 0, why: [] as string[] };
      if (readings.length) await act(d => { result = applyReadings(d, readings, fresh); return { items: result.items }; });
      if (only !== '' && only !== 'all') { say(problem ? problem.message : result.why[0] ?? 'Prices are up to date'); return; }
      const summary: Summary = { at: new Date().toISOString(), read: result.read, missed: result.missed, problem: problem?.message };
      rememberCheck(summary); setChecked(summary);
      // The daily check is quiet: a lower price shows beside the thing, and Finds mentions it in a banner.
      if (only) say(problem ? problem.message : 'Prices are up to date');
    } finally { running.current = false; setChecking(false); }
  }, [act, getRates, say]);
  useEffect(() => {
    if (!ready || !canRead) return;
    const run = () => { if (!document.hidden && navigator.onLine) void checkPrices(); };
    const first = setTimeout(run, 1500);
    document.addEventListener('visibilitychange', run);
    return () => { clearTimeout(first); document.removeEventListener('visibilitychange', run); };
  }, [ready, canRead, checkPrices]);

  const app: App = {
    data, world, rates, ready, loadError, reload, view, go, openKit, back, sheets, act, say, toast, selected, select, canRead, setCanRead, checking, checked, checkPrices, backup, getRates,
    open: sheet => setSheets([{ ...sheet, n: ++serial.current }]), push: sheet => setSheets(s => [...s, { ...sheet, n: ++serial.current }]), pop: () => setSheets(s => s.slice(0, -1)), close: () => setSheets([]),
    replaceAll: next => show(next),
  };
  return <Context.Provider value={app}>{children}</Context.Provider>;
}
