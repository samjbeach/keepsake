// Reads product details from a shop page. Browsers can't fetch other sites' pages
// directly (CORS), so this goes through your own small relay (see worker/), then
// parses the returned HTML here on the device.
import { money, webUrl } from './model';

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

const PRODUCT = /(^|[/:])(Product|ProductGroup|IndividualProduct|ProductModel)$/;
const list = (v: any): any[] => Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
const isA = (v: any, type: RegExp) => list(v?.['@type']).some(t => typeof t === 'string' && type.test(t));

/** Reads 1299, "1,299.00", "$1,299", "1.299,00" or "12,50". Ranges, words and zero give null. */
export function readPrice(raw: unknown): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const s = String(raw).replace(/[\s']/g, '').replace(/^[A-Z]{0,3}\p{Sc}?/iu, '').replace(/(\p{Sc}|[A-Z]{3})$/iu, '');
  const plain = /^\d+(\.\d+)?$/.test(s) ? s
    : /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '')
    : /^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.')
    : '';
  const n = Number(plain);
  return plain && n > 0 && n <= 1e9 ? n : null;
}

// One thing you could buy on the page: a size or colour, or the product itself.
// `from` marks a price that is only the start of a range.
type Version = { price: number | null; currency: string; from: boolean; links: string[]; name?: string; image?: unknown };

function readOffer(o: any): Version[] {
  if (!o || typeof o !== 'object') return [];
  const links = [o.url, o['@id']].filter(x => typeof x === 'string'), currency = String(o.priceCurrency ?? '');
  if (isA(o, /AggregateOffer$/)) {
    const each = list(o.offers).flatMap(readOffer);
    if (each.some(v => v.price !== null)) return each;
    const low = readPrice(o.lowPrice ?? o.price), high = readPrice(o.highPrice);
    return [{ price: low, currency, from: high === null && Number(o.offerCount) !== 1, links }, ...(high !== null ? [{ price: high, currency, from: false, links }] : [])];
  }
  // Shops may list several prices. Skip the crossed-out one and members' prices.
  const spec = list(o.priceSpecification).find(s => readPrice(s?.price) !== null && !s.validForMemberTier && !/ListPrice|SRP|Strikethrough/i.test(String(s.priceType ?? '')));
  return [{ price: readPrice(o.price) ?? readPrice(spec?.price), currency: currency || String(spec?.priceCurrency ?? ''), from: false, links }];
}

function readVersions(p: any): Version[] {
  const variants = list(p.hasVariant).filter(v => v && typeof v === 'object');
  if (!variants.length) return list(p.offers).flatMap(readOffer);
  return variants.flatMap(v => list(v.offers).flatMap(readOffer).map(o => ({ ...o, name: v.name, image: v.image, links: [...o.links, v.url, v['@id']].filter(x => typeof x === 'string') })));
}

/** Does this link from the page's data point at the exact version in the address you saved? */
function namesVersion(link: string, page: URL) {
  let u: URL;
  try { u = new URL(link, page); } catch { return false; }
  const variant = page.searchParams.get('variant');
  if (variant && u.searchParams.get('variant')) return u.searchParams.get('variant') === variant;
  return u.pathname === page.pathname && [...u.searchParams].every(([k, v]) => page.searchParams.get(k) === v) && (u.searchParams.size > 0 || !variant);
}

const imageUrl = (v: any): string => { const i = list(v)[0]; return typeof i === 'string' ? i : i?.url ?? i?.contentUrl ?? ''; };

