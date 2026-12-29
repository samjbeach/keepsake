// Checks what the importer makes of the ways shops publish prices. Run with: npm test
import { createServer } from 'vite';
const server = await createServer({ configFile: false, logLevel: 'error', resolve: { alias: { '@': process.cwd() } }, server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true } });
const { extractProduct, readPrice } = await server.ssrLoadModule('/lib/importer.ts');

let checks = 0, failed = 0;
function same(what, got, want) {
  checks++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.log(`FAIL ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
}
const MAT = 'https://shop.com.au/products/mat';
const read = (nodes, url = MAT, meta = {}) => extractProduct([].concat(nodes), meta, 'Page title', url);
const price = (...a) => { const p = read(...a); return [p.price, p.currency]; };
const offer = (price, more = {}) => ({ '@type': 'Offer', price, priceCurrency: 'AUD', ...more });
const product = (offers, more = {}) => ({ '@type': 'Product', name: 'Mat', offers, ...more });

// How the number is written
for (const [raw, want] of [[239.95, 239.95], ['239.95', 239.95], ['1,299.00', 1299], ['1,299', 1299], ['$1,299.00', 1299], ['A$89', 89], ['AUD 89.50', 89.5], ['89 USD', 89], ['1.299,00', 1299], ['12,50', 12.5], ['1 299,00', 1299], ['1,234,567.8', 1234567.8],
  ['From $199', null], ['199 - 239', null], ['Sold out', null], ['', null], [null, null], [0, null], ['0.00', null], ['-5', null], ['2e9', null], [NaN, null], [Infinity, null]]) same(`price ${raw}`, readPrice(raw), want);

// One version
same('single offer', price(product(offer('239.95'))), [239.95, 'AUD']);
same('offer in a list', price(product([offer(239.95)])), [239.95, 'AUD']);
same('inside @graph', price({ '@graph': [{ '@type': 'WebPage' }, product(offer('239.95'))] }), [239.95, 'AUD']);
same('no data, only page tags', price([], MAT, { 'og:price:amount': '1,299.00', 'og:price:currency': 'AUD' }), [1299, 'AUD']);
same('product without a price falls back to page tags', price(product(undefined), MAT, { 'product:price:amount': '89.00', 'product:price:currency': 'AUD' }), [89, 'AUD']);
same('nothing at all', [read([]).name, read([]).price], ['Page title', null]);

// Shopify: a group with sizes and colours inside it
const V = (id, name, cost) => ({ '@type': 'Product', '@id': `/products/mat?variant=${id}#variant`, name, image: `https://shop.com.au/${id}.jpg`, offers: offer(cost, { '@id': `/products/mat?variant=${id}#offer`, url: `${MAT}?variant=${id}` }) });
const group = (...hasVariant) => ({ '@type': 'ProductGroup', '@id': '/products/mat#product', name: 'Mat', url: MAT, hasVariant });
const sizes = group(V('1', 'Mat - Regular', '199.95'), V('2', 'Mat - Wide', '239.95'));
{ const p = read(sizes, `${MAT}?variant=2`); same('link names the size', [p.name, p.price, p.currency, p.image], ['Mat - Wide', 239.95, 'AUD', 'https://shop.com.au/2.jpg']); }
{ const p = read(sizes, `https://shop.com.au/collections/sleep/products/mat?variant=1`); same('same size through a collection page', [p.name, p.price], ['Mat - Regular', 199.95]); }
{ const p = read(sizes); same('no size named: gives the range, not a guess', [p.name, p.price, p.warning.replace(/\s/g, ' ')], ['Mat', null, 'Versions of this product cost AUD 199.95 to AUD 239.95.']); }
same('unknown size: no guess', price(sizes, `${MAT}?variant=9`)[0], null);
same('every colour costs the same', price(group(V('1', 'Mat - Red', '89'), V('2', 'Mat - Blue', '89.00'))), [89, 'AUD']);
same('short version names keep the product name', read(group(V('1', 'Regular', '1'), V('2', 'Wide', '2')), `${MAT}?variant=2`).name, 'Mat - Wide');
same('older themes: one offer per size', price(product([offer('199.95', { url: `${MAT}?variant=1` }), offer('239.95', { url: `${MAT}?variant=2` })]), `${MAT}?variant=2`), [239.95, 'AUD']);

// WooCommerce: prices in a list, with the crossed-out one marked
const spec = (cost, more = {}) => ({ '@type': 'UnitPriceSpecification', price: cost, priceCurrency: 'AUD', ...more });
same('price only in a list', price(product([{ '@type': 'Offer', priceSpecification: [spec('239.95')] }])), [239.95, 'AUD']);
same('on sale: takes the sale price', price(product([{ '@type': 'Offer', priceSpecification: [spec('199.95'), spec('239.95', { priceType: 'https://schema.org/ListPrice' })] }])), [199.95, 'AUD']);
same('on sale, listed the other way round', price(product([{ '@type': 'Offer', priceSpecification: [spec('239.95', { priceType: 'https://schema.org/ListPrice' }), spec('199.95')] }])), [199.95, 'AUD']);
same("skips a members' price", price(product([{ '@type': 'Offer', priceSpecification: [spec('179', { validForMemberTier: { name: 'Gold' } }), spec('239.95')] }])), [239.95, 'AUD']);
{ const p = read(product([{ '@type': 'AggregateOffer', lowPrice: '199.95', highPrice: '239.95', offerCount: 4, priceCurrency: 'AUD' }])); same('range', [p.price, p.warning.replace(/\s/g, ' ')], [null, 'Versions of this product cost AUD 199.95 to AUD 239.95.']); }
same('range with equal ends', price(product({ '@type': 'AggregateOffer', lowPrice: '89', highPrice: '89', offerCount: 4, priceCurrency: 'AUD' })), [89, 'AUD']);
same('"from" price is not exact', price(product({ '@type': 'AggregateOffer', lowPrice: '89', offerCount: 4, priceCurrency: 'AUD' }))[0], null);

// Pages that describe more than one product
const other = { '@type': 'Product', name: 'Pump', url: 'https://shop.com.au/products/pump', offers: offer('49') };
same('ignores related products', [read([other, product(offer('239.95'), { url: MAT })]).name, ...price([other, product(offer('239.95'), { url: MAT })])], ['Mat', 239.95, 'AUD']);
same('the same product described twice', price([product(offer('239.95')), product(offer('239.95'))]), [239.95, 'AUD']);
same('several products, none matching the address: no guess', price([other, { ...other, name: 'Tent', url: 'https://shop.com.au/products/tent' }])[0], null);
same('two currencies: no guess', price(product([offer('10'), offer('10', { priceCurrency: 'USD' })])), [null, '']);

await server.close();
console.log(failed ? `${failed} of ${checks} checks failed` : `${checks} checks pass`);
process.exit(failed ? 1 : 0);
