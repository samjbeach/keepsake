import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Settings, Bookmark, Plus, Link2, LockKeyhole, Loader2, Pencil, Trash2, ExternalLink, RefreshCw, Clock3, Store, Folder, Check } from 'lucide-react';
import { ProductImage } from '@/components/product-image';
import { PinButton } from '@/components/pin-button';
import { ProductEditor, blank, type Draft } from '@/components/product-editor';
import { WishlistCollection } from '@/components/wishlist-collection';
import { SettingsDialog, count, lastBackupAt, rememberBackup } from '@/components/settings-dialog';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { parseTags } from '@/lib/collection';
import { aud, bestPrice, pointAud, type Rates } from '@/lib/pricing';
import { type Item, type Offer, type Point, type Project, latest, money, webUrl } from '@/lib/model';
import * as store from '@/lib/store';
import { loadRates as fetchRates } from '@/lib/rates';
import { importProduct, importSettings } from '@/lib/importer';

const date = (value: string) => new Date(value).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
// Android's share sheet opens ./?title=…&text=…&url=… (see share_target in the
// manifest). Read it once, then tidy the address bar.
const initialShare = (() => {
  const q = new URLSearchParams(location.search);
  if (!['url', 'text', 'title'].some(k => q.has(k))) return null;
  history.replaceState(null, '', location.pathname);
  const text = q.get('text') ?? '', url = (q.get('url') || text.match(/https?:\/\/\S+/)?.[0] || '').trim();
  return { url, title: (q.get('title') || text.replace(url, '')).trim().slice(0, 200) };
})();
const BACKUP_NUDGE_DAYS = 30;
export default function Home() {
  const pendingPins = useRef(new Set<string>());
  const [pinning, setPinning] = useState<string[]>([]);
  const [items, setItems] = useState<Item[]>([]), [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true), [refreshing, setRefreshing] = useState(false), [loadError, setLoadError] = useState('');
  const [rates, setRates] = useState<Rates>({}), [ratesError, setRatesError] = useState('');
  const [url, setUrl] = useState(''), [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null), [error, setError] = useState(''), [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false), [importing, setImporting] = useState(false);
  const [removing, setRemoving] = useState<{ item: Item; offer?: Offer } | null>(null), [deleteError, setDeleteError] = useState('');
  const [projectDraft, setProjectDraft] = useState<{ id: string; name: string; revision?: number } | null>(null);
  const [projectError, setProjectError] = useState(''), [projectBusy, setProjectBusy] = useState(false), [confirmProjectRemoval, setConfirmProjectRemoval] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true); setLoadError('');
    try { const data = await store.loadAll(); setItems(data.items); setProjects(data.projects); }
    catch (e) { setLoadError((e as Error).message); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  const loadRates = useCallback(async () => {
    try { const data = await fetchRates(); setRates(data); setRatesError(''); return data; }
    catch (e) { setRatesError((e as Error).message); return null; }
  }, []);
  useEffect(() => { void load(); void loadRates(); }, [load, loadRates]);
  useEffect(() => store.onExternalChange(() => void load()), [load]);
  const [settingsOpen, setSettingsOpen] = useState(false), [canImport, setCanImport] = useState(() => !!importSettings());
  const [lastBackup, setLastBackup] = useState(lastBackupAt);
  const item = items.find(i => i.id === selected);
  const merge = (updated: Item) => setItems(old => old.some(i => i.id === updated.id) ? old.map(i => i.id === updated.id ? updated : i) : [updated, ...old]);
  function start(values?: Partial<Draft>) { setDraft({ ...blank(), ...values }); setError(''); setHint(''); }
  function editProduct(i: Item) { start({ mode: 'product', itemId: i.id, revision: i.revision, name: i.name, image: i.image, notes: i.notes, tags: (i.tags ?? []).join(', '), projectId: i.projectId ?? null }); }
  function openProject(project?: Project) { setProjectDraft(project ? { ...project } : { id: crypto.randomUUID(), name: '' }); setProjectError(''); setConfirmProjectRemoval(false); }
  async function importInto(d: Draft) {
    setDraft(d); setError(''); setHint(''); setImporting(true);
    try {
      const data = await importProduct(d.url);
      setDraft(prev => prev ? { ...prev, name: prev.mode === 'offer' ? prev.name : data.name || prev.name, image: data.image || prev.image, url: data.url || prev.url, shop: data.shop || prev.shop, price: data.price === null ? '' : String(data.price), currency: data.currency || '', audRate: '', source: 'import' } : prev);
      setHint((data.warning || '') + (data.price === null ? ' No exact price was found. You can enter it below.' : !data.currency ? ' Choose the currency shown by the shop.' : ''));
    } catch (e) {
      setHint((e as Error).message);
      try { setDraft(prev => prev ? { ...prev, shop: prev.shop || new URL(prev.url).hostname.replace(/^www\./, '') } : prev); } catch { /* Manual entry stays available. */ }
    } finally { setImporting(false); }
  }
  async function beginUrl(e: React.FormEvent) {
    e.preventDefault();
    try {
      const normalized = webUrl(url), existing = items.find(i => i.offers.some(o => o.url === normalized));
      if (existing) { setSelected(existing.id); toast('This product is already saved.'); return; }
      await importInto({ ...blank(), url: normalized });
    } catch { toast.error('Paste a full product URL, starting with https://.'); }
  }
  async function persist(next: Item | Omit<Item, 'revision'>, revision?: number) {
    const saved = await store.saveItem(next, revision); merge(saved); return saved;
  }
  const [exporting, setExporting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  async function exportBackup() {
    setExporting(true);
    try {
      const backup = await store.exportBackup(), { items, exportedAt } = backup;
      const json = JSON.stringify(backup, null, 2);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      link.download = 'keepsake-' + exportedAt.slice(0, 19).replace(/:/g, '-') + 'Z.json';
      document.body.appendChild(link);
      try { link.click(); }
      finally { link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 60000); }
      rememberBackup(); setLastBackup(lastBackupAt());
      toast.success(`Backup saved to Downloads with ${count(items.length, 'product')}, including archived purchases.`);
    } catch (e) { toast.error((e as Error).message); }
    finally { setExporting(false); }
  }
  async function toggleArchive(product: Item) {
    setArchiving(true);
    try {
      await persist({ ...product, archivedAt: product.archivedAt ? null : new Date().toISOString() }, product.revision);
      setSelected(current => current === product.id ? null : current);
      toast.success(product.archivedAt ? 'Restored to wishlist.' : 'Purchased product moved to Archive.');
    } catch (e) { toast.error((e as Error).message); }
    finally { setArchiving(false); }
  }
  async function togglePin(i: Item) {
    if (pendingPins.current.has(i.id)) return;
    pendingPins.current.add(i.id); setPinning([...pendingPins.current]);
    try {
      await persist({ ...i, pinned: !i.pinned }, i.revision);
      toast.success(i.pinned ? 'Product unpinned.' : 'Pinned to the top in Default view.');
    } catch (e) { toast.error((e as Error).message); }
    finally { pendingPins.current.delete(i.id); setPinning([...pendingPins.current]); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!draft) return; setError(''); setBusy(true);
    try {
      const d = draft, current = items.find(i => i.id === d.itemId), hasPrice = d.price.trim() !== '', price = Number(d.price), shipping = Number(d.shipping || 0);
      if (hasPrice && (!Number.isFinite(price) || price < 0 || price > 1e9)) throw new Error('Enter a valid non-negative price.');
      if (!Number.isFinite(shipping) || shipping < 0 || shipping > 1e9) throw new Error('Enter a valid shipping cost.');
      if (shipping && !hasPrice) throw new Error('Add a price before adding shipping.');
      if (hasPrice && !/^[A-Z]{3}$/.test(d.currency)) throw new Error('Choose the currency shown by the shop.');
      if (d.audRate.trim() && (!Number.isFinite(Number(d.audRate)) || Number(d.audRate) <= 0)) throw new Error('Enter a positive AUD conversion rate.');
      let audRate: number | undefined = d.currency === 'AUD' ? 1 : d.audRate.trim() ? Number(d.audRate) : rates[d.currency]?.rate;
      let rateDate: string | undefined = d.audRate ? 'manual' : rates[d.currency]?.date;
      if (hasPrice && d.currency !== 'AUD' && !audRate) { const fresh = await loadRates(); audRate = fresh?.[d.currency]?.rate; rateDate = fresh?.[d.currency]?.date; }
      if (hasPrice && (!audRate || !Number.isFinite(audRate) || audRate <= 0 || audRate > 1e9)) throw new Error('Enter a positive AUD conversion rate to save this price.');
      const point: Point | undefined = hasPrice ? { id: crypto.randomUUID(), price, shipping, currency: d.currency, audRate, rateDate, at: new Date().toISOString(), source: d.source } : undefined;
      let next: Item | Omit<Item, 'revision'>;
      if (d.mode === 'create') {
        const needsOffer = d.url || d.shop || hasPrice;
        if (needsOffer && !d.shop.trim()) throw new Error('Add the shop name for this offer.');
        next = { id: d.id, name: d.name.trim(), image: d.image.trim(), notes: d.notes.trim(), tags: parseTags(d.tags), projectId: d.projectId, pinned: false, offers: needsOffer ? [{ id: crypto.randomUUID(), shop: d.shop.trim(), url: d.url.trim(), history: point ? [point] : [] }] : [] };
      } else {
        if (!current) throw new Error('This product is no longer available. Reload your wishlist.');
        if (d.revision !== undefined && d.revision !== current.revision) throw new Error('This product changed while you were editing. Close the editor and open it again.');
        if (d.mode === 'product') next = { ...current, name: d.name.trim(), image: d.image.trim(), notes: d.notes.trim(), tags: parseTags(d.tags), projectId: d.projectId };
        else {
          if (!d.shop.trim()) throw new Error('Add a shop name.');
          const old = current.offers.find(o => o.id === d.offerId);
          if (old?.history.length && !hasPrice) throw new Error('Enter the latest price. Earlier prices will stay in history.');
          const offer: Offer = { id: old?.id ?? d.id, shop: d.shop.trim(), url: d.url.trim(), history: [...(old?.history ?? []), ...(point ? [point] : [])] };
          next = { ...current, offers: old ? current.offers.map(o => o.id === old.id ? offer : o) : [...current.offers, offer] };
        }
      }
      await persist(next, current?.revision); setDraft(null); setUrl('');
      toast.success(d.mode === 'create' ? 'Product saved.' : d.mode === 'offer' ? 'Offer saved. Price history updated.' : 'Product updated.');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function editOffer(i: Item, offer: Offer, check = false) {
    const p = latest(offer), d: Draft = { ...blank(), mode: 'offer', itemId: i.id, revision: i.revision, offerId: offer.id, audRate: p?.rateDate === 'manual' && p.audRate ? String(p.audRate) : '', shop: offer.shop, url: offer.url, price: p ? String(p.price) : '', shipping: p?.shipping ? String(p.shipping) : '', currency: p?.currency ?? 'AUD' };
    if (check) void importInto(d); else start(d);
  }
  async function remove() {
    if (!removing) return; setBusy(true); setDeleteError('');
    try {
      const { item: i, offer } = removing;
      if (offer) await persist({ ...i, offers: i.offers.filter(o => o.id !== offer.id) }, i.revision);
      else { await store.deleteItem(i.id, i.revision); setItems(old => old.filter(x => x.id !== i.id)); setSelected(null); }
      setRemoving(null); toast.success(offer ? 'Offer removed.' : 'Product removed.');
    } catch (e) { setDeleteError((e as Error).message); } finally { setBusy(false); }
  }
  async function createProject(name: string, id: string = crypto.randomUUID()) {
    const project = await store.saveProject({ id, name });
    setProjects(old => [...old.filter(p => p.id !== project.id), project].sort((a, b) => a.name.localeCompare(b.name)));
    return project;
  }
  async function saveProject(e: React.FormEvent) {
    e.preventDefault(); if (!projectDraft) return; setProjectBusy(true); setProjectError('');
    try {
      if (projectDraft.revision) {
        const project = await store.saveProject(projectDraft, projectDraft.revision);
        setProjects(old => old.map(p => p.id === project.id ? project : p).sort((a, b) => a.name.localeCompare(b.name)));
      } else await createProject(projectDraft.name, projectDraft.id);
      setProjectDraft(null); toast.success(projectDraft.revision ? 'Project updated.' : 'Project created. Add options or move existing products into it.');
    } catch (e) { setProjectError((e as Error).message); } finally { setProjectBusy(false); }
  }
  async function removeProject() {
    if (!projectDraft?.revision) return; setProjectBusy(true); setProjectError('');
    try {
      await store.deleteProject(projectDraft.id, projectDraft.revision);
      setProjects(old => old.filter(p => p.id !== projectDraft.id));
      setItems(old => old.map(i => i.projectId === projectDraft.id ? { ...i, projectId: null, revision: i.revision + 1 } : i));
      setProjectDraft(null); toast.success('Project removed. Its products are in Saved for later.');
      void load();
    } catch (e) { setProjectError((e as Error).message); } finally { setProjectBusy(false); }
  }
  async function moveItems(ids: string[], projectId: string | null) {
    const moved = await store.moveItems(ids.map(id => ({ id, revision: items.find(i => i.id === id)?.revision })), projectId);
    setItems(old => old.map(i => moved.find(updated => updated.id === i.id) ?? i));
    toast.success(`Moved to ${projects.find(p => p.id === projectId)?.name ?? (projectId ? 'your project' : 'Saved for later')}.`);
  }
  useEffect(() => {
    const ctx = (document as any).modelContext; if (!ctx?.registerTool) return;
    const controller = new AbortController();
    const register = (tool: any) => { try { Promise.resolve(ctx.registerTool(tool, { signal: controller.signal })).catch(() => {}); } catch {} };
    register({ name: 'list_wishlist_products', description: 'Read saved wishlist products, projects, offers and price history.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, untrustedContentHint: true }, execute: async () => { const data = await store.loadAll(); setItems(data.items); setProjects(data.projects); return data; } });
    register({ name: 'start_wishlist_product', description: 'Open the product editor with an optional URL. This does not save a product.', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, additionalProperties: false }, annotations: { readOnlyHint: false, untrustedContentHint: false }, execute: async (input: any) => { if (!input || typeof input !== 'object' || Object.keys(input).some(k => k !== 'url') || (input.url !== undefined && typeof input.url !== 'string')) throw new Error('Expected an optional URL.'); start({ url: input.url ? webUrl(input.url) : '' }); return { status: 'editor_open', saved: false }; } });
    return () => controller.abort();
  }, []);
  const shareHandled = useRef(false);
  useEffect(() => {
    if (loading || shareHandled.current || !initialShare) return;
    shareHandled.current = true;
    let url = '';
    try { url = webUrl(initialShare.url); } catch { /* Not a usable link. */ }
    if (!url) { start({ name: initialShare.title }); setHint('No product link was found in what you shared. Add the details below.'); return; }
    const existing = items.find(i => i.offers.some(o => o.url === url));
    if (existing) { setSelected(existing.id); toast('This product is already saved.'); return; }
    void importInto({ ...blank(), url, name: initialShare.title, shop: new URL(url).hostname.replace(/^www\./, '') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  const backupDue = !loading && (lastBackup ? Date.now() - Date.parse(lastBackup) > BACKUP_NUDGE_DAYS * 864e5 && items.length > 0 : items.length >= 10);
  const needsRate = items.some(i => i.offers.some(o => { const p = latest(o); return p && !pointAud(p, rates); }));
  return <div className="app-shell"><Toaster position="bottom-center" richColors theme="light"/>
    <header className="topbar"><a href="./" className="brand"><span className="brand-mark"><Bookmark size={19} fill="currentColor"/></span>Keepsake</a><span className="private"><LockKeyhole size={13}/>Saved on this device</span>
      <button className="btn secondary small settings-button" onClick={() => setSettingsOpen(true)} disabled={loading} aria-label="Backup & settings" title="Back up, restore and import settings"><Settings size={15}/><span>Backup & settings</span></button></header>
    <main className="workspace"><div className="page-heading"><div><h1>Good finds, kept<span className="title-dot">.</span></h1><p>Your wishlist, with room to explore.</p></div><div className="heading-actions"><button className="icon-btn reload" title="Reload wishlist" aria-label="Reload wishlist" disabled={refreshing} onClick={() => { void load(); void loadRates(); }}><RefreshCw size={17} className={refreshing ? 'spin' : ''}/></button><button className="btn primary add-product" aria-label="Add product" onClick={() => start()} disabled={loading}><Plus size={18}/><span>Add product</span></button></div></div>
      <form onSubmit={beginUrl} className="capture"><Link2 size={19}/><label className="sr-only" htmlFor="product-url">Product URL</label><input id="product-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste a product link to save it…" type="url" required disabled={importing || loading}/><button className="btn lime" disabled={importing || loading || !url.trim()} type="submit">{importing ? <Loader2 className="spin" size={16}/> : <Plus size={16}/>}<span>Save link</span></button></form>
      {loadError && <div className="error-panel" role="alert"><p>{loadError}</p><button className="btn secondary small" onClick={load}>Try again</button></div>}
      {backupDue && <div className="rates-notice" role="status"><span>{lastBackup ? `Your last backup was ${Math.floor((Date.now() - Date.parse(lastBackup)) / 864e5)} days ago.` : 'You haven’t backed up yet.'} Your wishlist is stored only on this device.</span><button onClick={() => void exportBackup()} disabled={exporting}>Back up now</button></div>}
      {ratesError && needsRate && <div className="rates-notice" role="status"><span>Some AUD conversions are unavailable. Open a shop offer to enter a rate.</span><button onClick={() => void loadRates()}>Retry rates</button></div>}
      {loading ? <div className="loading-list" role="status" aria-label="Loading wishlist">{[1, 2, 3, 4].map(n => <div key={n} className="loading-row"><span/><span/></div>)}</div> : !loadError || items.length > 0 || projects.length > 0 ? <WishlistCollection items={items} projects={projects} rates={rates} pinning={pinning} onPin={togglePin} onOpen={setSelected} onEdit={editProduct} onNewProject={() => openProject()} onEditProject={openProject} onAdd={projectId => start({ projectId })} onMove={moveItems} onCreateProject={createProject}/> : null}
      <footer className="workspace-footer">Prices update when you check or record them.</footer>
    </main>
    <Dialog open={!!item && !draft && !removing} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="detail-modal"><DialogTitle className="detail-title">{item?.name}</DialogTitle><DialogDescription>{item?.archivedAt ? 'Purchased · Archived ' + date(item.archivedAt) : 'Compare your saved shops and prices.'}</DialogDescription>{item && <>
      <div className="detail-top"><div className="detail-image"><ProductImage src={item.image} name=""/></div><div className="detail-info"><p className="detail-location">{item.projectId ? <Folder size={14}/> : <Bookmark size={14}/>} {projects.find(p => p.id === item.projectId)?.name ?? 'Saved for later'}</p>{item.notes && <p className="notes">{item.notes}</p>}<div className="tag-list detail-tags">{(item.tags ?? []).map(t => <span className="tag-chip" key={t}>{t}</span>)}</div><div className="button-row">
        <button className="btn secondary small" disabled={archiving || pinning.includes(item.id)} onClick={() => toggleArchive(item)}>
          {item.archivedAt ? <><ArchiveRestore size={15}/>Restore to wishlist</> : <><Archive size={15}/>Mark as purchased</>}
        </button><PinButton item={item} busy={pinning.includes(item.id)} onToggle={togglePin} showLabel/><button className="btn secondary small" onClick={() => editProduct(item)}><Pencil size={14}/>Edit details</button><button className="icon-btn danger" aria-label="Remove product" onClick={() => { setDeleteError(''); setRemoving({ item }); }}><Trash2 size={16}/></button></div></div></div>
      <div className="section-heading"><h3>Shop comparison <span>{item.offers.length}</span></h3><button className="btn primary small" onClick={() => start({ mode: 'offer', itemId: item.id, revision: item.revision })}><Plus size={15}/>Add shop</button></div><p className="microcopy">AUD price (total with entered shipping). Converted prices are estimates; fees and taxes may differ.</p>
      {!item.offers.length ? <p className="no-offers">Add a shop and price to start comparing.</p> : <div className="offers-list">{item.offers.map(o => {
        const p = latest(o), converted = p && pointAud(p, rates), best = bestPrice(item, rates);
        return <div className="offer-row" key={o.id}><div className="offer-shop"><span className="store-icon"><Store size={18}/></span><div><strong>{o.shop}</strong>{o.url && <a href={o.url} target="_blank" rel="noopener noreferrer">Visit shop<ExternalLink size={12}/></a>}</div></div><div className="offer-price"><strong>{converted ? `${converted.estimated ? '≈ ' : ''}${aud(converted.price)} (${aud(converted.total)})` : p ? 'AUD rate needed' : 'No price'}</strong>{p && <small>{money(p.price, p.currency)}{p.shipping ? ` + ${money(p.shipping, p.currency)} shipping` : ''}</small>}{best?.offerId === o.id && item.offers.filter(o => latest(o)).length > 1 && <span className="best-label">Lowest saved total</span>}<small>{p ? date(p.at) : 'Record a price to begin'}</small></div><div className="offer-actions">{o.url && canImport && <button className="icon-btn" title="Check website price" aria-label={`Check price at ${o.shop}`} onClick={() => editOffer(item, o, true)}><RefreshCw size={16}/></button>}<button className="icon-btn" title="Record or edit price" aria-label={`Edit offer from ${o.shop}`} onClick={() => editOffer(item, o)}><Pencil size={16}/></button><button className="icon-btn danger" aria-label={`Remove offer from ${o.shop}`} onClick={() => { setDeleteError(''); setRemoving({ item, offer: o }); }}><Trash2 size={15}/></button></div></div>;
      })}</div>}
      <details className="history-section"><summary><Clock3 size={16}/>Price history<span>{item.offers.reduce((n, o) => n + o.history.length, 0)} records</span></summary>{item.offers.every(o => !o.history.length) ? <p className="no-offers">Your first recorded price will appear here.</p> : <div className="history-list">{item.offers.flatMap(o => o.history.map(p => ({ ...p, shop: o.shop }))).sort((a, b) => b.at.localeCompare(a.at)).map(p => <div className="history-record" key={p.id}><div><strong>{p.shop}</strong><time dateTime={p.at}>{date(p.at)} · {p.source === 'import' ? 'Website' : 'Manual'}</time></div><span>{money(p.price, p.currency)}{p.shipping ? <small>+ {money(p.shipping, p.currency)} shipping</small> : null}</span></div>)}</div>}</details>
    </>}</DialogContent></Dialog>
    <ProductEditor draft={draft} setDraft={setDraft} items={items} projects={projects} rates={rates} busy={busy} importing={importing} canImport={canImport} error={error} hint={hint} onSave={save} onImport={importInto}/>
    <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} products={items.length} projects={projects.length} exporting={exporting} onExport={exportBackup} onRestored={() => { setLastBackup(lastBackupAt()); void load(); }} onImportChange={setCanImport}/>
    <Dialog open={!!projectDraft} onOpenChange={open => { if (!open && !projectBusy) setProjectDraft(null); }}><DialogContent className="editor-modal" showCloseButton={!projectBusy}><DialogTitle>{confirmProjectRemoval ? 'Remove this project?' : projectDraft?.revision ? 'Manage project' : 'A place to compare'}</DialogTitle><DialogDescription>{confirmProjectRemoval ? 'All its products and price history will be kept in Saved for later.' : 'Group the options for one decision, like choosing a camp mattress. Collapse the project whenever you want a tidier list.'}</DialogDescription>{projectDraft && <form className="editor-form" onSubmit={e => { if (confirmProjectRemoval) { e.preventDefault(); void removeProject(); } else void saveProject(e); }}><fieldset disabled={projectBusy}>{!confirmProjectRemoval && <><label htmlFor="project-name">Project name</label><input id="project-name" autoFocus required maxLength={80} placeholder="e.g. Choosing a camp mattress" value={projectDraft.name} onChange={e => setProjectDraft({ ...projectDraft, name: e.target.value })}/></>}</fieldset>{projectError && <p className="form-error" role="alert">{projectError}</p>}<div className="editor-footer">{projectDraft.revision && !confirmProjectRemoval && <button type="button" className="icon-btn danger project-remove" aria-label="Remove project" disabled={projectBusy} onClick={() => setConfirmProjectRemoval(true)}><Trash2 size={17}/></button>}<button type="button" className="btn secondary" disabled={projectBusy} onClick={() => confirmProjectRemoval ? setConfirmProjectRemoval(false) : setProjectDraft(null)}>{confirmProjectRemoval ? 'Keep project' : 'Cancel'}</button><button className={`btn ${confirmProjectRemoval ? 'destructive' : 'primary'}`} type="submit" disabled={projectBusy}>{projectBusy ? <Loader2 size={16} className="spin"/> : confirmProjectRemoval ? <Trash2 size={16}/> : <Check size={16}/>} {projectBusy ? 'Saving…' : confirmProjectRemoval ? 'Remove project' : projectDraft.revision ? 'Save changes' : 'Create project'}</button></div></form>}</DialogContent></Dialog>
    <AlertDialog open={!!removing} onOpenChange={open => { if (!open && !busy) setRemoving(null); }}><AlertDialogContent><AlertDialogTitle>Remove {removing?.offer ? 'this shop offer' : 'this product'}?</AlertDialogTitle><AlertDialogDescription>{removing?.offer ? removing.offer.shop : removing?.item.name} and {removing?.offer ? 'its' : 'all its'} price history will be permanently removed.</AlertDialogDescription>{deleteError && <p role="alert" className="form-error">{deleteError}</p>}<div className="button-row justify-end"><AlertDialogCancel disabled={busy}>Keep it</AlertDialogCancel><button className="btn destructive" disabled={busy} onClick={remove}>{busy ? 'Removing…' : 'Remove'}</button></div></AlertDialogContent></AlertDialog>
  </div>;
}
