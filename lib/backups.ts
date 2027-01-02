// When everything was last copied somewhere safe, and copying it to your Google Drive.
// Signing in to Google from a page lasts an hour and then needs a tap, so it can't be
// left to run. Instead a small script in your own Google account takes the file: see
// drive/backup-script.js.
import type { Data } from './model.ts';
import type { Backup } from './store.ts';

const LAST = 'keepsake.lastBackup', KEY = 'keepsake.drive';
export function lastBackupAt() { try { return localStorage.getItem(LAST) || ''; } catch { return ''; } }
export function rememberBackup() { try { localStorage.setItem(LAST, new Date().toISOString()); } catch { /* Only for the reminder. */ } }

export type Drive = {
  url: string;
  /** Keeps this phone's files apart from another's. */
  phone: string;
  /** When it last worked, and what was saved then. */
  at: string; mark: string;
  /** What went wrong, and when it started. Both are empty once it works. */
  problem: string; since: string;
};
export function savedDrive(): Drive | null { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return typeof d?.url === 'string' ? d : null; } catch { return null; } }
export function saveDrive(drive: Drive | null) { try { if (drive) localStorage.setItem(KEY, JSON.stringify(drive)); else localStorage.removeItem(KEY); } catch { /* It works until the app closes. */ } }

/** The script's address, without the account number Google adds if you're signed in to several. */
export function driveUrl(raw: string) {
  let u: URL | undefined; try { u = new URL(raw.trim()); } catch { /* Said below. */ }
  const path = u?.pathname.replace(/\/u\/\d+(?=\/)/, '') ?? '';
  if (u?.protocol !== 'https:' || u.hostname !== 'script.google.com' || !/\/s\/[\w-]+\/exec$/.test(path)) throw new Error('Use the web app’s address from Google. It starts with https://script.google.com and ends in /exec.');
  return `https://script.google.com${path}`;
}

/** Changes whenever anything saved does, as every change moves a revision on. */
export function markOf(data: Data) {
  let hash = 0x811c9dc5;
  for (const c of [...data.items, ...data.projects, ...data.kits].map(r => r.id + r.revision).sort().join()) hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193);
  return (hash >>> 0).toString(36);
}

export async function sendBackup(url: string, phone: string, backup: Backup) {
  let said: { saved?: boolean; error?: string } | null;
  try {
    // Text on its own needs no permission check first, which Google's side wouldn't answer.
    const res = await fetch(`${url}?from=${phone}`, { method: 'POST', body: JSON.stringify(backup), signal: AbortSignal.timeout(60000) });
    said = await res.json().catch(() => null);
  } catch { throw new Error(navigator.onLine ? 'Google Drive didn’t answer. Check that the script’s access is set to Anyone.' : 'You’re offline.'); }
  if (!said?.saved) throw new Error(said?.error ? `The script in your Google account said: ${said.error}` : 'Google answered, but not your script. Check that it’s deployed, with access set to Anyone.');
}
