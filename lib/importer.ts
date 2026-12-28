// Reads product details from a shop page. Browsers can't fetch other sites' pages
// directly (CORS), so this goes through your own small relay (see worker/), then
// parses the returned HTML here on the device.
import { webUrl } from './model';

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

export function extractProduct(nodes: unknown[], meta: Record<string, string>, title: string, url: string): ImportedProduct {
  const products: any[] = []; let seen = 0;
  function visit(v: any, depth = 0) {
    if (!v || typeof v !== 'object' || depth > 14 || ++seen > 10000) return;
    if (Array.isArray(v)) { v.forEach(x => visit(x, depth + 1)); return; }
    const types = Array.isArray(v['@type']) ? v['@type'] : [v['@type']];
    if (types.some((x: any) => typeof x === 'string' && /(^|\/)Product$/.test(x))) products.push(v);
    for (const k of ['@graph', 'mainEntity', 'itemListElement', 'item']) if (v[k]) visit(v[k], depth + 1);
  }
  nodes.forEach(n => visit(n));
  const p = products[0]; const offers = p?.offers; const o = Array.isArray(offers) ? offers[0] : offers;
  const ambiguous = products.length > 1 || (Array.isArray(offers) && offers.length > 1) || (o?.['@type'] === 'AggregateOffer');
  const numeric = o?.price ?? o?.priceSpecification?.price ?? meta['product:price:amount'] ?? meta['og:price:amount'];
  const price = !ambiguous && numeric !== undefined && /^\d+(\.\d+)?$/.test(String(numeric).trim()) ? Number(numeric) : null;
  const currency = String(o?.priceCurrency ?? o?.priceSpecification?.priceCurrency ?? meta['product:price:currency'] ?? meta['og:price:currency'] ?? '').toUpperCase();
  const img = Array.isArray(p?.image) ? p.image[0] : p?.image; let image = typeof img === 'string' ? img : img?.url;
  image = image ?? meta['og:image'] ?? '';
  try { image = image ? webUrl(new URL(image, url).toString()) : ''; } catch { image = ''; }
  const name = String(p?.name ?? meta['og:title'] ?? meta['twitter:title'] ?? title ?? '').trim().slice(0, 200);
  return {
    name, image, price: price !== null && Number.isFinite(price) && price <= 1e9 ? price : null,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : '', shop: new URL(url).hostname.replace(/^www\./, ''), url,
    warning: ambiguous ? 'This page lists multiple products or variants. Enter the price for your chosen version.' : !name ? 'Product details were not found. Fill them in below.' : 'Review the product, variant and currency before saving.',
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
    try { nodes.push(JSON.parse(script.textContent ?? '')); } catch { /* Ignore broken data blocks. */ }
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
