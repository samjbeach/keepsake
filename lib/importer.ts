// Reads product details from a shop page. Browsers can't fetch other sites' pages
// directly (CORS), so this goes through your own small relay (see worker/), then
// parses the returned HTML here on the device.
import { cleanTitle, isBlankPhoto, plain } from './format.ts';
import { webUrl } from './model.ts';

export type ImportSettings = { endpoint: string; key: string };
export type ImportedProduct = { name: string; image: string; price: number | null; currency: string; shop: string; url: string; warning: string };
const KEY = 'keepsake.import.v1';

export function importSettings(): ImportSettings | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null');
    return value && typeof value.endpoint === 'string' && value.endpoint && typeof value.key === 'string' ? value : null;
  } catch { return null; }
}
export function saveImportSettings(value: ImportSettings | null) {
  if (!value) { localStorage.removeItem(KEY); return; }
  const endpoint = new URL(value.endpoint.trim());
  if (endpoint.protocol !== 'https:') throw new Error('The import relay address must start with https://.');
  localStorage.setItem(KEY, JSON.stringify({ endpoint: endpoint.toString(), key: value.key.trim() }));
}

/** "https://www.snowys.com.au/…" → "Snowys", unless the page gives its own name. */
export function shopName(url: string, siteName = '') {
  const given = siteName.trim();
  if (given && given.length <= 32 && !/[|–—:]/.test(given)) return given;
  return new URL(url).hostname.replace(/^www\d?\./, '').split('.')[0].replace(/^./, c => c.toUpperCase());
}
/** A product link's own address usually spells out its name: …/products/jetboil-minimo → "Jetboil minimo". */
export function nameFromLink(url: string) {
  const parts = new URL(url).pathname.split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  const slug = parts.filter(p => /[a-z]{3}/i.test(p) && /[-_]/.test(p)).pop() ?? '';
  const words = slug.replace(/\.\w{2,5}$/, '').split(/[-_]+/).filter(w => w && !/^\d{5,}$/.test(w));
  return words.join(' ').replace(/^./, c => c.toUpperCase()).slice(0, 200);
}

const list = (v: unknown): any[] => Array.isArray(v) ? v : v ? [v] : [];
const amount = (v: unknown) => { const text = String(v ?? '').trim().replace(/,(?=\d{3}\b)/g, ''); return /^\d+(\.\d+)?$/.test(text) && Number(text) <= 1e9 ? Number(text) : null; };
const isType = (v: any, type: string) => list(v?.['@type']).some(t => typeof t === 'string' && t.split('/').pop() === type);
type Quote = { price: number; currency: string; ids: string; member: boolean };

// A product's prices. Sizes and colours each come with their own.
function quotes(product: any): Quote[] {
  const own = list(product?.offers).flatMap(o => {
    if (isType(o, 'AggregateOffer') && o.lowPrice !== undefined && String(o.lowPrice) !== String(o.highPrice ?? o.lowPrice)) return list(o.offers).length ? list(o.offers) : [{ ...o, price: null }];
    return isType(o, 'AggregateOffer') ? [{ ...o, price: o.price ?? o.lowPrice }] : [o];
  }).flatMap(o => {
    // Shops with a free club list its price beside the full one, and that's the one worth watching.
    const specs = list(o?.priceSpecification), club = specs.find(s => (/member/i.test(String(s?.priceType ?? '')) || s?.validForMemberTier) && amount(s.price) !== null);
    const spec = club ?? specs[0], price = amount(club?.price ?? o?.price ?? spec?.price);
    return price === null ? [] : [{ price, currency: String(o.priceCurrency ?? spec?.priceCurrency ?? '').toUpperCase(), ids: [o.url, o.sku, o['@id'], product.sku].filter(Boolean).join(' '), member: !!club }];
  });
  return [...own, ...list(product?.hasVariant).flatMap(quotes)];
}

export function extractProduct(nodes: unknown[], meta: Record<string, string>, title: string, url: string): ImportedProduct {
  const products: any[] = []; let seen = 0;
  function visit(v: any, depth = 0) {
    if (!v || typeof v !== 'object' || depth > 14 || ++seen > 10000) return;
    if (Array.isArray(v)) { v.forEach(x => visit(x, depth + 1)); return; }
    if (isType(v, 'Product') || isType(v, 'ProductGroup')) products.push(v);
    for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item']) if (v[k]) visit(v[k], depth + 1);
  }
  nodes.forEach(n => visit(n));
  const page = new URL(url), ogTitle = (meta['og:title'] ?? '').toLowerCase();
  const here = (p: any) => { try { return new URL(p.url ?? p['@id'], url).pathname === page.pathname; } catch { return false; } };
  // Pages often list related products too: prefer the one this address or the page title belongs to.
  const p = products.find(here) ?? products.find(p => p.name && ogTitle.includes(String(p.name).toLowerCase())) ?? products[0];
  const sure = products.length < 2 || p !== products[0] || here(p) || (!!p?.name && ogTitle.includes(String(p.name).toLowerCase()));

  const all = quotes(p), variant = page.searchParams.get('variant') ?? page.searchParams.get('sku');
  const picked = variant ? all.filter(q => q.ids.includes(variant)) : [], pool = picked.length ? picked : all;
  const same = pool.length > 0 && pool.every(q => q.price === pool[0].price), shown = amount(meta['product:price:amount'] ?? meta['og:price:amount']);
  const price = sure && same ? pool[0].price : shown;
  const currency = String((sure && pool[0]?.currency) || meta['product:price:currency'] || meta['og:price:currency'] || '').toUpperCase();

  const img = list(p?.image)[0]; let image = typeof img === 'string' ? img : img?.url ?? img?.contentUrl;
  image = image ?? meta['og:image'] ?? '';
  try { image = image ? webUrl(new URL(image, url).toString()) : ''; } catch { image = ''; }
  if (isBlankPhoto(image)) image = '';
  const name = plain(String(p?.name ?? meta['og:title'] ?? meta['twitter:title'] ?? title ?? '')).replace(/\s+/g, ' ').trim().slice(0, 200);
  return {
    name, image, price, currency: /^[A-Z]{3}$/.test(currency) ? currency : '', shop: shopName(url, meta['og:site_name']), url,
    warning: price === null ? 'No price found on the page, so add it below.' : !same || !sure ? 'This page lists several versions. Check the price is for yours.' : pool[0]?.member ? 'This is the shop’s member price.' : '',
  };
}

