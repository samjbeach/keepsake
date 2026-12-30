import { useState, type FormEvent } from 'react';
import { record } from '@/lib/actions';
import { draftFrom, findLink, toPoint } from '@/lib/format';
import { shopName } from '@/lib/importer';
import { latest, webUrl, type Offer } from '@/lib/model';
import { haptic, useApp } from '../state';
import { PriceFields } from './parts';

/** A new price at a shop, or a new shop. */
export function ShopSheet({ id, offer: offerId }: { id: string; offer?: string }) {
  const { world, act, pop, getRates } = useApp(), item = world.things.get(id)?.item, offer = item?.offers.find(o => o.id === offerId);
  const [draft, setDraft] = useState(() => draftFrom(offer && latest(offer))), [shop, setShop] = useState(offer?.shop ?? ''), [link, setLink] = useState(offer?.url ?? ''), [named, setNamed] = useState(!!offer), [error, setError] = useState('');
  if (!item) return null;
  const follow = (text: string) => { setLink(text); if (named) return; const found = findLink(text); try { setShop(found ? shopName(webUrl(found.url)) : ''); } catch { /* Not a full address yet. */ } };
  const change = (next: (offers: Offer[]) => Offer[]) => act(d => ({ items: d.items.filter(i => i.id === id).map(i => ({ ...i, offers: next(i.offers) })) }));
  async function save(e: FormEvent) {
    e.preventDefault(); setError('');
    try {
      const url = link.trim() ? webUrl(findLink(link)?.url ?? link.trim()) : '', name = shop.trim();
      if (!name) throw new Error('Add the shop’s name.');
      if (item!.offers.some(o => o.id !== offerId && o.url && o.url === url)) throw new Error('That link is already here. Update its price instead.');
      const point = toPoint(draft, draft.currency !== 'AUD' && !draft.rate ? await getRates() : {}), base: Offer = { id: crypto.randomUUID(), history: [], ...offer, shop: name, url, missed: offer?.url === url ? offer.missed : undefined };
      const next = point ? record(base, point) : base;
      if (await change(offers => offer ? offers.map(o => o.id === offerId ? next : o) : [...offers, next])) { haptic(10); pop(); }
    } catch (e) { setError(e instanceof TypeError ? 'That link isn’t a full web address.' : (e as Error).message); }
  }
  const price = <PriceFields draft={draft} set={setDraft} label={offer ? `Price at ${offer.shop}` : 'Price'} focus={!!offer}/>;
  const where = <><label className="lb" htmlFor="link">Link <small>optional</small></label><input className="fd" id="link" data-focus={!offer || undefined} inputMode="url" autoComplete="off" autoCapitalize="off" placeholder="https://" value={link} onChange={e => follow(e.target.value)}/>
    <label className="lb" htmlFor="shop">Shop</label><input className="fd" id="shop" autoComplete="off" maxLength={120} value={shop} onChange={e => { setNamed(!!e.target.value); setShop(e.target.value); }}/></>;
  return <form className="pane" onSubmit={save}><div className="sb"><h2 style={{ paddingBottom: 0 }}>{offer ? 'Update this shop' : 'Add a shop'}</h2>{offer ? <>{price}{where}</> : <>{where}{price}</>}
    {error && <p className="err" role="alert">{error}</p>}
  </div><div className="sf">{offer && <button type="button" className="go alt" onClick={() => { void change(offers => offers.filter(o => o.id !== offerId)); pop(); }}>Remove</button>}<button className="go">Save</button></div></form>;
}
