import { useEffect, useRef, useState } from 'react';
import { Check, Download, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { importSettings, saveImportSettings } from '@/lib/importer';
import { readBackup, restoreBackup } from '@/lib/store';

const LAST_BACKUP = 'keepsake.lastBackup';
export function lastBackupAt() { try { return localStorage.getItem(LAST_BACKUP) || ''; } catch { return ''; } }
export function rememberBackup() { try { localStorage.setItem(LAST_BACKUP, new Date().toISOString()); } catch { /* Optional. */ } }
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const day = (value: string) => new Date(value).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });

type Props = {
  open: boolean; onOpenChange: (open: boolean) => void; products: number; projects: number;
  exporting: boolean; onExport: () => Promise<void>; onRestored: () => void; onImportChange: (enabled: boolean) => void;
};
export function SettingsDialog({ open, onOpenChange, products, projects, exporting, onExport, onRestored, onImportChange }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof readBackup> | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null), [last, setLast] = useState('');
  const [endpoint, setEndpoint] = useState(''), [key, setKey] = useState(''), [relayError, setRelayError] = useState('');
  useEffect(() => {
    if (!open) return;
    setPending(null); setError(''); setRelayError(''); setLast(lastBackupAt());
    const s = importSettings(); setEndpoint(s?.endpoint ?? ''); setKey(s?.key ?? '');
    void navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, [open]);

  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0]; e.target.value = '';
    if (!chosen) return;
    setError('');
    try { setPending(readBackup(await chosen.text())); } catch (err) { setError((err as Error).message); }
  }
  async function restore() {
    if (!pending) return;
    setBusy(true); setError('');
    try {
      await restoreBackup(pending); rememberBackup();
      toast.success(`Restored ${count(pending.items.length, 'product')} and ${count(pending.projects.length, 'project')}.`);
      setPending(null); onRestored(); onOpenChange(false);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  function saveRelay(e: React.FormEvent) {
    e.preventDefault(); setRelayError('');
    try {
      const on = !!endpoint.trim();
      if (on && !key.trim()) throw new Error('Enter the key you set on your relay.');
      saveImportSettings(on ? { endpoint, key } : null); onImportChange(on);
      toast.success(on ? 'Automatic import is on.' : 'Automatic import is off.');
    } catch (err) { setRelayError(err instanceof TypeError ? 'Enter the full relay address, starting with https://.' : (err as Error).message); }
  }

  return <Dialog open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}><DialogContent className="editor-modal settings-modal" showCloseButton={!busy}>
    <DialogTitle>Backup & settings</DialogTitle>
    <DialogDescription>Your wishlist is stored only in this browser on this device. Nothing is uploaded.</DialogDescription>
    <section className="settings-section">
      <h3>Backup</h3>
      <p className="microcopy">{count(products, 'product')} · {count(projects, 'project')} · Last backup: {last ? day(last) : 'never'}. Export a backup now and then, and keep it somewhere safe such as Google Drive. If Chrome’s data for this site is cleared, the backup is the only copy.</p>
      <div className="button-row">
        <button className="btn secondary small" disabled={exporting || busy} onClick={() => void onExport().then(() => setLast(lastBackupAt()))}>{exporting ? <Loader2 size={15} className="spin"/> : <Download size={15}/>}Export backup</button>
        <button className="btn secondary small" disabled={busy} onClick={() => file.current?.click()}><Upload size={15}/>Restore from backup…</button>
        <input ref={file} type="file" hidden onChange={choose}/>
      </div>
      {pending && <div className="import-note restore-confirm" role="alert"><p>{products || projects
        ? <>Replace the <strong>{count(products, 'product')} and {count(projects, 'project')}</strong> on this device with the <strong>{count(pending.items.length, 'product')} and {count(pending.projects.length, 'project')}</strong> in this backup from {day(pending.exportedAt)}? This can’t be undone.</>
        : <>Add the <strong>{count(pending.items.length, 'product')} and {count(pending.projects.length, 'project')}</strong> in this backup from {day(pending.exportedAt)}?</>}</p>
        <div className="button-row"><button className="btn secondary small" disabled={busy} onClick={() => setPending(null)}>Cancel</button><button className={`btn small ${products || projects ? 'destructive' : 'primary'}`} disabled={busy} onClick={() => void restore()}>{busy ? <Loader2 size={15} className="spin"/> : <Check size={15}/>}{products || projects ? 'Replace everything' : 'Restore'}</button></div></div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {persisted === false && <p className="microcopy">Storage isn’t protected yet, so Chrome could clear it if the phone runs very low on space. Installing Keepsake to your home screen normally protects it.</p>}
    </section>
    <section className="settings-section">
      <h3>Automatic import from shop links <span>optional</span></h3>
      <p className="microcopy">Fills in the name, image and price when you paste or share a link. Browsers can’t read other websites directly, so this needs your own free relay. The README explains the five-minute setup. Without it, links still save and you type the details.</p>
      <form className="editor-form" onSubmit={saveRelay}>
        <label htmlFor="relay-url">Relay address</label>
        <input id="relay-url" type="url" inputMode="url" placeholder="https://keepsake-import.you.workers.dev" value={endpoint} onChange={e => setEndpoint(e.target.value)}/>
        <label htmlFor="relay-key">Relay key</label>
        <input id="relay-key" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)}/>
        {relayError && <p className="form-error" role="alert">{relayError}</p>}
        <div className="button-row settings-save"><button className="btn primary small" type="submit"><Check size={15}/>{endpoint.trim() ? 'Save' : 'Turn off'}</button></div>
      </form>
    </section>
  </DialogContent></Dialog>;
}
