// On-device storage. Every change is a batch: it is checked, saved in one transaction
// (all of it or none of it), and handed back with the batch that undoes it.
// Revisions stop two open windows from silently overwriting each other.
import { itemSchema, kitSchema, projectSchema, webUrl, type Data, type Item, type Kit, type Project } from './model.ts';

type Kind = keyof Data;
type Row = Item | Project | Kit;
export type Batch = Partial<Data> & { remove?: { kind: Kind; id: string; revision: number }[] };
export type Backup = Data & { format: 'keepsake'; version: 2; exportedAt: string };

const DB_NAME = 'keepsake-wishlist', KINDS: Kind[] = ['items', 'projects', 'kits'];
const schemas = { items: itemSchema, projects: projectSchema, kits: kitSchema };
const channel = typeof BroadcastChannel === 'undefined' || typeof document === 'undefined' ? null : new BroadcastChannel('keepsake-changes');
let opening: Promise<IDBDatabase> | undefined;

function open() {
  return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    // Version 2 added kits. Items and projects saved by version 1 stay exactly as they
    // are; fields they don't have yet are filled in as they are read.
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => { for (const kind of KINDS) if (!request.result.objectStoreNames.contains(kind)) request.result.createObjectStore(kind, { keyPath: 'id' }); };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => { opening = undefined; reject(request.error); };
    request.onblocked = () => { opening = undefined; reject(new UserError('Close Keepsake’s other windows, then open it again.')); };
  });
}

const ask = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

type Stores = Record<Kind, IDBObjectStore>;
// Only await IndexedDB requests inside fn, or the transaction commits early.
// Any thrown error rolls back every change.
async function transaction<T>(mode: IDBTransactionMode, fn: (s: Stores) => Promise<T>): Promise<T> {
  let db: IDBDatabase;
  try { db = await open(); } catch (e) { throw friendly(e); }
  const tx = db.transaction(KINDS, mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Change cancelled.'));
  });
  try {
    const result = await fn({ items: tx.objectStore('items'), projects: tx.objectStore('projects'), kits: tx.objectStore('kits') });
    await done;
    if (mode === 'readwrite') channel?.postMessage('changed');
    return result;
  } catch (e) {
    try { tx.abort(); } catch { /* Already finished. */ }
    await done.catch(() => {});
    throw friendly(e);
  }
}

class UserError extends Error {}
function friendly(e: unknown) {
  if (e instanceof UserError) return e;
  console.error('Keepsake storage', e);
  if ((e as DOMException)?.name === 'QuotaExceededError') return new Error('This phone is out of storage space for Keepsake. Free up space, then try again.');
  return new Error('Could not use this phone’s storage. Your entries are still here; please try again.');
}
const fail = (message: string): never => { throw new UserError(message); };

/** Tell this window when another one changes something. */
export function onExternalChange(listener: () => void) {
  if (!channel) return () => {};
  const handler = () => listener();
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}

// Records from version 1 lack the newer fields.
const filled = {
  items: (i: Item): Item => ({ ...i, tags: i.tags ?? [], projectId: i.projectId ?? null, passedWhy: i.passedWhy ?? '', links: i.links ?? [], pinned: i.pinned ?? false, art: i.art ?? '', tint: i.tint ?? '' }),
  projects: (p: Project): Project => ({ ...p, notes: p.notes ?? '', tags: p.tags ?? [], shortlist: p.shortlist ?? false, passedWhy: p.passedWhy ?? '', links: p.links ?? [], pinned: p.pinned ?? false, art: p.art ?? '', tint: p.tint ?? '' }),
  kits: (k: Kit): Kit => k,
};
const newestFirst = (a: Row, b: Row) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
async function readAll(s: Stores): Promise<Data> {
  const items = await ask(s.items.getAll()) as Item[], projects = await ask(s.projects.getAll()) as Project[], kits = await ask(s.kits.getAll()) as Kit[];
  return { items: items.map(filled.items).sort(newestFirst), projects: projects.map(filled.projects).sort(newestFirst), kits: kits.map(filled.kits).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) };
}
export const loadAll = () => transaction('readonly', readAll);

const primaryUrl = (item: { offers: { url: string }[] }) => item.offers.find(o => o.url)?.url ?? null;

