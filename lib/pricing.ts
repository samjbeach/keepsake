import { latest, type Item, type Point } from './model';

export type Rates = Record<string, { rate: number; date: string }>;
export const aud = (value: number) => new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(value);
export function pointAud(point: Point, rates: Rates = {}) {
  const rate = point.currency === 'AUD' ? 1 : point.audRate ?? rates[point.currency]?.rate;
  if (!rate || !Number.isFinite(rate)) return null;
  return { price: point.price * rate, total: (point.price + (point.shipping ?? 0)) * rate, estimated: point.currency !== 'AUD' };
}
export function bestPrice(item: Item, rates: Rates = {}) {
  const offers = item.offers.flatMap(offer => {
    const point = latest(offer), price = point && pointAud(point, rates);
    return price ? [{ ...price, offerId: offer.id, shop: offer.shop }] : [];
  });
  return offers.sort((a, b) => a.total - b.total || a.price - b.price)[0] ?? null;
}