export function extractProduct(nodes: unknown[], meta: Record<string, string>, title: string, url: string): ImportedProduct {
  const found: any[] = [], page = new URL(url); let seen = 0;
  function visit(v: any, depth = 0) {
    if (!v || typeof v !== 'object' || depth > 14 || ++seen > 10000) return;
    if (Array.isArray(v)) { v.forEach(x => visit(x, depth + 1)); return; }
    if (isA(v, PRODUCT)) found.push(v);
    for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item']) if (v[k]) visit(v[k], depth + 1);
  }
  nodes.forEach(n => visit(n));

  // Pages often describe related products too. Keep the ones this address is about.
  const samePage = (link: unknown) => { try { return typeof link === 'string' && new URL(link, page).pathname === page.pathname; } catch { return false; } };
  const here = found.filter(p => [p.url, p['@id'], ...list(p.offers).map(o => o?.url)].some(samePage));
  const products = found.length > 1 && here.length ? here : found, p = products[0];
  const mixed = new Set(products.map(x => x.name)).size > 1 && !here.length;

  const versions = products.flatMap(readVersions), exact = versions.filter(v => v.links.some(l => namesVersion(l, page)));
  const pool = (exact.length ? exact : versions).filter(v => v.price !== null);
  const prices = [...new Set(pool.map(v => v.price!))].sort((a, b) => a - b), currencies = [...new Set(pool.map(v => v.currency).filter(Boolean))];
  const ambiguous = mixed || prices.length > 1 || currencies.length > 1 || pool.some(v => v.from);
  const price = ambiguous ? null : prices[0] ?? readPrice(meta['product:price:amount'] ?? meta['og:price:amount']);
  const currency = (currencies.length > 1 ? '' : currencies[0] ?? meta['product:price:currency'] ?? meta['og:price:currency'] ?? '').toUpperCase();

  const chosen = exact.length && new Set(exact.map(v => v.name)).size === 1 ? exact[0] : undefined;
  const group = String(p?.name ?? ''), version = String(chosen?.name ?? '');
  const name = ((version && (version.includes(group) ? version : `${group} - ${version}`)) || group || meta['og:title'] || meta['twitter:title'] || title || '').trim().slice(0, 200);
  let image = imageUrl(chosen?.image) || imageUrl(p?.image) || meta['og:image'] || imageUrl(versions.find(v => v.image)?.image);
  try { image = image ? webUrl(new URL(image, url).toString()) : ''; } catch { image = ''; }

  const known = /^[A-Z]{3}$/.test(currency);
  return {
    name, image, price, currency: known ? currency : '', shop: page.hostname.replace(/^www\./, ''), url,
    warning: ambiguous && !mixed && known && prices.length > 1 ? `Versions of this product cost ${money(prices[0], currency)} to ${money(prices.at(-1)!, currency)}.`
      : ambiguous ? 'This page lists multiple products or variants. Enter the price for your chosen version.'
      : !name ? 'Product details were not found. Fill them in below.' : 'Review the product, variant and currency before saving.',
  };
}

export function parseProductPage(html: string, url: string) {
  const page = new DOMParser().parseFromString(html, 'text/html'); // Inert: no scripts run, nothing loads.
  const meta: Record<string, string> = {}, nodes: unknown[] = [];
  for (const e of page.querySelectorAll('meta')) {
    const key = e.getAttribute('property') ?? e.getAttribute('name');
    if (key) meta[key.toLowerCase()] = e.getAttribute('content') ?? '';
  }
  for (const script of page.querySelectorAll('script[type="application/ld+json"]')) {
    // Raw line breaks inside descriptions are invalid JSON but common, so blank them out.
    try { nodes.push(JSON.parse((script.textContent ?? '').replace(/[\u0000-\u001f]+/g, ' '))); } catch { /* Ignore broken data blocks. */ }
  }
  return extractProduct(nodes, meta, page.querySelector('title')?.textContent ?? '', url);
}

export async function importProduct(raw: string): Promise<ImportedProduct> {
  const settings = importSettings();
  if (!settings) throw new Error('Fill in the details from the shop page below. (Automatic import is off; you can set it up in Settings.)');
  const url = webUrl(raw);
  let res: Response;
  try {
    res = await fetch(settings.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Keepsake-Key': settings.key },
      body: JSON.stringify({ url }), signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error(navigator.onLine ? 'The import relay did not respond. You can still save the link and enter the details below.' : 'You’re offline. You can still save the link and enter the details below.'); }
  if (res.status === 401) throw new Error('The import relay rejected the key in Settings. You can still enter the details below.');
  if (!res.ok) throw new Error('This shop could not be read automatically. You can still save the link and enter the details below.');
  const finalUrl = (() => { try { return webUrl(res.headers.get('X-Final-Url') || url); } catch { return url; } })();
  return parseProductPage(await res.text(), finalUrl);
}