// Some shops tag the visible page (itemprop="price") instead of adding a data block.
// Each value belongs to the closest thing around it, so a crossed-out "was" price,
// which sits in a box of its own inside the offer, isn't mistaken for the price.
function tagged(scope: Element, type: string): Record<string, unknown> {
  const out: Record<string, unknown> = { '@type': type }, inner: Record<string, unknown[]> = {};
  for (const e of scope.querySelectorAll('[itemprop]')) {
    if (e.parentElement?.closest('[itemscope]') !== scope) continue;
    const value = e.getAttribute('content') ?? e.getAttribute('src') ?? e.getAttribute('href') ?? e.textContent?.trim() ?? '';
    for (const key of e.getAttribute('itemprop')!.split(/\s+/)) {
      if ((key === 'offers' || key === 'priceSpecification') && e.hasAttribute('itemscope')) (inner[key] ??= []).push(tagged(e, e.getAttribute('itemtype')?.split('/').pop() || 'Offer'));
      else if (!e.hasAttribute('itemscope')) out[key] ??= value;
    }
  }
  return { ...out, ...inner };
}

const BLOCKED = /^\s*(server busy|robot check|just a moment|access denied|attention required|pardon our interruption|are you (a )?(robot|human))/i;

export function parseProductPage(html: string, url: string) {
  const page = new DOMParser().parseFromString(html, 'text/html'); // Inert: no scripts run, nothing loads.
  const meta: Record<string, string> = {}, nodes: unknown[] = [];
  for (const e of page.querySelectorAll('meta')) {
    const key = e.getAttribute('property') ?? e.getAttribute('name');
    if (key) meta[key.toLowerCase()] = e.getAttribute('content') ?? '';
  }
  for (const script of page.querySelectorAll('script[type="application/ld+json"]')) {
    // Line breaks inside a description are a common slip that makes the whole block invalid.
    try { nodes.push(JSON.parse((script.textContent ?? '').replace(/[\u0000-\u001f]+/g, ' '))); } catch { /* Ignore broken data blocks. */ }
  }
  const title = page.querySelector('title')?.textContent ?? '';
  if (BLOCKED.test(title)) throw new Error('The shop blocked the relay.');
  const product = extractProduct(nodes, meta, title, url);
  if (product.price !== null) return product;
  const marked = [...page.querySelectorAll('[itemscope][itemtype$="/Product"]')].map(e => tagged(e, 'Product'));
  if (marked.length) return extractProduct(marked, meta, title, url);
  if (!meta['og:title'] && /^\s*home( ?page)?\b/i.test(title)) throw new Error('That shop only shows its products inside a real browser.');
  return product;
}

/** The relay itself failed, so there's no point asking it about other shops. */
export class RelayError extends Error {}

async function readPage(raw: string): Promise<{ html: string; url: string }> {
  const settings = importSettings();
  if (!settings) throw new RelayError('Automatic import is off. You can set it up in Settings.');
  const url = webUrl(raw);
  let res: Response;
  try {
    res = await fetch(settings.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Keepsake-Key': settings.key },
      body: JSON.stringify({ url }), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new RelayError(navigator.onLine ? 'Your import relay didn’t respond. Check its address, and that its ALLOWED_ORIGIN is ' + location.origin + '.' : 'You’re offline.'); }
  if (res.status === 401) throw new RelayError('Your import relay didn’t accept the key in Settings.');
  if (res.status === 500) throw new RelayError('Your import relay isn’t set up yet. It needs a KEEPSAKE_KEY of 16 or more characters.');
  if (!res.ok) {
    const said = await res.text().catch(() => ''), code = said.match(/refused the request \((\d{3})\)/)?.[1];
    throw new Error(code === '404' || code === '410' ? 'The shop says that page is gone.' : code ? `The shop blocked the relay (${code}).` : res.status === 413 ? 'That page is too big for the relay.' : 'The relay couldn’t reach that shop.');
  }
  const finalUrl = (() => { try { return webUrl(res.headers.get('X-Final-Url') || url); } catch { return url; } })();
  return { html: await res.text(), url: finalUrl };
}
export async function importProduct(raw: string): Promise<ImportedProduct> { const page = await readPage(raw); return parseProductPage(page.html, page.url); }
/** An article's headline, without the site's name on the end. */
export async function pageTitle(raw: string): Promise<string> {
  const page = new DOMParser().parseFromString((await readPage(raw)).html, 'text/html');
  const title = plain(page.querySelector('meta[property="og:title"]')?.getAttribute('content') || page.title).replace(/\s+/g, ' ').trim();
  if (BLOCKED.test(title)) throw new Error('The site blocked the relay.');
  return cleanTitle(title);
}