/** Saves a batch and returns everything as it now stands, plus the batch that puts it back. */
export async function commit(batch: Batch): Promise<{ data: Data; undo: Batch }> {
  const puts: { kind: Kind; row: Row }[] = [];
  for (const kind of KINDS) for (const raw of batch[kind] ?? []) {
    const parsed = schemas[kind].safeParse(raw);
    if (!parsed.success) fail(parsed.error.issues[0].message);
    const row = { ...parsed.data!, revision: raw.revision, createdAt: raw.createdAt } as Row;
    if (kind === 'items') (row as Item).offers = (row as Item).offers.map(o => ({ ...o, url: o.url ? webUrl(o.url) : '' }));
    puts.push({ kind, row });
  }
  return transaction('readwrite', async s => {
    const start = await readAll(s);
    const now = { items: new Map(start.items.map(r => [r.id, r])), projects: new Map(start.projects.map(r => [r.id, r])), kits: new Map(start.kits.map(r => [r.id, r])) } as Record<Kind, Map<string, Row>>;
    const before = new Map<string, { kind: Kind; row?: Row }>();
    const write = (kind: Kind, id: string, row?: Row) => {
      const old = now[kind].get(id);
      if (!before.has(id)) before.set(id, { kind, row: old });
      if (row) now[kind].set(id, { ...row, revision: (old?.revision ?? 0) + 1 }); else now[kind].delete(id);
    };
    const check = (kind: Kind, id: string, revision: number) => {
      if ((now[kind].get(id)?.revision ?? 0) !== revision) fail('That changed in another window. Try again.');
    };
    for (const { kind, row } of puts) check(kind, row.id, row.revision);
    for (const { kind, id, revision } of batch.remove ?? []) check(kind, id, revision);
    for (const { kind, row } of puts) write(kind, row.id, row);
    for (const { kind, id } of batch.remove ?? []) {
      write(kind, id);
      if (kind === 'kits') continue;
      for (const kit of [...now.kits.values()] as Kit[]) if (kit.lines.includes(id)) write('kits', kit.id, { ...kit, lines: kit.lines.filter(l => l !== id) });
      // A removed project's options are kept as finds of their own.
      if (kind === 'projects') { for (const item of [...now.items.values()] as Item[]) if (item.projectId === id) write('items', item.id, { ...item, projectId: null }); }
      else for (const project of [...now.projects.values()] as Project[]) if (project.chosenId === id) write('projects', project.id, { ...project, chosenId: null });
    }
    const items = [...now.items.values()] as Item[];
    for (const { kind, row } of puts) {
      if (kind === 'items') {
        const item = row as Item, primary = primaryUrl(item);
        if (item.projectId && !now.projects.has(item.projectId)) fail('That shortlist no longer exists.');
        if (primary && items.some(other => other.id !== item.id && primaryUrl(other) === primary)) fail('That link is already saved. Search for it to update it.');
      }
      if (kind === 'kits' && (row as Kit).lines.some(id => !now.items.has(id) && !now.projects.has(id))) fail('Something in that kit no longer exists. Try again.');
    }
    const undo: Batch = { items: [], projects: [], kits: [], remove: [] };
    for (const [id, { kind, row: old }] of before) {
      const row = now[kind].get(id);
      if (row) await ask(s[kind].put(row)); else await ask(s[kind].delete(id));
      if (old) (undo[kind] as Row[]).push({ ...old, revision: row?.revision ?? 0 }); else if (row) undo.remove!.push({ kind, id, revision: row.revision });
    }
    return { data: await readAll(s), undo };
  });
}

export async function exportBackup(): Promise<Backup> {
  return { format: 'keepsake', version: 2, exportedAt: new Date().toISOString(), ...await loadAll() };
}

/** Checks a backup from this or the first version of Keepsake without saving anything. */
export function readBackup(text: string): Data & { exportedAt: string } {
  let data: any;
  try { data = JSON.parse(text); } catch { fail('That file is not a Keepsake backup (it isn’t valid JSON).'); }
  if (data?.format !== 'keepsake' || !Array.isArray(data.items) || !Array.isArray(data.projects)) fail('That file is not a Keepsake backup.');
  if (![1, 2].includes(data.version)) fail('That backup is from a newer Keepsake. Update the app, then try again.');
  const exportedAt: string = typeof data.exportedAt === 'string' && !isNaN(Date.parse(data.exportedAt)) ? data.exportedAt : new Date().toISOString();
  const ids = new Set<string>(), urls = new Set<string>();
  const read = <T extends Row>(kind: Kind, label: string, rows: any[]) => rows.map(raw => {
    const parsed = schemas[kind].safeParse(raw);
    if (!parsed.success) fail(`“${String(raw?.name ?? label).slice(0, 60)}” in the backup is invalid: ${parsed.error.issues[0].message}`);
    const row = { ...parsed.data!, revision: Number.isSafeInteger(raw.revision) && raw.revision > 0 ? raw.revision : 1, createdAt: typeof raw.createdAt === 'string' && !isNaN(Date.parse(raw.createdAt)) ? new Date(raw.createdAt).toISOString() : exportedAt } as T;
    if (ids.has(row.id)) fail(`The backup lists “${row.name}” twice.`);
    ids.add(row.id);
    return row;
  });
  const projects = read<Project>('projects', 'A shortlist', data.projects), projectIds = new Set(projects.map(p => p.id));
  const items = read<Item>('items', 'A product', data.items).map(item => {
    if (item.projectId && !projectIds.has(item.projectId)) fail(`Missing project for ${item.name}.`);
    const offers = item.offers.map(o => ({ ...o, url: o.url ? webUrl(o.url) : '' })), primary = primaryUrl({ offers });
    if (primary && urls.has(primary)) fail(`Two products in the backup share the link ${primary}.`);
    if (primary) urls.add(primary);
    return { ...item, offers };
  });
  const things = new Set(ids), kits = read<Kit>('kits', 'A kit', data.version === 2 && Array.isArray(data.kits) ? data.kits : []).map(kit => ({ ...kit, lines: kit.lines.filter(id => things.has(id)) }));
  return { exportedAt, items, projects, kits };
}

/** Replaces everything on this device with a checked backup, all or nothing. */
export const restoreBackup = (backup: Data) => transaction('readwrite', async s => {
  for (const kind of KINDS) {
    await ask(s[kind].clear());
    for (const row of backup[kind]) await ask(s[kind].put(row));
  }
  return readAll(s);
});
