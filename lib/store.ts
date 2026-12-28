// On-device storage for Keepsake. This replaces the old Node/SQLite API with the
// same rules: validated records, revision checks (so two open tabs can't silently
// overwrite each other), one product per primary shop URL, and atomic changes.
import { itemSchema, projectSchema, webUrl, type Item, type Project } from './model';

type Stored<T> = T & { revision: number; createdAt: string };
type Stores = { items: IDBObjectStore; projects: IDBObjectStore };
export type Backup = { format: 'keepsake'; version: 1; exportedAt: string; projects: Stored<Project>[]; items: Stored<Item>[] };

const DB_NAME = 'keepsake-wishlist';
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('keepsake-changes') : null;
let opening: Promise<IDBDatabase> | undefined;

function open() {
  return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('items', { keyPath: 'id' });
      request.result.createObjectStore('projects', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => { opening = undefined; reject(request.error); };
    request.onblocked = () => reject(new Error('Close other Keepsake tabs, then reload.'));
  });
}

const ask = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Runs fn in one transaction. Only await IndexedDB requests inside fn, or the
// transaction commits early. Any thrown error rolls back every change.
async function transaction<T>(mode: IDBTransactionMode, fn: (s: Stores) => Promise<T>): Promise<T> {
  let db: IDBDatabase;
  try { db = await open(); } catch (e) { throw friendly(e); }
  const tx = db.transaction(['items', 'projects'], mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Change cancelled.'));
  });
  try {
    const result = await fn({ items: tx.objectStore('items'), projects: tx.objectStore('projects') });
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
  const name = (e as DOMException)?.name;
  console.error('Keepsake storage', e);
  if (name === 'QuotaExceededError') return new Error('This device is out of storage space for Keepsake. Free up space, then try again.');
  return new Error('Could not use this device’s storage. Your entries are still here; please try again.');
}
const fail = (message: string): never => { throw new UserError(message); };

const primaryUrl = (item: { offers: { url: string }[] }) => item.offers.find(o => o.url)?.url ?? null;
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/** Tell this tab when another tab or the installed app changes the wishlist. */
export function onExternalChange(listener: () => void) {
  if (!channel) return () => {};
  const handler = () => listener();
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}

export async function loadAll() {
  return transaction('readonly', async s => {
    const items = await ask(s.items.getAll()) as Stored<Item>[];
    const projects = await ask(s.projects.getAll()) as Stored<Project>[];
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    projects.sort(byName);
    return { items: items.map(i => ({ ...i, tags: i.tags ?? [], projectId: i.projectId ?? null, pinned: i.pinned ?? false })) as Item[], projects: projects as Project[] };
  });
}

export async function saveItem(input: unknown, revision?: number): Promise<Item> {
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) fail(parsed.error.issues[0].message);
  const item = parsed.data!;
  item.offers = item.offers.map(o => ({ ...o, url: o.url ? webUrl(o.url) : '' }));
  const primary = primaryUrl(item);
  return transaction('readwrite', async s => {
    const existing = await ask(s.items.get(item.id)) as Stored<Item> | undefined;
    if (!revision && existing) return existing; // Repeated create: keep the saved copy.
    if (revision && (!existing || existing.revision !== revision)) fail('This product changed in another tab. Close the editor and reload before trying again.');
    if (item.projectId && !await ask(s.projects.get(item.projectId))) fail('That project no longer exists. Reload and choose another project.');
    if (primary) {
      const all = await ask(s.items.getAll()) as Stored<Item>[];
      if (all.some(other => other.id !== item.id && primaryUrl(other) === primary)) fail('This product URL is already in your wishlist. Open the saved product to update it.');
    }
    const saved: Stored<Item> = { ...item, revision: (revision ?? 0) + 1, createdAt: existing?.createdAt ?? new Date().toISOString() };
    await ask(s.items.put(saved));
    return saved;
  });
}

export async function deleteItem(id: string, revision: number) {
  await transaction('readwrite', async s => {
    const existing = await ask(s.items.get(id)) as Stored<Item> | undefined;
    if (!existing || existing.revision !== revision) fail('This item has changed. Reload before removing it.');
    await ask(s.items.delete(id));
  });
}

export async function moveItems(selection: { id: string; revision?: number }[], projectId: string | null): Promise<Item[]> {
  if (!selection.length || selection.length > 200 || new Set(selection.map(i => i.id)).size !== selection.length) fail('Select between 1 and 200 products to move.');
  return transaction('readwrite', async s => {
    if (projectId && !await ask(s.projects.get(projectId))) fail('That project no longer exists. Reload and choose another project.');
    const moved: Stored<Item>[] = [];
    for (const { id, revision } of selection) {
      const existing = await ask(s.items.get(id)) as Stored<Item> | undefined;
      if (!existing || existing.revision !== revision) fail('A selected product or project changed. Nothing was moved. Reload and try again.');
      moved.push({ ...existing!, projectId, revision: existing!.revision + 1 });
    }
    for (const item of moved) await ask(s.items.put(item));
    return moved;
  });
}

