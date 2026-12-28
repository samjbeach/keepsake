import { Check, Loader2, RefreshCw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { parseTags } from '@/lib/collection';
import { type Item, type Project } from '@/lib/model';
import { aud, type Rates } from '@/lib/pricing';

export type Draft = {
  id: string; mode: 'create' | 'product' | 'offer'; itemId?: string; offerId?: string; revision?: number;
  name: string; image: string; notes: string; tags: string; projectId: string | null;
  url: string; shop: string; price: string; currency: string; shipping: string; audRate: string;
  source: 'manual' | 'import';
};
export const blank = (): Draft => ({ id: crypto.randomUUID(), mode: 'create', name: '', image: '', notes: '', tags: '', projectId: null, url: '', shop: '', price: '', currency: 'AUD', shipping: '', audRate: '', source: 'manual' });
const currencies = ['AUD', 'USD', 'NZD', 'GBP', 'EUR', 'CAD', 'JPY', 'SGD', 'HKD', 'CHF', 'CNY', 'INR'];
type Props = {
  draft: Draft | null; setDraft: (draft: Draft | null) => void; items: Item[]; projects: Project[]; rates: Rates;
  busy: boolean; importing: boolean; canImport: boolean; error: string; hint: string;
  onSave: (e: React.FormEvent) => void; onImport: (draft: Draft) => void;
};
export function ProductEditor({ draft, setDraft, items, projects, rates, busy, importing, canImport, error, hint, onSave, onImport }: Props) {
  const rate = draft?.currency === 'AUD' ? 1 : Number(draft?.audRate) || rates[draft?.currency ?? '']?.rate;
  const estimated = draft && draft.price !== '' && rate && Number.isFinite(Number(draft.price)) ? (Number(draft.price) + Number(draft.shipping || 0)) * rate : null;
  return <Dialog open={!!draft} onOpenChange={open => { if (!open && !busy && !importing) setDraft(null); }}><DialogContent className="editor-modal" showCloseButton={!busy && !importing}>
    <DialogTitle>{draft?.mode === 'product' ? 'Edit your find' : draft?.mode === 'offer' ? draft.offerId ? 'Update shop offer' : 'Compare another shop' : 'Save a good find'}</DialogTitle>
    <DialogDescription>{draft?.mode === 'product' ? 'The details that will help you find it later.' : draft?.mode === 'offer' ? 'Use the same product and variant for a fair comparison.' : 'Import a link, or just give it a name to bookmark it.'}</DialogDescription>
    {draft && <form className="editor-form" onSubmit={onSave}><fieldset disabled={busy || importing}>
      {draft.mode !== 'product' && <><label htmlFor="offer-url">Product link <span>optional</span></label><div className="inline-input"><input id="offer-url" type="url" placeholder="https://shop.com/product" value={draft.url} onChange={e => setDraft({ ...draft, url: e.target.value, source: 'manual' })}/>{canImport && <button type="button" className="btn secondary" disabled={!draft.url || importing} onClick={() => onImport(draft)}><RefreshCw size={16} className={importing ? 'spin' : ''}/>Import</button>}</div></>}
      {importing && <p className="import-note" role="status"><Loader2 size={16} className="spin"/>Looking for product details…</p>}{hint && <p className="import-note" role="status">{hint}</p>}
      {draft.mode !== 'offer' && <><label htmlFor="name">Product name</label><input id="name" autoFocus={!draft.url} required maxLength={200} placeholder="What caught your eye?" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })}/><label htmlFor="product-project">Save in</label><select id="product-project" value={draft.projectId ?? ''} onChange={e => setDraft({ ...draft, projectId: e.target.value || null })}><option value="">Saved for later · individual bookmark</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></>}
      {draft.mode !== 'product' && <><label htmlFor="shop">Shop <span>{draft.mode === 'create' ? 'optional without a link or price' : ''}</span></label><input id="shop" placeholder="e.g. Tentworld" maxLength={120} required={draft.mode === 'offer' || !!draft.url || !!draft.price} value={draft.shop} onChange={e => setDraft({ ...draft, shop: e.target.value })}/><div className="form-columns"><div><label htmlFor="price">{draft.offerId ? 'Latest price' : 'Price'}</label><input id="price" type="number" inputMode="decimal" step="any" min="0" max="1000000000" placeholder="0.00" value={draft.price} onChange={e => setDraft({ ...draft, price: e.target.value, source: 'manual' })}/></div><div><label htmlFor="currency">Currency</label><select id="currency" value={draft.currency} onChange={e => setDraft({ ...draft, currency: e.target.value, audRate: '', source: 'manual' })}><option value="" disabled>Choose</option>{[...new Set([...currencies, ...(draft.currency ? [draft.currency] : [])])].map(c => <option value={c} key={c}>{c}</option>)}</select></div></div>
        <label htmlFor="shipping">Shipping <span>{draft.currency || 'same currency as price'} · optional</span></label><input id="shipping" type="number" inputMode="decimal" step="any" min="0" max="1000000000" placeholder="0.00" value={draft.shipping} onChange={e => setDraft({ ...draft, shipping: e.target.value })}/>
        {draft.currency && draft.currency !== 'AUD' && <details className="exchange-details" open={!rates[draft.currency]}><summary>{rates[draft.currency] ? 'AUD conversion · automatic' : 'Enter an AUD conversion rate'}</summary><p className="microcopy">{rates[draft.currency] ? `Rate from ${rates[draft.currency].date}. Override it if you have a specific rate.` : 'An automatic rate is unavailable for this currency.'}</p><label htmlFor="aud-rate">1 {draft.currency} in AUD</label><input id="aud-rate" type="number" inputMode="decimal" step="any" min="0.000000001" placeholder={rates[draft.currency] ? String(rates[draft.currency].rate) : 'e.g. 1.50'} value={draft.audRate} onChange={e => setDraft({ ...draft, audRate: e.target.value })}/></details>}
        {estimated !== null && <div className="price-preview"><span>{draft.currency !== 'AUD' ? 'Estimated total in AUD' : 'Total including shipping'}</span><strong>{aud(estimated)}</strong></div>}
        {draft.offerId && <p className="microcopy">Saving adds a price record. Earlier prices stay in your history.</p>}
      </>}
      {draft.mode !== 'offer' && <><label htmlFor="tags">Tags <span>optional · separated by commas</span></label><input id="tags" maxLength={420} value={draft.tags} placeholder="e.g. camping, kayaking" onChange={e => setDraft({ ...draft, tags: e.target.value })}/>{items.some(i => i.tags?.length) && <div className="tag-suggestions">{[...new Set(items.flatMap(i => i.tags ?? []))].sort().filter(t => !parseTags(draft.tags).includes(t)).slice(0, 12).map(t => <button type="button" key={t} className="tag-chip tag-add" onClick={() => setDraft({ ...draft, tags: [...parseTags(draft.tags), t].join(', ') })}>+ {t}</button>)}</div>}
        <details className="extra-details" open={draft.mode === 'product' || undefined}><summary>Notes & image <span>optional</span></summary><label htmlFor="notes">Notes</label><textarea id="notes" rows={3} maxLength={4000} value={draft.notes} placeholder="Size, colour, or why you saved it…" onChange={e => setDraft({ ...draft, notes: e.target.value })}/><label htmlFor="image">Image URL</label><input id="image" type="url" value={draft.image} placeholder="https://…" onChange={e => setDraft({ ...draft, image: e.target.value })}/></details>
      </>}
    </fieldset>{error && <p className="form-error" role="alert">{error}</p>}<div className="editor-footer"><button type="button" className="btn secondary" disabled={busy || importing} onClick={() => setDraft(null)}>Cancel</button><button className="btn primary" disabled={busy || importing} type="submit">{busy ? <Loader2 size={17} className="spin"/> : <Check size={17}/>} {busy ? 'Saving…' : draft.mode === 'create' ? 'Save product' : 'Save changes'}</button></div></form>}
  </DialogContent></Dialog>;
}
