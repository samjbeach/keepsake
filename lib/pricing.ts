import type { Point } from './model.ts';

export type Rates = Record<string, { rate: number; date: string }>;
export function pointAud(point: Point, rates: Rates = {}) {
  const rate = point.currency === 'AUD' ? 1 : point.audRate ?? rates[point.currency]?.rate;
  if (!rate || !Number.isFinite(rate)) return null;
  return { price: point.price * rate, total: (point.price + (point.shipping ?? 0)) * rate, estimated: point.currency !== 'AUD' };
}
/** $279.95, or $549 when there are no cents to show. */
export function aud(value: number) {
  const cents = Math.round(value * 100) % 100 ? 2 : 0;
  return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: cents, maximumFractionDigits: cents }).format(value);
}
export const money = (value: number, currency: string) => new Intl.NumberFormat('en-AU', { style: 'currency', currency, currencyDisplay: 'code' }).format(value);