export async function saveProject(input: unknown, revision?: number): Promise<Project> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) fail(parsed.error.issues[0].message);
  const project = parsed.data!;
  return transaction('readwrite', async s => {
    const existing = await ask(s.projects.get(project.id)) as Stored<Project> | undefined;
    if (!revision && existing) return existing;
    if (revision && (!existing || existing.revision !== revision)) fail('This project changed. Reload and try again.');
    const saved: Stored<Project> = { ...project, revision: (revision ?? 0) + 1, createdAt: existing?.createdAt ?? new Date().toISOString() };
    await ask(s.projects.put(saved));
    return saved;
  });
}

/** Removes a project. Its products are kept and move to Saved for later. */
export async function deleteProject(id: string, revision: number) {
  await transaction('readwrite', async s => {
    const existing = await ask(s.projects.get(id)) as Stored<Project> | undefined;
    if (!existing || existing.revision !== revision) fail('This project changed. Reload before removing it.');
    const items = await ask(s.items.getAll()) as Stored<Item>[];
    for (const item of items) if (item.projectId === id) await ask(s.items.put({ ...item, projectId: null, revision: item.revision + 1 }));
    await ask(s.projects.delete(id));
  });
}

export async function exportBackup(): Promise<Backup> {
  const { items, projects } = await loadAll();
  return { format: 'keepsake', version: 1, exportedAt: new Date().toISOString(), projects: projects as Stored<Project>[], items: items as Stored<Item>[] };
}

/** Checks a Keepsake v1 backup without saving anything. */
export function readBackup(text: string) {
  let data: any;
  try { data = JSON.parse(text); } catch { fail('That file is not a Keepsake backup (it isn’t valid JSON).'); }
  if (data?.format !== 'keepsake' || data.version !== 1 || !Array.isArray(data.items) || !Array.isArray(data.projects)) fail('Expected a Keepsake v1 JSON backup.');
  const fallback = typeof data.exportedAt === 'string' && !isNaN(Date.parse(data.exportedAt)) ? data.exportedAt : new Date().toISOString();
  const revision = (r: any) => Number.isSafeInteger(r?.revision) && r.revision > 0 ? r.revision : 1;
  const created = (r: any) => typeof r?.createdAt === 'string' && !isNaN(Date.parse(r.createdAt)) ? new Date(r.createdAt).toISOString() : fallback;
  const projects: Stored<Project>[] = [], items: Stored<Item>[] = [], ids = new Set<string>(), urls = new Set<string>();
  for (const raw of data.projects) {
    const p = projectSchema.safeParse(raw);
    if (!p.success) fail(`A project in the backup is invalid: ${p.error.issues[0].message}`);
    if (ids.has(p.data!.id)) fail('The backup lists the same project twice.');
    ids.add(p.data!.id);
    projects.push({ ...p.data!, revision: revision(raw), createdAt: created(raw) });
  }
  const itemIds = new Set<string>();
  for (const raw of data.items) {
    const i = itemSchema.safeParse(raw);
    if (!i.success) fail(`“${String(raw?.name ?? 'A product').slice(0, 60)}” in the backup is invalid: ${i.error.issues[0].message}`);
    const item = i.data!;
    item.offers = item.offers.map(o => ({ ...o, url: o.url ? webUrl(o.url) : '' }));
    if (item.projectId && !ids.has(item.projectId)) fail(`Missing project for ${item.name}.`);
    if (itemIds.has(item.id)) fail('The backup lists the same product twice.');
    const primary = primaryUrl(item);
    if (primary && urls.has(primary)) fail(`Two products in the backup share the link ${primary}.`);
    itemIds.add(item.id); if (primary) urls.add(primary);
    items.push({ ...item, revision: revision(raw), createdAt: created(raw) });
  }
  return { exportedAt: fallback as string, projects, items };
}

/** Replaces everything on this device with a checked backup, all or nothing. */
export async function restoreBackup(backup: ReturnType<typeof readBackup>) {
  await transaction('readwrite', async s => {
    await ask(s.items.clear());
    await ask(s.projects.clear());
    for (const p of backup.projects) await ask(s.projects.put(p));
    for (const i of backup.items) await ask(s.items.put(i));
  });
}
