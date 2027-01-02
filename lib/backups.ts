// When everything was last copied somewhere safe, and the file it's copied to by itself.
// You pick that file once, in Android's own file picker, which can reach Google Drive.
// The browser remembers it, and it's rewritten whenever something changes.
import type { Data } from './model.ts';

const LAST = 'keepsake.lastBackup', KEY = 'keepsake.autoBackup';
export function lastBackupAt() { try { return localStorage.getItem(LAST) || ''; } catch { return ''; } }
export function rememberBackup() { try { localStorage.setItem(LAST, new Date().toISOString()); } catch { /* Only for the reminder. */ } }

export type Auto = {
  /** The file's name. */
  name: string;
  /** When it last worked, and what was saved then. */
  at: string; mark: string;
  /** What went wrong, and when it started. Both are empty once it works. */
  problem: string; since: string;
};
export function savedAuto(): Auto | null { try { const a = JSON.parse(localStorage.getItem(KEY) || 'null'); return typeof a?.name === 'string' ? a : null; } catch { return null; } }
export function saveAuto(auto: Auto | null) { try { if (auto) localStorage.setItem(KEY, JSON.stringify(auto)); else localStorage.removeItem(KEY); } catch { /* It works until the app closes. */ } }

/** Changes whenever anything saved does, as every change moves a revision on. */
export function markOf(data: Data) {
  let hash = 0x811c9dc5;
  for (const c of [...data.items, ...data.projects, ...data.kits].map(r => r.id + r.revision).sort().join()) hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193);
  return (hash >>> 0).toString(36);
}

// TypeScript doesn't know these yet. Chrome on Android has had them since version 132.
type Mode = { mode: 'readwrite' };
type File = FileSystemFileHandle & { queryPermission(o: Mode): Promise<PermissionState>; requestPermission(o: Mode): Promise<PermissionState> };
type Picker = { showSaveFilePicker?: (o: object) => Promise<File> };
export const canPick = () => 'showSaveFilePicker' in window;
/** Asks where to keep it. Undefined if you back out. */
export const pickFile = () => (window as Picker).showSaveFilePicker!({ suggestedName: 'keepsake-backup.json', types: [{ description: 'Keepsake backup', accept: { 'application/json': ['.json'] } }] }).catch(e => { if (e?.name !== 'AbortError') throw e; });

/** Chrome can want your OK again after the app has been closed, and only asks just after a tap. */
export const mayWrite = async (file: File, ask: boolean) => await file.queryPermission({ mode: 'readwrite' }) === 'granted' || (ask && await file.requestPermission({ mode: 'readwrite' }) === 'granted');
/** Replaces what's in the file, then reads it back to be sure it's whole. */
export async function writeFile(file: File, text: string) {
  const body = new Blob([text], { type: 'application/json' }), out = await file.createWritable();
  await out.write(body); await out.close();
  if ((await file.getFile()).size !== body.size) throw new Error('Only part of the backup was saved.');
}

// The browser's handle on the file can only be kept in a database. It has its own, so your list's is left alone.
const files = async <T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await new Promise<IDBDatabase>((done, fail) => { const r = indexedDB.open('keepsake-backup', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files'); }; r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
  try { return await new Promise<T>((done, fail) => { const t = db.transaction('files', mode), r = run(t.objectStore('files')); t.oncomplete = () => done(r.result); t.onabort = () => fail(t.error); }); } finally { db.close(); }
};
export const savedFile = () => files<File | undefined>('readonly', s => s.get('auto'));
export const keepFile = (file: File) => files('readwrite', s => s.put(file, 'auto'));
export const forgetFile = () => files('readwrite', s => s.delete('auto'));
