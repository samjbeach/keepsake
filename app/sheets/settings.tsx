import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { lastBackupAt, rememberBackup } from '@/lib/backups';
import { ago, count, day } from '@/lib/format';
import { importSettings, saveImportSettings } from '@/lib/importer';
import type { Data } from '@/lib/model';
import { readBackup, restoreBackup } from '@/lib/store';
import { useBackup } from '../backup';
import { useApp } from '../state';

const size = (d: Data) => [count(d.items.length + d.projects.length, 'thing'), d.kits.length && count(d.kits.length, 'kit')].filter(Boolean).join(' and ');

/** Backing up without being asked, through a script in your own Google account. */
function DriveBackup() {
  const { say, drive: { drive, sending, backUp, connect, stop } } = useApp(), [address, setAddress] = useState(drive?.url ?? ''), [error, setError] = useState(''), on = !!drive && address.trim() === drive.url;
  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    if (on || !address.trim()) { stop(); setAddress(''); say('Google Drive backups are off. The ones in your Drive stay there'); return; }
    try { await connect(address); say('Backed up to Google Drive'); } catch (e) { setError((e as Error).message); }
  }
  return <><div className="sec"><h3>Back up to Google Drive</h3></div>
    <p className="mut">Saves a copy to your own Drive soon after anything changes, and keeps one from each of the last 30 days you used it. It needs a small script in your Google account, which takes about five minutes to set up. <a href="https://github.com/samjbeach/keepsake#back-up-to-google-drive" target="_blank" rel="noopener noreferrer">How to set it up</a></p>
    {drive && <div className="shop" style={{ marginTop: 6 }}><span className="n">Google Drive<small>{sending ? 'Backing up now' : drive.problem ? `${drive.problem} Last backed up ${ago(drive.at)}.` : `Backed up ${ago(drive.at)}`}</small></span><button className="sm" disabled={sending} onClick={() => void backUp()}>Back up</button></div>}
    <form onSubmit={e => void save(e)}><label className="lb" htmlFor="drive">Script address</label><input className="fd" id="drive" type="url" inputMode="url" autoComplete="off" placeholder="https://script.google.com/…/exec" value={address} onChange={e => { setAddress(e.target.value); setError(''); }}/>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="inl ev" style={{ paddingTop: 14 }}><button className={`sm ${on ? '' : 'dk'}`} disabled={sending || (!drive && !address.trim())}>{on || (drive && !address.trim()) ? 'Turn off' : sending ? 'Trying it' : 'Turn on'}</button></div>
    </form></>;
}

export function SettingsSheet() {
  const { data, close, say, replaceAll, canRead, setCanRead, checking, checked, checkPrices, drive: { drive } } = useApp(), backup = useBackup(), file = useRef<HTMLInputElement>(null);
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
    <p className="mut">{any ? `${size(data)}${drive ? '' : ', only on this phone'}. ` : ''}{last ? `Last backed up ${ago(last)}.` : 'Never backed up.'}{drive ? ' Restore can open a backup straight from Google Drive.' : ' Keep a copy somewhere safe, or have it done for you below.'}</p>
    <div className="inl ev"><button className="sm" disabled={busy} onClick={() => file.current?.click()}>Restore</button><button className="sm dk" disabled={backup.busy || busy} onClick={() => void backup.save()}>Back up now</button><input ref={file} type="file" hidden onChange={choose}/></div>
    {pending && <div role="alert" style={{ padding: '6px 0 10px' }}><p>{any ? <>Replace <b>{size(data)}</b> on this phone with <b>{size(pending)}</b> from {day(pending.exportedAt)}? This can’t be undone.</> : <>Add <b>{size(pending)}</b> from {day(pending.exportedAt)}?</>}</p><div className="inl ev"><button className="sm" disabled={busy} onClick={() => setPending(null)}>Cancel</button><button className="sm dk" disabled={busy} onClick={() => void restore()}>{any ? 'Replace everything' : 'Restore'}</button></div></div>}
    {error && <p className="err" role="alert">{error}</p>}
    {safe === false && <p className="mut" style={{ paddingTop: 6 }}>Chrome could clear this list if the phone runs very low on space. Adding Keepsake to your home screen normally prevents that.</p>}

    <DriveBackup/>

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
