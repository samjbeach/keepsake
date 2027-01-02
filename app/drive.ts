import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { driveUrl, markOf, rememberBackup, savedDrive, saveDrive, sendBackup, type Drive } from '@/lib/backups';
import type { Data } from '@/lib/model';
import { exportBackup } from '@/lib/store';

/** Long enough to finish a few changes, and how long to leave it after a failure. */
const SOON = 10e3, LATER = 5 * 60e3;

/** Copies everything to Google Drive shortly after it changes, or as you leave. */
export function useDrive(data: Data, ready: boolean) {
  const [drive, setDrive] = useState(savedDrive), now = useRef(drive), [sending, setSending] = useState(false), busy = useRef(false);
  const keep = useCallback((next: Drive | null) => { now.current = next; saveDrive(next); setDrive(next); }, []);

  const send = useCallback(async (to: Drive) => {
    busy.current = true; setSending(true);
    try {
      const backup = await exportBackup(); await sendBackup(to.url, to.phone, backup);
      rememberBackup(); return { ...to, at: backup.exportedAt, mark: markOf(backup), problem: '', since: '' };
    } finally { busy.current = false; setSending(false); }
  }, []);
  /** Backs up now, and remembers how it went. */
  const backUp = useCallback(async () => {
    const to = now.current; if (!to || busy.current) return;
    let next: Drive;
    try { next = await send(to); } catch (e) { next = { ...to, problem: (e as Error).message, since: to.since || new Date().toISOString() }; }
    if (now.current?.url === to.url) keep(next); // Unless it was turned off meanwhile.
  }, [send, keep]);
  /** Only kept if a backup gets through, so a wrong address says so straight away. */
  const connect = useCallback(async (address: string) => keep(await send({ url: driveUrl(address), phone: now.current?.phone ?? crypto.randomUUID().slice(0, 4), at: '', mark: '', problem: '', since: '' })), [send, keep]);

  // An empty list is never sent by itself: it's more likely a phone that hasn't been restored yet.
  const mark = useMemo(() => markOf(data), [data]), due = ready && !!drive && drive.mark !== mark && data.items.length + data.projects.length + data.kits.length > 0, failed = !!drive?.problem;
  useEffect(() => {
    if (!due || sending) return;
    const run = () => { if (navigator.onLine) void backUp(); }, t = setTimeout(run, failed ? LATER : SOON);
    document.addEventListener('visibilitychange', run); addEventListener('online', run);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', run); removeEventListener('online', run); };
  }, [due, mark, sending, failed, backUp]);

  return { drive, sending, backUp, connect, stop: useCallback(() => keep(null), [keep]) };
}
