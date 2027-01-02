import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { canPick, lastBackupAt, rememberBackup } from '@/lib/backups';
import { ago, count, day } from '@/lib/format';
import { importSettings, saveImportSettings } from '@/lib/importer';
import type { Data } from '@/lib/model';
import { readBackup, restoreBackup } from '@/lib/store';
import { useBackup } from '../backup';
import { useApp } from '../state';

const size = (d: Data) => [count(d.items.length + d.projects.length, 'thing'), d.kits.length && count(d.kits.length, 'kit')].filter(Boolean).join(' and ');

/** Backing up without being asked, to a file you pick once. */
function AutoBackup() {
  const { say, backup: { auto, saving, backUp, choose, stop } } = useApp(), [error, setError] = useState('');
  const pick = async () => { setError(''); try { if (await choose()) say('Backed up. It will keep itself up to date'); } catch (e) { setError((e as Error).message); } };
  return <><div className="shop"><span className="n">Back up by itself<small>{!auto ? 'Choose a place once, like a Google Drive folder. It saves there whenever something changes.' : saving ? 'Saving now' : `${auto.problem ? '' : `To ${auto.name}. `}Last saved ${ago(auto.at)}.`}</small></span>
    {auto?.problem && <button className="sm" disabled={saving} onClick={() => void backUp(true).then(problem => say(problem || 'Backed up'))}>Try again</button>}
    {auto ? <button className="sm" onClick={() => { stop(); say('Automatic backup is off. The file is still there'); }}>Turn off</button> : <button className="sm dk" onClick={() => void pick()}>Choose</button>}</div>
    {(error || auto?.problem) && <p className="err" role="alert">{error || auto!.problem}</p>}</>;
}

export function SettingsSheet() {
  const { data, close, say, replaceAll, canRead, setCanRead, checking, checked, checkPrices, backup: { auto } } = useApp(), backup = useBackup(), file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ReturnType<typeof readBackup> | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [safe, setSafe] = useState<boolean | null>(null);
  const [relay, setRelay] = useState(() => importSettings() ?? { endpoint: '', key: '' }), [relayError, setRelayError] = useState('');
  const any = data.items.length + data.projects.length + data.kits.length > 0, last = lastBackupAt();
  useEffect(() => { void navigator.storage?.persisted?.().then(setSafe, () => setSafe(null)); }, []);

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0]; e.target.value = '';
    if (!chosen) return;
    setError('');
    try { setPending(readBackup(await chosen.text())); } catch (e) { setError((e as Error).message); }
  }
  async function restore() {
    setBusy(true); setError('');
    try { replaceAll(await restoreBackup(pending!)); rememberBackup(); close(); say(`Restored ${size(pending!)}`); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function saveRelay(e: FormEvent) {
    e.preventDefault(); setRelayError('');
    const on = !!relay.endpoint.trim();
    try {
      if (on && !relay.key.trim()) throw new Error('Enter the key you set on your relay.');
      saveImportSettings(on ? relay : null); setCanRead(on);
      say(on ? 'Shop pages will be read for you' : 'Automatic reading is off');
    } catch (e) { setRelayError(e instanceof TypeError ? 'Enter the full relay address, starting with https://.' : (e as Error).message); }
  }
  return <div className="sb"><h2>Settings</h2>
    <h3>Backup</h3>
    <p className="mut">{any ? `${size(data)}${auto ? '' : ', only on this phone'}. ` : ''}{last ? `Last backed up ${ago(last)}.` : 'Never backed up.'}{!auto && ' Keep a copy somewhere safe, like Google Drive.'}</p>
    <div className="inl ev"><button className="sm" disabled={busy} onClick={() => file.current?.click()}>Restore</button><button className="sm dk" disabled={backup.busy || busy} onClick={() => void backup.save()}>Back up now</button><input ref={file} type="file" hidden onChange={choose}/></div>
    {pending && <div role="alert" style={{ padding: '6px 0 10px' }}><p>{any ? <>Replace <b>{size(data)}</b> on this phone with <b>{size(pending)}</b> from {day(pending.exportedAt)}? This can’t be undone.</> : <>Add <b>{size(pending)}</b> from {day(pending.exportedAt)}?</>}</p><div className="inl ev"><button className="sm" disabled={busy} onClick={() => setPending(null)}>Cancel</button><button className="sm dk" disabled={busy} onClick={() => void restore()}>{any ? 'Replace everything' : 'Restore'}</button></div></div>}
    {error && <p className="err" role="alert">{error}</p>}
    {(auto || canPick()) && <AutoBackup/>}
    {safe === false && <p className="mut" style={{ paddingTop: 6 }}>Chrome could clear this list if the phone runs very low on space. Adding Keepsake to your home screen normally prevents that.</p>}

    <div className="sec"><h3>Read shop pages for me</h3></div>
    <p className="mut">Fills in the name, photo and price from a link, and checks prices again once a day when you open Keepsake. It needs your own free relay. <a href="https://github.com/samjbeach/keepsake#automatic-import" target="_blank" rel="noopener noreferrer">How to set one up</a></p>
    {canRead && <div className="shop" style={{ marginTop: 6 }}><span className="n">Prices<small>{checking ? 'Checking now' : !checked ? 'Not checked yet' : checked.problem ? checked.problem : `Checked ${ago(checked.at)}${checked.missed ? `. ${count(checked.missed, 'shop')} couldn’t be read` : ''}`}</small></span><button className="sm" disabled={checking} onClick={() => void checkPrices('all')}>Check now</button></div>}
    <form onSubmit={saveRelay}>
      <label className="lb" htmlFor="relay">Relay address</label><input className="fd" id="relay" type="url" inputMode="url" autoComplete="off" placeholder="https://keepsake-import.you.workers.dev" value={relay.endpoint} onChange={e => setRelay({ ...relay, endpoint: e.target.value })}/>
      <label className="lb" htmlFor="relay-key">Key</label><input className="fd" id="relay-key" type="password" autoComplete="off" value={relay.key} onChange={e => setRelay({ ...relay, key: e.target.value })}/>
      {relayError && <p className="err" role="alert">{relayError}</p>}
      <div className="inl ev" style={{ paddingTop: 14 }}><button className="sm dk" disabled={!relay.endpoint.trim() && !canRead}>{relay.endpoint.trim() || !canRead ? 'Save' : 'Turn off'}</button></div>
    </form>
  </div>;
}
