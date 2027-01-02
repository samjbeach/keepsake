import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { forgetFile, keepFile, markOf, mayWrite, pickFile, rememberBackup, saveAuto, savedAuto, savedFile, writeFile, type Auto } from '@/lib/backups';
import type { Data } from '@/lib/model';
import { exportBackup } from '@/lib/store';

/** Long enough to finish a few changes, and how long to leave it after a failure. */
const SOON = 5e3, LATER = 5 * 60e3;
const ASK = 'Chrome needs your OK to save there again.';
/** Chrome's own messages are for developers. */
const explain = (e: unknown, name: string) => !(e instanceof DOMException) ? (e as Error).message : e.name === 'NotFoundError' ? `${name} isn’t there any more. Turn this off, then choose a place again.` : `${name} couldn’t be saved.`;
const save = async (file: NonNullable<Awaited<ReturnType<typeof savedFile>>>): Promise<Auto> => {
  const backup = await exportBackup(); await writeFile(file, JSON.stringify(backup)); rememberBackup();
  return { name: file.name, at: backup.exportedAt, mark: markOf(backup), problem: '', since: '' };
};

/** Rewrites the file you picked shortly after anything changes, or as you leave. */
export function useAutoBackup(data: Data, ready: boolean) {
  const [auto, setAuto] = useState(savedAuto), now = useRef(auto), [saving, setSaving] = useState(false), busy = useRef(false), refused = useRef(false);
  const keep = useCallback((next: Auto | null) => { now.current = next; saveAuto(next); setAuto(next); }, []);

  /** Backs up now, and says what went wrong, if anything. Only ask for permission from a tap. */
  const backUp = useCallback(async (ask = false) => {
    const to = now.current; if (!to || busy.current) return '';
    busy.current = true; setSaving(true); let next: Auto;
    try {
      const file = await savedFile();
      if (!file) throw new DOMException('', 'NotFoundError');
      if (!await mayWrite(file, ask)) throw new Error(ASK);
      next = await save(file);
    } catch (e) { next = { ...to, problem: explain(e, to.name), since: to.since || new Date().toISOString() }; }
    busy.current = false; setSaving(false);
    if (now.current === to) keep(next); // Unless it was turned off or moved meanwhile.
    return next.problem;
  }, [keep]);

  /** Picks the file and saves to it. It's only kept if that works. False if you back out. */
  const choose = useCallback(async () => {
    const file = await pickFile(); if (!file) return false;
    let next: Auto; try { next = await save(file); } catch (e) { throw new Error(explain(e, file.name)); }
    await keepFile(file); refused.current = false; keep(next); return true;
  }, [keep]);
  const stop = useCallback(() => { keep(null); void forgetFile().catch(() => {}); }, [keep]);

  /** Call this when a tap has changed something, as that's the only time Chrome will ask. Saying no is respected until the app is next opened. */
  const ask = useCallback(async () => {
    if (!now.current || refused.current || !navigator.userActivation?.isActive) return;
    try {
      const file = await savedFile(); if (!file) return;
      if (!await mayWrite(file, true)) refused.current = true; else if (now.current?.problem) void backUp();
    } catch { /* The backup itself says what's wrong. */ }
  }, [backUp]);

  // An empty list is never saved by itself: it's more likely a phone that hasn't been restored yet.
  const mark = useMemo(() => markOf(data), [data]), due = ready && !!auto && auto.mark !== mark && data.items.length + data.projects.length + data.kits.length > 0, failed = !!auto?.problem;
  useEffect(() => {
    if (!due || saving) return;
    const run = () => void backUp(), t = setTimeout(run, failed ? LATER : SOON);
    document.addEventListener('visibilitychange', run);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', run); };
  }, [due, mark, saving, failed, backUp]);

  // One bad day is let go. Waiting for your OK is let go for longer, as it may only be prices that have changed.
  const stopped = !!auto?.since && Date.now() - Date.parse(auto.since) > (auto.problem === ASK ? 7 : 2) * 864e5;
  return { auto, saving, stopped, backUp, choose, stop, ask };
}
