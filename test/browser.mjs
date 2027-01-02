// Drives the built app in a phone-sized Chromium. Build first, then: node test/browser.mjs [part of a check's name]
// Needs Playwright, which isn't one of Keepsake's dependencies: npm i --no-save playwright && npx playwright install chromium
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import relay from '../worker/import-relay.js';
const { chromium } = createRequire(import.meta.url)('playwright');

// The relay runs on Cloudflare, which adds this to the standard crypto.
crypto.subtle.timingSafeEqual ??= timingSafeEqual;
const stubs = new Map(), shopsFor = (app, answer) => stubs.set(app, answer);
/** Runs the relay's own code for one page. The shops it fetches from are made up, one set per check. */
async function useRelay(page, app, env = { KEEPSAKE_KEY: 'a-long-enough-secret', ALLOWED_ORIGIN: app }) {
  await page.route('https://relay.workers.dev/**', async r => {
    const q = r.request(), res = await calls.run(app, () => relay.fetch(new Request(q.url(), { method: q.method(), headers: { ...q.headers(), origin: new URL(app).origin }, body: q.postData() ?? undefined }), env));
    await r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
}
const calls = new AsyncLocalStorage();
globalThis.fetch = async link => stubs.get(calls.getStore())(String(link));

const dist = new URL('../dist/', import.meta.url).pathname, types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const serve = () => new Promise(done => {
  const state = { down: false }, server = createServer((q, r) => {
    if (state.down) { r.destroy(); return; }
    try { const file = q.url.split('?')[0].slice(1) || 'index.html', body = readFileSync(join(dist, file)); r.writeHead(200, { 'content-type': types[extname(file)] ?? 'text/plain' }); r.end(body); } catch { r.writeHead(404); r.end(); }
  }).listen(0, () => done({ url: `http://localhost:${server.address().port}/`, state, stop: () => { server.closeAllConnections(); server.close(); } }));
});

// ---------- sample data, in the shape version 1 saved it ----------
const uid = () => crypto.randomUUID(), ago = days => new Date(Date.now() - days * 864e5).toISOString();
const shop = (name, url, ...points) => ({ id: uid(), shop: name, url, history: points.map(([price, days]) => ({ id: uid(), price, currency: 'AUD', shipping: 0, audRate: 1, at: ago(days), source: 'import' })) });
const item = (name, more = {}) => ({ id: uid(), name, image: '', notes: '', tags: [], projectId: null, archivedAt: null, pinned: false, offers: [], revision: 1, createdAt: ago(20), ...more });
const project = (name, more = {}) => ({ id: uid(), name, revision: 1, createdAt: ago(30), ...more });
function sample() {
  const mats = project('Camp mattress'), empty = project('Water filter');
  return { projects: [mats, empty], items: [
    item('Exped MegaMat', { projectId: mats.id, offers: [shop('Tentworld', 'https://www.tentworld.com.au/a', [429, 9])] }),
    item('Ether Light', { projectId: mats.id, offers: [shop('Wild Earth', 'https://www.wildearth.com.au/a', [319, 9])] }),
    item('Jetboil MiniMo', { tags: ['camping'], pinned: true, offers: [shop('Snowys', 'https://www.snowys.com.au/c', [279.95, 50], [249.95, 8])] }),
    item('Garmin inReach', { tags: ['safety'], offers: [shop('JB Hi-Fi', 'https://www.jbhifi.com.au/d', [649, 30], [549, 4])] }),
    item('Petzl Headlamp', { tags: ['camping'], archivedAt: ago(40) }), item('Osprey Exos 58', { archivedAt: ago(80) }),
  ] };
}
const now = () => new Date().toISOString(), kit = (name, lines) => ({ id: uid(), name, ground: 0, lines, revision: 1, createdAt: now() });
const find = (d, name) => [...d.items, ...d.projects].find(x => x.name.startsWith(name)).id;
const withKits = (d = sample()) => ({ ...d, kits: [kit('Hike', [find(d, 'Osprey'), find(d, 'Petzl'), find(d, 'Camp mattress')]), kit('Drive', [find(d, 'Petzl'), find(d, 'Camp mattress'), find(d, 'Jetboil')])] });

// ---------- helpers ----------
const read = page => page.evaluate(() => new Promise((done, fail) => { const r = indexedDB.open('keepsake-wishlist'); r.onerror = () => fail(r.error); r.onsuccess = () => { const db = r.result, out = { version: db.version }, names = [...db.objectStoreNames], t = db.transaction(names); for (const n of names) { const q = t.objectStore(n).getAll(); q.onsuccess = () => { out[n] = q.result; }; } t.oncomplete = () => { db.close(); done(out); }; }; }));
const fill = (page, data) => page.evaluate(data => new Promise(done => { const r = indexedDB.open('keepsake-wishlist'); r.onsuccess = () => { const db = r.result, t = db.transaction([...db.objectStoreNames], 'readwrite'); for (const n of db.objectStoreNames) for (const row of data[n] ?? []) t.objectStore(n).put(row); t.oncomplete = () => { db.close(); done(); }; }; }), data);
const fillV1 = (page, data) => page.evaluate(data => new Promise((done, fail) => { const r = indexedDB.open('keepsake-wishlist', 1); r.onerror = () => fail(r.error); r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('projects', { keyPath: 'id' }); }; r.onsuccess = () => { const db = r.result, t = db.transaction(['items', 'projects'], 'readwrite'); for (const n of ['items', 'projects']) for (const row of data[n]) t.objectStore(n).put(row); t.oncomplete = () => { db.close(); done(); }; }; }), data);
const until = async (check, what) => { for (let n = 0; n < 60; n++) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); } assert.fail(`timed out: ${what}`); };
const settle = page => page.waitForTimeout(480); // sheets and glides
const h1 = page => page.locator('h1').innerText();
const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const row = (page, name) => page.locator('#scr .rw[data-g]', { hasText: name });
const sheet = page => page.locator('dialog .pane:not([hidden])').first();
const toast = (page, text) => page.locator('#toast.on', { hasText: text }).waitFor({ timeout: 3000 });
const isOpen = page => page.locator('dialog').evaluate(d => d.open);

const checks = {
  async 'a version 1 list upgrades in place'({ page, url }) {
    const before = sample();
    await page.route('**/*.js', r => r.abort()); await page.goto(url); await fillV1(page, before); // before any of the app runs
    await page.unroute('**/*.js'); await page.reload(); await page.locator('h1').waitFor();
    assert.equal(await h1(page), 'Caught your eye');
    const after = await read(page);
    assert.equal(after.version, 2); assert.deepEqual(after.kits, []);
    for (const n of ['items', 'projects']) for (const was of before[n]) assert.deepEqual(after[n].find(x => x.id === was.id), was, `${was.name} is untouched`);
    assert.match(await row(page, 'Water filter').innerText(), /Placeholder/); assert.match(await row(page, 'Camp mattress').innerText(), /2 options[\s\S]*from \$319/);
    await button(page, 'Owned').click(); await settle(page); assert.equal(await page.locator('.shelf button').count(), 2);
  },

  async 'placeholder, options, got it, undo'({ page, start }) {
    await start(withKits());
    await row(page, 'Water filter').locator('.op').click(); await settle(page);
    await button(sheet(page), 'Hike').click();
    for (const name of ['Sawyer Squeeze', 'Katadyn BeFree']) { await sheet(page).getByLabel('Add an option by name or link').fill(name); await button(sheet(page), 'Add').click(); await sheet(page).locator('.opt', { hasText: name }).waitFor(); }
    await sheet(page).locator('.opt', { hasText: 'Katadyn' }).locator('.to').click(); await settle(page); await button(sheet(page), 'Got it').click(); await toast(page, 'Got it');
    let d = await read(page); const filter = d.projects.find(p => p.name === 'Water filter');
    assert.equal(filter.chosenId, d.items.find(i => i.name.startsWith('Katadyn')).id); assert.ok(d.items.find(i => i.name.startsWith('Katadyn')).archivedAt);
    assert.equal(await row(page, 'Water filter').count(), 0);
    await button(page, 'Undo').click(); await row(page, 'Water filter').waitFor();
    d = await read(page); assert.equal(d.projects.find(p => p.name === 'Water filter').chosenId ?? null, null); assert.equal(d.items.find(i => i.name.startsWith('Katadyn')).archivedAt, null);
  },

  async 'decided against: kept, remembered, reconsidered'({ page, start }) {
    await start(withKits());
    await row(page, 'Jetboil').locator('.op').click(); await settle(page); await sheet(page).getByLabel('Notes').fill('For Tassie');
    await button(sheet(page), 'Decided against').click(); await settle(page); assert.match(await sheet(page).innerText(), /Decided against Jetboil MiniMo/);
    await sheet(page).getByLabel('Why?').fill('Too heavy'); await page.keyboard.press('Enter'); await toast(page, 'Decided against Jetboil MiniMo. It’s out of Drive'); await settle(page);
    let jet = (await read(page)).items.find(i => i.name.startsWith('Jetboil')); assert.ok(jet.passedAt); assert.equal(jet.passedWhy, 'Too heavy'); assert.equal(jet.notes, 'For Tassie'); assert.equal(await isOpen(page), false); assert.equal(await row(page, 'Jetboil').count(), 0);
    // Coming across it again.
    await button(page, 'Save something').click(); await settle(page); await sheet(page).getByLabel('Paste a link, or just name it').fill('https://www.snowys.com.au/c?utm_source=ad'); assert.match(await sheet(page).innerText(), /decided against it[\s\S]*Decided against today: Too heavy/);
    await page.keyboard.press('Escape'); await settle(page);
    await button(page, 'Search').click(); await settle(page); await sheet(page).getByLabel('Search everything').fill('heavy'); assert.equal(await sheet(page).locator('.rw').count(), 1); await page.keyboard.press('Escape'); /* clears the search */ await page.keyboard.press('Escape'); await settle(page);
    await button(page, '1 thing you decided against').click(); await settle(page); await sheet(page).locator('.op').click(); await settle(page); assert.match(await sheet(page).innerText(), /You decided against this today/); assert.equal(await button(sheet(page), 'Got it').count(), 0);
    await button(sheet(page), 'Consider it again').click(); await until(async () => await button(sheet(page), 'Got it').count() === 1, 'it can be chosen again'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle(page); await row(page, 'Jetboil').waitFor();
  },

  async 'decided against: an option, a whole project, several at once'({ page, start }) {
    await start(withKits());
    await row(page, 'Camp mattress').locator('.op').click(); await settle(page); await sheet(page).locator('.opt .to', { hasText: 'Exped' }).click(); await settle(page); await button(sheet(page), 'Decided against').click(); await settle(page); await sheet(page).locator('.sf button').click(); await settle(page);
    assert.match(await sheet(page).innerText(), /1 option[\s\S]*Decided against\s*Exped MegaMat/); assert.equal(await page.locator('.opt').count(), 1);
    await button(sheet(page), 'Decided against all of them').click(); await settle(page); await sheet(page).locator('.sf button').click(); await settle(page); assert.equal(await row(page, 'Camp mattress').count(), 0); assert.ok((await read(page)).projects.find(p => p.name === 'Camp mattress').passedAt);
    await button(page, 'Undo').click(); await row(page, 'Camp mattress').waitFor();
    // Several at once.
    await button(page, 'Select').click(); for (const n of ['Jetboil', 'Garmin']) await row(page, n).locator('.op').click(); await button(page, 'Next').click(); await settle(page); await button(sheet(page), 'Decided against these').click(); await settle(page); await sheet(page).locator('.sf button').click(); await toast(page, 'Decided against 2 things'); await settle(page); assert.equal(await page.locator('#bar.sel').count(), 0); await button(page, '3 things you decided against').waitFor(); assert.equal((await read(page)).items.filter(i => i.passedAt).length, 3);
  },

  async 'the last missing thing completes a kit'({ page, start }) {
    await start(withKits());
    await button(page, 'Kits').click(); await settle(page); assert.equal(await h1(page), 'Your kits');
    await page.locator('.tray', { hasText: 'Hike' }).click(); await settle(page);
    assert.match(await page.locator('.hero p').innerText(), /2 of 3 here. About \$319 to go/);
    await button(page, 'Got Camp mattress').click(); await settle(page); assert.match(await sheet(page).innerText(), /Which one did you get\?/);
    await sheet(page).locator('.opt', { hasText: 'Ether Light' }).getByRole('button', { name: 'Got this one' }).click(); await toast(page, 'Hike is complete'); await settle(page);
    assert.equal(await page.locator('.hero.full').count(), 1); assert.equal(await page.locator('.hero .tl.have').count(), 3);
    await button(page, 'You have Ether Light. Undo').click(); await toast(page, 'Back in Finds'); assert.equal(await page.locator('.hero.full').count(), 0);
  },

  async 'Back closes sheets one at a time, then leaves the kit'({ page, start }) {
    await start(withKits());
    await button(page, 'Kits').click(); await settle(page); await page.locator('.tray', { hasText: 'Drive' }).click(); await settle(page);
    await row(page, 'Jetboil').locator('.op').click(); await settle(page); await button(page, 'Name, tags, picture and more').click(); await settle(page); await button(page, 'Change').click(); await settle(page);
    assert.match(await sheet(page).innerText(), /^Picture/);
    await page.keyboard.press('Escape'); assert.equal(await sheet(page).locator('h2').innerText(), 'Details');
    await page.keyboard.press('Escape'); assert.match(await sheet(page).innerText(), /Jetboil MiniMo/);
    await page.keyboard.press('Escape'); assert.equal(await isOpen(page), false); await settle(page);
    assert.equal(await h1(page), 'Drive'); await page.goBack(); await settle(page); assert.equal(await h1(page), 'Your kits'); await page.goBack(); await settle(page); assert.equal(await h1(page), 'Caught your eye');
  },

  async 'pulling a sheet down closes it and keeps what you typed'({ page, start }) {
    await start(sample());
    await row(page, 'Jetboil').locator('.op').click(); await settle(page);
    await sheet(page).getByLabel('Notes').fill('Orange <b>one</b> & "lid"');
    const grab = await page.locator('.grab').boundingBox(), x = grab.x + grab.width / 2;
    await page.mouse.move(x, grab.y + 10); await page.mouse.down(); await page.mouse.move(x, grab.y + 90, { steps: 4 }); await page.mouse.move(x, grab.y + 260, { steps: 4 }); await page.mouse.up();
    await until(async () => !(await isOpen(page)), 'the sheet closes');
    await until(async () => (await read(page)).items.some(i => i.notes === 'Orange <b>one</b> & "lid"'), 'the note is saved');
  },

  async 'saving by name, by link, and twice'({ page, start }) {
    await start(withKits());
    const field = () => sheet(page).getByLabel('Paste a link, or just name it');
    await button(page, 'Save something').click(); await settle(page);
    assert.equal(await field().evaluate(e => e === document.activeElement), true, 'ready to type');
    await field().fill('Camp pillow <img src=x onerror=alert(1)>'); await sheet(page).getByLabel('Why it caught your eye').fill('Jo’s was good'); await button(sheet(page), 'Hike').click(); await button(sheet(page), 'Save placeholder').click(); await toast(page, 'Camp pillow'); await settle(page);
    let d = await read(page), made = d.projects.find(p => p.name.startsWith('Camp pillow')); assert.ok(d.kits.find(k => k.name === 'Hike').lines.includes(made.id)); assert.equal(await page.locator('img[src=x]').count(), 0); assert.equal(made.notes, 'Jo’s was good'); assert.match(await row(page, 'Camp pillow').innerText(), /Jo’s was good\s*Placeholder, in 1 kit, saved\stoday/);
    await button(page, 'Save something').click(); await settle(page); await field().fill('https://www.bcf.com.au/p/nemo-fillo-pillow?utm_source=x');
    assert.equal(await sheet(page).getByLabel('Name', { exact: true }).inputValue(), 'Nemo fillo pillow');
    await sheet(page).getByLabel('Price at Bcf').fill('$59.95'); await sheet(page).locator('.ch', { hasText: 'Camp pillow' }).click(); await button(sheet(page), 'Add option').click(); await toast(page, 'Nemo fillo pillow added'); await settle(page);
    d = await read(page); const nemo = d.items.find(i => i.name.startsWith('Nemo')); assert.equal(nemo.projectId, made.id); assert.equal(nemo.offers[0].url, 'https://www.bcf.com.au/p/nemo-fillo-pillow'); assert.equal(nemo.offers[0].history[0].price, 59.95);
    await button(page, 'Save something').click(); await settle(page); await field().fill('https://www.bcf.com.au/p/nemo-fillo-pillow'); await button(sheet(page), 'Open it').click(); await settle(page); assert.match(await sheet(page).innerText(), /Nemo fillo pillow/);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle(page);
    await button(page, 'Save something').click(); await settle(page); await field().fill('Esky'); await button(sheet(page), 'Have it').click(); await button(sheet(page), 'Add to Owned').click(); await toast(page, 'Esky saved'); await settle(page); assert.match(await h1(page), /^3 things you own/);
  },

  async 'says what you already have, and what you turned down'({ page, start }) {
    const d = sample(); Object.assign(d.items.find(i => i.name.startsWith('Jetboil')), { passedAt: ago(60), passedWhy: 'Too heavy' }); d.items.push(item('Nitecore headlamp')); await start(d);
    await button(page, 'Save something').click(); await settle(page); const field = sheet(page).getByLabel('Paste a link, or just name it');
    await field.fill('https://www.bcf.com.au/p/ledlenser-head-torch'); assert.match(await sheet(page).innerText(), /You already have something like this\.\s*Petzl Headlamp\s*Yours/); assert.doesNotMatch(await sheet(page).innerText(), /decided against/);
    await button(sheet(page), 'Have it').click(); assert.doesNotMatch(await sheet(page).innerText(), /already have/); await button(sheet(page), 'Want it').click();
    await field.fill('https://www.bcf.com.au/p/jetboil-minimo-carbon'); assert.match(await sheet(page).innerText(), /You decided against something like this\.\s*Jetboil MiniMo\s*Decided against in \w+: Too heavy/);
    await field.fill('Petzl'); assert.equal(await sheet(page).locator('.rw').count(), 1, 'nothing is listed twice'); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Nitecore').locator('.op').click(); await settle(page); await button(sheet(page), 'You already have Petzl Headlamp').click(); await settle(page); assert.match(await sheet(page).innerText(), /Yours since/);
  },

  async 'sharing from Chrome'({ page, start, url }) {
    await start(sample());
    await page.goto(`${url}?title=${encodeURIComponent('Nemo Fillo Pillow | Snowys Outdoors')}&text=${encodeURIComponent('https://www.snowys.com.au/fillo')}`); await sheet(page).waitFor(); await settle(page);
    assert.equal(await sheet(page).getByLabel('Name', { exact: true }).inputValue(), 'Nemo Fillo Pillow'); assert.equal(new URL(page.url()).search, '');
    await button(sheet(page), 'Save find').click(); await toast(page, 'Nemo Fillo Pillow saved'); assert.ok((await read(page)).items.some(i => i.offers[0]?.url === 'https://www.snowys.com.au/fillo'));
    await page.goto(`${url}?text=${encodeURIComponent('https://www.snowys.com.au/c')}`); await sheet(page).waitFor(); assert.match(await sheet(page).innerText(), /already saved/);
    await page.goto(`${url}?text=thermos`); await sheet(page).waitFor(); assert.equal(await sheet(page).locator('input').first().inputValue(), 'thermos');
  },

  async 'the relay fills in links and re-checks prices'({ page, start, url }) {
    // Runs the relay's own code. Only the shops it would fetch from are made up.
    const asked = [], env = { KEEPSAKE_KEY: 'a-long-enough-secret', ALLOWED_ORIGIN: `${url}keepsake/` };
    shopsFor(url, link => { asked.push(link); if (link.endsWith('/fillo')) return new Response(null, { status: 302, headers: { location: `${link}-pillow` } }); if (link.includes('tentworld')) return new Response('no', { status: 403 }); const price = link.includes('snowys.com.au/c') ? 199 : link.includes('jbhifi') ? 549 : 59; return new Response(`<title>Nemo Fillo</title><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'Nemo Fillo', image: 'https://cdn.shop.com/p.png', offers: { '@type': 'Offer', price, priceCurrency: 'AUD' } })}</script>`, { headers: { 'content-type': 'text/html' } }); });
    await useRelay(page, url, env);
    await start(sample()); assert.equal(asked.length, 0, 'nothing is sent anywhere without a relay');
    await button(page, 'Settings and backup').click(); await settle(page); await sheet(page).getByLabel('Relay address').fill('https://relay.workers.dev'); await sheet(page).getByLabel('Key', { exact: true }).fill('a-long-enough-secret'); await button(sheet(page), 'Save').click();
    await until(async () => (await read(page)).items.find(i => i.name.startsWith('Jetboil')).offers[0].history.length === 3, 'the new price is recorded');
    await page.keyboard.press('Escape'); await settle(page);
    const d = await read(page), jet = d.items.find(i => i.name.startsWith('Jetboil')), garmin = d.items.find(i => i.name.startsWith('Garmin'));
    assert.equal(jet.offers[0].history.at(-1).price, 199); assert.equal(garmin.offers[0].history.length, 2); assert.ok(garmin.offers[0].checkedAt);
    assert.equal(d.items.find(i => i.name === 'Ether Light').offers[0].history.length, 1, 'an implausible price is not recorded');
    assert.match(await row(page, 'Jetboil').innerText(), /\$199\s*lowest \$199/);
    await button(page, 'Save something').click(); await settle(page); await sheet(page).getByLabel('Paste a link, or just name it').fill('https://www.bcf.com.au/fillo');
    await until(async () => await sheet(page).getByLabel('Name', { exact: true }).inputValue() === 'Nemo Fillo', 'the page fills in the name'); assert.equal(await sheet(page).locator('#price').inputValue(), '59');
    await button(sheet(page), 'Save find').click(); await toast(page, 'saved'); { const nemo = (await read(page)).items.find(i => i.name === 'Nemo Fillo'); assert.equal(nemo.image, 'https://cdn.shop.com/p.png'); assert.equal(nemo.offers[0].url, 'https://www.bcf.com.au/fillo'); }
    const n = asked.length; await page.reload(); await page.waitForTimeout(2200); assert.equal(asked.filter((x, i) => i >= n && x.includes('snowys')).length, 0, 'not again the same day');
    await button(page, 'Settings and backup').click(); await settle(page); assert.match(await sheet(page).innerText(), /1 shop couldn’t be read|2 shops couldn’t be read/);
    for (const [key, text] of [['a-different-secret-now', /didn’t accept the key/], ['short', /KEEPSAKE_KEY of 16/]]) { env.KEEPSAKE_KEY = key; await button(sheet(page), 'Check now').click(); await until(async () => text.test(await sheet(page).innerText()), `explains ${text}`); }
  },

  async 'flags prices only you can check'({ page, start, url }) {
    const typed = (...a) => { const o = shop(...a); o.history.forEach(p => { p.source = 'manual'; }); return o; }, flag = name => row(page, name).locator('.flag'), mats = project('Mats');
    shopsFor(url, link => link.includes('blocked') ? new Response('no', { status: 403 }) : new Response(`<title>Good</title><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'Good', offers: { '@type': 'Offer', price: 50, priceCurrency: 'AUD' } })}</script>`, { headers: { 'content-type': 'text/html' } })); await useRelay(page, url);
    const market = typed('Market', 'https://x.com.au/', [30, 20]); market.url = '';
    await start({ projects: [mats], items: [item('Good', { offers: [typed('Fine', 'https://www.fine.com.au/a', [50, 20])] }), item('Stove', { offers: [typed('Blocked', 'https://www.blocked.com.au/a', [100, 20])] }), item('Unpriced', { offers: [typed('Blocked', 'https://www.blocked.com.au/b')] }), item('Stall', { offers: [market] }), item('Thin mat', { projectId: mats.id, offers: [typed('Blocked', 'https://www.blocked.com.au/c', [80, 20])] })] });
    const tall = () => page.locator('#scr .rw').evaluateAll(rows => rows.map(r => [r.querySelector('b').textContent, r.offsetHeight]).sort()), before = await tall();
    assert.equal(await page.locator('.flag').count(), 0, 'without a relay every price is yours to check, so none stands out');
    await page.evaluate(() => localStorage.setItem('keepsake.import.v1', JSON.stringify({ endpoint: 'https://relay.workers.dev/', key: 'a-long-enough-secret' }))); await page.reload();
    for (const n of ['Stove', 'Unpriced', 'Stall', 'Mats']) { await flag(n).waitFor(); assert.equal(await flag(n).getAttribute('aria-label'), 'Check price yourself', n); assert.equal(await flag(n).innerText(), '', 'no words in the list'); } assert.equal(await flag('Good').count(), 0);
    assert.deepEqual(await tall(), before, 'a flag never makes a row taller');
    await row(page, 'Mats').locator('.op').click(); await settle(page); assert.equal(await sheet(page).locator('.opt .flag.due').count(), 1); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Stall').locator('.op').click(); await settle(page); assert.match(await sheet(page).innerText(), /Keepsake can’t check Market for you\. The price is from 3 weeks ago\.[\s\S]*There’s no link to read\./); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Unpriced').locator('.op').click(); await settle(page); assert.match(await sheet(page).innerText(), /Keepsake can’t check Blocked for you\. There’s no price yet\./); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Stove').locator('.op').click(); await settle(page); assert.match(await sheet(page).innerText(), /Keepsake can’t check Blocked for you[\s\S]*The shop blocked the relay \(403\)\./);
    await button(sheet(page), 'Update').click(); await settle(page); await button(sheet(page), 'Save').click(); await settle(page); await page.keyboard.press('Escape'); await settle(page); assert.equal(await flag('Stove').getAttribute('aria-label'), 'Price from today', 'quiet once you’ve looked, even at the same price'); assert.equal(await page.locator('#scr .flag.due').count(), 3);
    // Known straight away for something new.
    await button(page, 'Save something').click(); await settle(page); await sheet(page).getByLabel('Paste a link, or just name it').fill('https://www.blocked.com.au/new-kettle'); await until(async () => /The shop blocked the relay/.test(await sheet(page).innerText()), 'it says why'); await button(sheet(page), 'Save find').click(); await toast(page, 'saved'); await settle(page); assert.equal(await flag('New kettle').getAttribute('aria-label'), 'Check price yourself');
  },

  async 'awkward shop pages'({ page, start, url }) {
    const ld = body => `<script type="application/ld+json">${body}</script>`, pages = {
      'www.newline.com.au': `<title>Mat</title>${ld('{"@type":"Product","name":"Mat","description":"Two\nlines","offers":{"@type":"Offer","price":"90","priceCurrency":"AUD"}}')}`,
      'www.tagged.com.au': `<title itemprop="name">Stove | Tagged</title>${ld('{"@type":"Organization"}')}<div itemscope itemtype="http://schema.org/Product"><span itemprop="name">Stove</span><span itemprop="offers" itemscope itemtype="http://schema.org/Offer"><meta itemprop="priceCurrency" content="AUD"/><meta itemprop="price" content="90.00"/><div itemprop="priceSpecification" itemscope itemtype="http://schema.org/UnitPriceSpecification"><meta itemprop="price" content="150"></div></span></div>`,
      'www.busy.com.au': '<title>Server Busy</title>', 'www.shell.com.au': '<title>Home Page - Shell</title>',
    };
    shopsFor(url, link => new Response(pages[new URL(link).hostname], { headers: { 'content-type': 'text/html' } })); await useRelay(page, url); await page.addInitScript(() => localStorage.setItem('keepsake.import.v1', JSON.stringify({ endpoint: 'https://relay.workers.dev/', key: 'a-long-enough-secret' })));
    await start({ projects: [], items: Object.keys(pages).map(h => item(h, { offers: [shop(h, `https://${h}/p`, [100, 9])] })) });
    const last = async h => (await read(page)).items.find(i => i.name === h).offers[0].history.at(-1).price;
    await until(async () => await last('www.newline.com.au') === 90 && await last('www.tagged.com.au') === 90, 'both prices are read');
    for (const [h, why] of [['www.busy.com.au', 'The shop blocked the relay.'], ['www.shell.com.au', 'only shows its products inside a real browser']]) { await row(page, h).locator('.op').click(); await settle(page); await button(sheet(page), 'Check now').click(); await toast(page, why); await page.keyboard.press('Escape'); await settle(page); assert.equal(await last(h), 100); }
  },

  async 'back up, lose everything, restore'({ page, start }) {
    const all = withKits(); await start(all);
    await button(page, 'Settings and backup').click(); await settle(page);
    const [download] = await Promise.all([page.waitForEvent('download'), button(sheet(page), 'Back up now').click()]), file = await download.path();
    const strip = d => JSON.stringify(['items', 'projects', 'kits'].map(k => d[k].map(x => [x.id, x.name, x.projectId, x.lines, x.offers?.length]).sort()));
    const was = await read(page);
    await page.evaluate(() => new Promise(done => { const r = indexedDB.open('keepsake-wishlist'); r.onsuccess = () => { const db = r.result, t = db.transaction([...db.objectStoreNames], 'readwrite'); for (const n of db.objectStoreNames) t.objectStore(n).clear(); t.oncomplete = () => { db.close(); done(); }; }; }));
    await page.reload(); await page.locator('h1').waitFor(); assert.equal(await h1(page), 'What’s caught your eye?');
    await button(page, 'Restore a backup').click(); await settle(page); await page.setInputFiles('input[type=file]', file); await sheet(page).getByRole('alert').getByRole('button', { name: 'Restore' }).click(); await toast(page, 'Restored 8 things and 2 kits');
    assert.equal(strip(await read(page)), strip(was));
    const v1 = join(mkdtempSync(join(tmpdir(), 'keepsake-')), 'v1.json'); writeFileSync(v1, JSON.stringify({ format: 'keepsake', version: 1, exportedAt: now(), ...sample() }));
    await settle(page); await button(page, 'Settings and backup').click(); await settle(page); await page.setInputFiles('input[type=file]', v1); await button(sheet(page), 'Replace everything').click(); await toast(page, 'Restored 8 things'); assert.equal((await read(page)).kits.length, 0);
  },

  async 'choosing from a shortlist without buying'({ page, start }) {
    await start(withKits()); const opt = name => sheet(page).locator('.opt', { hasText: name }), list = async () => (await read(page)).projects.find(p => p.name === 'Camp mattress');
    await row(page, 'Camp mattress').locator('.op').click(); await settle(page); assert.equal(await sheet(page).getByRole('button', { name: 'Got this one' }).count(), 0); await opt('Exped').getByRole('button', { name: 'Choose this one' }).click(); await toast(page, 'You chose Exped MegaMat for Camp mattress'); await settle(page);
    // It's an ordinary find now, and stands in the shortlist's place in its kits.
    assert.equal(await row(page, 'Camp mattress').count(), 0); assert.match(await row(page, 'Exped MegaMat').innerText(), /in 2 kits[\s\S]*\$429/); assert.equal((await read(page)).items.find(i => i.name === 'Exped MegaMat').archivedAt, null);
    await button(page, 'Kits').click(); await settle(page); await page.locator('.tray', { hasText: 'Hike' }).click(); await settle(page); assert.match(await page.locator('#scr').innerText(), /About \$429 to go[\s\S]*Exped MegaMat\s*Camp mattress, chosen/);
    await page.getByRole('button', { name: 'Got Exped MegaMat' }).click(); await toast(page, 'Hike is complete'); await button(page, 'Undo').click(); await until(async () => /to go/.test(await page.locator('#scr').innerText()), 'and back');
    // The shortlist is a tap away, with everything on it.
    await row(page, 'Exped MegaMat').locator('.op').click(); await settle(page); await button(sheet(page), 'Chosen from 2 options for Camp mattress').click(); await settle(page); assert.match(await sheet(page).innerText(), /You chose Exped MegaMat/); assert.match(await sheet(page).locator('.opt').first().innerText(), /Your choice/); assert.equal(await sheet(page).getByLabel('Add an option by name or link').count(), 0);
    await button(sheet(page), 'Keep looking').click(); await until(async () => (await list()).chosenId === null, 'it is open again'); await sheet(page).getByLabel('Add an option by name or link').waitFor(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle(page); assert.match(await page.locator('#scr').innerText(), /Camp mattress\s*2 options/i);
    // From an option's own page, and then deciding against it.
    await row(page, 'Camp mattress').locator('.op').click(); await settle(page); await opt('Ether').locator('.to').click(); await settle(page); await button(sheet(page), 'Choose this one').click(); await toast(page, 'You chose Ether Light'); await settle(page); await row(page, 'Ether Light').locator('.op').click(); await settle(page); await button(sheet(page), 'Decided against').click(); await settle(page); await sheet(page).locator('.sf button').click(); await toast(page, 'Decided against Ether Light. Camp mattress is open again'); assert.equal((await list()).chosenId, null);
  },

  async 'putting a product on a shortlist from its page'({ page, start }) {
    await start(withKits()); const chips = () => sheet(page).getByRole('group', { name: 'Shortlist' }), jet = async () => { const d = await read(page), i = d.items.find(i => i.name.startsWith('Jetboil')); return d.projects.find(p => p.id === i.projectId)?.name ?? ''; }, drive = async () => { const d = await read(page); return d.kits.find(k => k.name === 'Drive').lines.map(id => [...d.items, ...d.projects].find(x => x.id === id).name); };
    await row(page, 'Jetboil').locator('.op').click(); await settle(page); assert.equal(await chips().locator('[aria-pressed=true]').count(), 0);
    await button(chips(), 'Camp mattress').click(); await toast(page, 'On Camp mattress now, which takes its place in Drive'); assert.equal(await jet(), 'Camp mattress'); assert.deepEqual(await drive(), ['Petzl Headlamp', 'Camp mattress']); assert.match(await sheet(page).innerText(), /An option for Camp mattress[\s\S]*Camp mattress is in 2 kits\. Whichever you choose takes that place\./);
    await button(page, 'Undo').click(); await until(async () => await jet() === '', 'undone'); assert.deepEqual(await drive(), ['Petzl Headlamp', 'Camp mattress', 'Jetboil MiniMo']);
    await button(chips(), 'Camp mattress').click(); await until(async () => await jet() === 'Camp mattress', 'on it'); await button(chips(), 'Water filter').click(); await until(async () => await jet() === 'Water filter', 'moved'); await button(chips(), 'Water filter').click(); await toast(page, 'Jetboil MiniMo is off Water filter'); assert.equal(await jet(), '');
    // A new one, starting with this.
    await button(chips(), 'New shortlist').click(); await settle(page); assert.equal(await sheet(page).locator('.rw [aria-pressed=true]').count(), 1); await sheet(page).getByLabel('What are you choosing?').fill('Stove'); await button(sheet(page), 'Create').click(); await toast(page, 'Stove is ready'); await settle(page); assert.match(await sheet(page).innerText(), /^Stove[\s\S]*Jetboil MiniMo/); assert.equal(await jet(), 'Stove'); await page.keyboard.press('Escape'); await settle(page); await row(page, 'Stove').waitFor();
  },

  async 'shortlists, made and changed from the main page'({ page, start }) {
    await start(withKits()); const named = async name => (await read(page)).projects.find(p => p.name === name), on = async name => { const d = await read(page), p = d.projects.find(p => p.name === name); return d.items.filter(i => i.projectId === p.id).map(i => i.name).sort(); };
    const tick = name => sheet(page).locator('.rw', { hasText: name }).locator('.op'), what = () => sheet(page).getByLabel('What are you choosing?'), make = async () => { await button(page, 'New shortlist').click(); await settle(page); };
    // An empty one stays under Shortlists instead of turning into a placeholder.
    await make(); assert.equal(await button(sheet(page), 'Create').isDisabled(), true); await what().fill('Tent'); await sheet(page).getByLabel('New tag').fill('Camping, new '); await sheet(page).getByLabel('New tag').press('Enter'); await settle(page); assert.equal(await named('Tent'), undefined, 'the keyboard’s done key only finishes the tag'); await button(sheet(page), 'Create').click(); await toast(page, 'Tent is ready'); await settle(page);
    assert.match(await sheet(page).innerText(), /Tent[\s\S]*Nothing on it yet/); assert.deepEqual((await named('Tent')).tags, ['camping', 'new']); await page.keyboard.press('Escape'); await settle(page);
    const order = await page.locator('#scr h2, #scr .rw b').allInnerTexts(); assert.deepEqual([order[0], order.indexOf('Tent') < order.indexOf('Finds'), order.indexOf('Water filter') > order.indexOf('Finds')], ['Shortlists', true, true]); assert.match(await row(page, 'Tent').innerText(), /No options yet/);
    // Finds go on it and come off it. Nothing changes until Save.
    await row(page, 'Tent').locator('.op').click(); await settle(page); await button(sheet(page), 'Choose from your finds').click(); await settle(page); assert.match(await tick('Garmin').innerText(), /\$549, lowest \$549/); await tick('Garmin').click(); await tick('Jetboil').click(); await tick('Garmin').click(); assert.deepEqual(await on('Tent'), []); await tick('Garmin').click(); await button(sheet(page), 'Save').click(); await toast(page, 'Tent updated'); await settle(page); assert.deepEqual(await on('Tent'), ['Garmin inReach', 'Jetboil MiniMo']); assert.equal(await sheet(page).locator('.opt').count(), 2);
    await button(sheet(page), 'Choose from your finds').click(); await settle(page); assert.match(await sheet(page).locator('.rw').first().innerText(), /Garmin|Jetboil/, 'what’s on it comes first'); await tick('Garmin').click(); await button(sheet(page), 'Save').click(); await settle(page); assert.deepEqual(await on('Tent'), ['Jetboil MiniMo']); await page.keyboard.press('Escape'); await settle(page); await row(page, 'Garmin').waitFor();
    // The same name as something already here adds to it, so a placeholder keeps its place.
    const was = (await named('Water filter')).id; await make(); await what().fill('water filter'); assert.match(await sheet(page).innerText(), /You already have Water filter/); await tick('Garmin').click(); await button(sheet(page), 'Add to it').click(); await toast(page, 'Added to Water filter'); assert.equal((await named('Water filter')).id, was); assert.deepEqual(await on('Water filter'), ['Garmin inReach']); await settle(page);
    // Removing one keeps what was on it.
    await button(sheet(page), 'Name, tags, picture and more').click(); await settle(page); assert.match(await sheet(page).innerText(), /^Shortlist[\s\S]*goes back to Finds/); await button(sheet(page), 'Remove').click(); await toast(page, 'Its options are still saved'); await row(page, 'Garmin').waitFor(); assert.doesNotMatch(await page.locator('body').innerText(), /project/i);
  },

  async 'tags while saving something'({ page, start }) {
    await start(withKits()); const tags = () => sheet(page).getByRole('group', { name: 'Tags' }), add = async name => { await button(page, 'Save something').click(); await settle(page); await sheet(page).getByLabel('Paste a link, or just name it').fill(name); };
    const saved = async name => { const d = await read(page); return [...d.items, ...d.projects].find(x => x.name.startsWith(name)).tags; };
    await add('Billy'); await button(tags(), 'camping').click(); await button(tags(), 'safety').click(); await button(tags(), 'safety').click(); await sheet(page).getByLabel('New tag').fill('Cooking'); await button(sheet(page), 'Save placeholder').click(); await toast(page, 'Billy saved'); assert.deepEqual(await saved('Billy'), ['camping', 'cooking'], 'one you typed but didn’t enter still counts'); await settle(page);
    await add('https://www.bcf.com.au/p/some-kettle'); await button(tags(), 'cooking').click(); await sheet(page).getByLabel('New tag').fill('gift,'); await button(tags(), 'gift').waitFor(); await button(sheet(page), 'Save find').click(); await toast(page, 'saved'); assert.deepEqual(await saved('Some kettle'), ['cooking', 'gift']); await page.reload();
    // An option takes its shortlist's tags, and they show before you save.
    await add('https://www.bcf.com.au/p/billy-pot'); await button(sheet(page), 'Billy').click(); assert.equal(await tags().locator('[aria-pressed=true]').count(), 2); await button(sheet(page), 'Billy').click(); assert.equal(await tags().locator('[aria-pressed=true]').count(), 0); await button(sheet(page), 'Billy').click(); await button(tags(), 'camping').click(); await button(sheet(page), 'Add option').click(); await toast(page, 'added to Billy'); assert.deepEqual(await saved('Billy pot'), ['cooking']); await settle(page);
    // The same tags on the thing's own page. Typing one and closing keeps it.
    await row(page, 'Garmin').locator('.op').click(); await settle(page); await button(page, 'Name, tags, picture and more').click(); await settle(page); await button(tags(), 'safety').click(); await until(async () => (await saved('Garmin')).length === 0, 'it comes off'); await button(tags(), 'safety').waitFor(); await tags().locator('button').evaluateAll(all => all.filter(b => /camping|gift/.test(b.textContent)).forEach(b => b.click())); await until(async () => (await saved('Garmin')).join() === 'camping,gift', 'two quick taps both count'); await button(tags(), 'camping').click(); await button(tags(), 'gift').click(); await until(async () => (await saved('Garmin')).length === 0, 'and come off'); await sheet(page).getByLabel('New tag').fill('maps'); await page.keyboard.press('Escape'); await until(async () => (await saved('Garmin')).join() === 'maps', 'and a new one is kept');
    await page.keyboard.press('Escape'); await settle(page); await button(page, 'cooking').click(); await settle(page); assert.equal(await page.locator('#scr .rw').count(), 2); await button(page, 'New shortlist').click(); await settle(page); assert.equal(await button(tags(), 'cooking').getAttribute('aria-pressed'), 'true', 'it starts with the tag you’re looking at');
  },

  async 'a new shortlist while saving something'({ page, start }) {
    await start(withKits());
    const list = () => sheet(page).getByLabel('Name the new shortlist'), add = async text => { await button(page, 'Save something').click(); await settle(page); await sheet(page).getByLabel('Paste a link, or just name it').fill(text); }, named = (d, n) => [...d.items, ...d.projects].find(x => x.name === n);
    await add('https://www.bcf.com.au/p/nemo-tensor'); await sheet(page).getByLabel('Name', { exact: true }).fill('Nemo Tensor'); await button(sheet(page), 'New shortlist').click(); await list().fill('Sleeping mat'); await list().press('Enter'); assert.equal(await isOpen(page), true, 'Enter only names it');
    assert.equal(await button(sheet(page), 'Sleeping mat').getAttribute('aria-pressed'), 'true'); await button(sheet(page), 'Hike').click(); await button(sheet(page), 'Save find').click(); await toast(page, 'Nemo Tensor added to Sleeping mat'); await settle(page);
    let d = await read(page); const mat = named(d, 'Sleeping mat'); assert.equal(mat.shortlist, true); assert.equal(named(d, 'Nemo Tensor').projectId, mat.id); assert.ok(d.kits.find(k => k.name === 'Hike').lines.includes(mat.id), 'the shortlist holds the place'); assert.match(await row(page, 'Sleeping mat').innerText(), /1 option/);
    // Saving straight from the name field works, and a name that's taken uses the one that's there.
    await add('https://www.bcf.com.au/p/helinox-chair'); await button(sheet(page), 'New shortlist').click(); await list().fill('Chair'); await button(sheet(page), 'Save find').click(); await toast(page, 'added to Chair'); await settle(page);
    await add('https://www.bcf.com.au/p/sawyer-squeeze'); await button(sheet(page), 'New shortlist').click(); await list().fill('water FILTER'); await list().press('Enter'); assert.equal(await button(sheet(page), 'Water filter').getAttribute('aria-pressed'), 'true'); await button(sheet(page), 'Add option').click(); await toast(page, 'added to Water filter'); await settle(page);
    d = await read(page); assert.equal(d.projects.filter(p => /water filter/i.test(p.name)).length, 1); assert.equal(d.projects.length, 4); assert.equal(d.items.filter(i => i.projectId === named(d, 'Water filter').id).length, 1);
    // Changing your mind leaves nothing behind.
    await add('https://www.bcf.com.au/p/a-mug'); await button(sheet(page), 'New shortlist').click(); await list().fill('Mugs'); await list().press('Enter'); await button(sheet(page), 'Mugs').click(); await button(sheet(page), 'Save find').click(); await toast(page, 'A mug saved'); assert.equal((await read(page)).projects.length, 4);
    await button(page, 'Undo').click(); await settle(page); await add('https://www.bcf.com.au/p/b-mug'); await button(sheet(page), 'New shortlist').click(); await list().fill('Mugs'); await button(sheet(page), 'Save find').click(); await toast(page, 'added to Mugs'); await button(page, 'Undo').click(); await until(async () => (await read(page)).projects.length === 4, 'undo takes back both');
  },

  async 'copying a name or link, and looking for reviews'({ page, start, context }) {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']); await start(withKits()); const copied = () => page.evaluate(() => navigator.clipboard.readText());
    await row(page, 'Jetboil').locator('.op').click(); await settle(page);
    await button(sheet(page), 'Copy the name').click(); await toast(page, 'Name copied'); assert.equal(await copied(), 'Jetboil MiniMo'); await button(sheet(page), 'Copy the link to Snowys').click(); await toast(page, 'Link copied'); assert.equal(await copied(), 'https://www.snowys.com.au/c');
    assert.equal(await sheet(page).getByRole('link', { name: 'YouTube' }).getAttribute('href'), 'https://www.youtube.com/results?search_query=Jetboil%20MiniMo%20review');
  },

  async 'backs up by itself to a file you choose'({ page, start }) {
    // A real file handle, in the browser's private storage, with Chrome's questions answered here.
    await page.addInitScript(() => {
      window.showSaveFilePicker = async o => { if (localStorage.pick === 'cancel') throw new DOMException('', 'AbortError'); return (await navigator.storage.getDirectory()).getFileHandle(o.suggestedName, { create: true }); };
      const can = () => sessionStorage.allowed ?? 'granted', p = FileSystemFileHandle.prototype, write = p.createWritable; window.asked = 0;
      p.queryPermission = async () => can(); p.requestPermission = async () => { window.asked++; if (can() === 'prompt' && navigator.userActivation.isActive) sessionStorage.allowed = localStorage.answer ?? 'granted'; return can(); };
      p.createWritable = function (...a) { if (localStorage.broken) throw new DOMException('', localStorage.broken); return write.apply(this, a); };
    });
    await page.clock.install(); const wait = async ms => { await page.clock.runFor(ms); await page.waitForTimeout(150); }, pause = () => page.clock.runFor(600), set = (k, v, where = 'localStorage') => page.evaluate(([k, v, w]) => { if (v) window[w][k] = v; else window[w].removeItem(k); }, [k, v, where]);
    const file = () => page.evaluate(async () => { try { return JSON.parse(await (await (await (await navigator.storage.getDirectory()).getFileHandle('keepsake-backup.json')).getFile()).text()); } catch { return null; } }), notes = async () => (await file()).items.find(i => i.name.startsWith('Jetboil')).notes, asked = () => page.evaluate(() => window.asked);
    const settings = async () => { await button(page, 'Settings and backup').click(); await pause(); }, leave = async () => { await page.keyboard.press('Escape'); await pause(); }, say = text => page.locator('#toast.on', { hasText: text }).waitFor(), change = async text => { await row(page, 'Jetboil').locator('.op').click(); await pause(); await sheet(page).getByLabel('Notes').fill(text); await sheet(page).locator('h2').click(); await page.waitForTimeout(200); await leave(); };
    await start(withKits()); await wait(20000); assert.equal(await file(), null, 'nothing until you ask');
    await settings(); await set('pick', 'cancel'); await button(sheet(page), 'Choose').click(); await page.waitForTimeout(150); assert.equal(await sheet(page).getByRole('alert').count(), 0, 'backing out is fine'); await set('pick', '');
    await set('broken', 'InvalidStateError'); await button(sheet(page), 'Choose').click(); assert.match(await sheet(page).getByRole('alert').innerText(), /couldn’t be saved/); assert.equal(await page.evaluate(() => localStorage.getItem('keepsake.autoBackup')), null, 'only kept if it works'); await set('broken', '');
    await button(sheet(page), 'Choose').click(); await say('Backed up'); assert.equal((await file()).items.length, 6); assert.match(await sheet(page).innerText(), /To keepsake-backup\.json\. Last saved today/); await leave();
    await change('For Tassie'); assert.equal(await notes(), '', 'it waits for you to finish'); await wait(6000); assert.equal(await notes(), 'For Tassie'); assert.equal(await asked(), 0);
    // The app was closed, so Chrome wants asking again. It's asked on the first change, never before.
    await set('allowed', 'prompt', 'sessionStorage'); await page.reload(); await row(page, 'Jetboil').waitFor(); await wait(20000); assert.equal(await asked(), 0);
    await change('Or not'); assert.equal(await asked(), 1); await wait(6000); assert.equal(await notes(), 'Or not');
    // Saying no is respected, and Finds only brings it up after a week.
    await set('allowed', 'prompt', 'sessionStorage'); await set('answer', 'denied'); await change('Maybe'); await set('allowed', 'prompt', 'sessionStorage'); await change('Perhaps'); assert.equal(await asked(), 2); await wait(6000); assert.equal(await notes(), 'Or not');
    const since = days => page.evaluate(at => { const a = JSON.parse(localStorage.getItem('keepsake.autoBackup')); localStorage.setItem('keepsake.autoBackup', JSON.stringify({ ...a, since: at })); }, ago(days));
    await since(3); await page.reload(); await row(page, 'Jetboil').waitFor(); assert.equal(await page.locator('.nudge').count(), 0); await since(8); await page.reload(); await page.locator('.nudge').waitFor(); assert.match(await page.locator('.nudge').innerText(), /last automatic backup was today\. Chrome needs your OK/);
    await set('answer', ''); await button(page, 'Back up').click(); await say('Backed up'); assert.equal(await notes(), 'Perhaps'); assert.equal(await page.locator('.nudge').count(), 0);
    // A file that's gone says so, and isn't tried over and over.
    await set('broken', 'NotFoundError'); await change('Gone'); await wait(6000); await settings(); assert.match(await sheet(page).innerText(), /isn’t there any more/); await set('broken', ''); await button(sheet(page), 'Try again').click(); await say('Backed up'); assert.equal(await notes(), 'Gone');
    await button(sheet(page), 'Turn off').click(); await say('Automatic backup is off'); await leave(); await change('Quiet'); await wait(20000); assert.equal(await notes(), 'Gone', 'the file is left as it was');
  },

  async 'selecting several'({ page, start }) {
    await start(withKits());
    await button(page, 'Select').click(); await row(page, 'Jetboil').locator('.op').click(); await row(page, 'Garmin').locator('.op').click(); await button(page, 'Next').click(); await settle(page);
    await button(sheet(page), 'New shortlist').click(); await settle(page); assert.equal(await sheet(page).locator('.rw [aria-pressed=true]').count(), 2, 'what you selected is ticked'); await sheet(page).getByLabel('What are you choosing?').fill('Treat'); await button(sheet(page), 'Create').click(); await toast(page, 'Treat is ready'); assert.equal(await page.locator('#bar.sel').count(), 0); await settle(page); await page.keyboard.press('Escape'); await settle(page);
    const d = await read(page), treat = d.projects.find(p => p.name === 'Treat'); assert.equal(d.items.filter(i => i.projectId === treat.id).length, 2); assert.ok(d.kits.find(k => k.name === 'Drive').lines.includes(treat.id));
    await button(page, 'Undo').click(); await row(page, 'Jetboil').waitFor(); assert.equal((await read(page)).projects.length, 2);
    await row(page, 'Garmin').evaluate(e => e.scrollIntoView({ block: 'center' })); const box = await row(page, 'Garmin').locator('.op').boundingBox(); await page.mouse.move(box.x + 60, box.y + 20); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up();
    assert.equal(await isOpen(page), false); assert.match(await page.locator('#bar').innerText(), /1 selected/);
    await button(page, 'Next').click(); await settle(page); await button(sheet(page), 'Remove').click(); await toast(page, '1 thing removed'); await button(page, 'Undo').click(); await row(page, 'Garmin').waitFor();
  },

  async 'kits: new from a tag, add, recolour, duplicate, delete'({ page, start }) {
    await start(sample());
    await button(page, 'Kits').click(); await settle(page); await button(page, 'New kit').click(); await settle(page); await sheet(page).getByLabel('Kit name').fill('Overnighter'); await button(sheet(page), 'Tagged camping').click(); await button(sheet(page), 'Lay it out').click();
    await until(async () => await h1(page) === 'Overnighter', 'the kit opens'); await settle(page); assert.equal(await page.locator('.hero .tl').count(), 2);
    await button(page, 'Add to this kit').click(); await settle(page); const field = sheet(page).getByLabel('Search your things, or type a new one');
    await field.fill('Trowel'); await button(sheet(page), 'Need it').click(); await field.fill('Mug'); await button(sheet(page), 'Have it').click(); await toast(page, '4 things in Overnighter'); await sheet(page).locator('.op', { hasText: 'Osprey' }).click(); await button(sheet(page), 'Done').click(); await settle(page);
    assert.match(await page.locator('.hero p').innerText(), /3 of 5 here/);
    await button(page, 'Kit options').click(); await settle(page); await button(sheet(page), 'Lagoon').click(); await sheet(page).getByLabel('Name').fill('Two nights'); await button(sheet(page), 'Duplicate').click();
    await until(async () => /copy$/.test(await h1(page)), 'the copy opens'); await settle(page); assert.equal((await read(page)).kits.length, 2); assert.ok((await read(page)).kits.some(k => k.name === 'Two nights' && k.ground === 2));
    await button(page, 'Kit options').click(); await settle(page); await button(sheet(page), 'Delete').click(); await toast(page, 'deleted'); assert.equal((await read(page)).kits.length, 1); await button(page, 'Undo').click(); await until(async () => (await read(page)).kits.length === 2, 'the kit is back');
  },

  async 'pictures: a dead photo, a chosen drawing, a colour'({ page, start }) {
    const d = sample(), jet = d.items.find(i => i.name.startsWith('Jetboil')); jet.image = 'https://cdn.shop.com/gone.jpg'; await page.route('https://cdn.shop.com/**', r => r.abort()); await start(d);
    await until(async () => await row(page, 'Jetboil').locator('.dr').count() === 1, 'the drawing stands in');
    await row(page, 'Garmin').locator('.op').click(); await settle(page); await button(page, 'Name, tags, picture and more').click(); await settle(page); await button(page, 'Change').click(); await settle(page);
    await sheet(page).getByLabel('Find a drawing').fill('mug'); await button(sheet(page), 'mug').click(); await button(sheet(page), 'Colour 1').click();
    await until(async () => { const g = (await read(page)).items.find(i => i.name.startsWith('Garmin')); return g.art === 'mug' && /^#/.test(g.tint); }, 'the choice is saved');
  },

  async 'quick taps all count'({ page, start }) {
    const d = sample(), names = ['Kettle', 'Dry bag', 'Wetsuit', 'Garmin']; d.items.push(...names.slice(0, 3).map(n => item(n))); d.kits = [kit('Boat', names.map(n => find(d, n)))]; await start(d); await page.setViewportSize({ width: 412, height: 1500 });
    assert.equal(await page.locator('#scr .ck').count(), 0, 'finds aren’t tasks'); await button(page, 'Kits').click(); await settle(page); await page.locator('.tray', { hasText: 'Boat' }).click(); await settle(page);
    for (const n of names) { const b = await row(page, n).locator('.ck').boundingBox(); await page.touchscreen.tap(b.x + 20, b.y + 25); await page.waitForTimeout(200); }
    await until(async () => (await read(page)).items.filter(i => i.archivedAt).length === 6, 'all four are ticked'); await page.goBack(); await settle(page); await page.goBack(); await settle(page);
    const at = async n => { const b = await button(page, n).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, kits = await at('Kits'), owned = await at('Owned');
    await page.touchscreen.tap(...kits); await page.waitForTimeout(90); await page.touchscreen.tap(...owned); await until(async () => /things you own/.test(await h1(page)), 'the second tab opens');
  },

  async 'photo or drawing, chosen while saving, later, or for several'({ page, start }) {
    const d = withKits(), jet = d.items.find(i => i.name.startsWith('Jetboil')), garmin = d.items.find(i => i.name.startsWith('Garmin')); jet.image = garmin.image = 'https://cdn.shop.com/p.svg';
    await page.route('https://cdn.shop.com/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#fff"/><circle cx="40" cy="30" r="22" fill="#a33"/></svg>' })); await start(d);
    const tray = page.getByRole('button', { name: 'Jetboil MiniMo, still to get' }); assert.equal(await row(page, 'Jetboil').locator('.tl img').count(), 1);
    await button(page, 'Kits').click(); await settle(page); await page.locator('.tray', { hasText: 'Drive' }).click(); await settle(page); assert.equal(await tray.locator('.dr').count(), 1, 'kits lead with drawings');
    await tray.click(); await settle(page); const inside = await page.locator('.pic').evaluate(e => { const a = e.getBoundingClientRect(), b = e.querySelector('img').getBoundingClientRect(); return b.bottom <= a.bottom + 1 && b.right <= a.right + 1; }); assert.ok(inside, 'the whole photo shows'); await button(page, 'Change the picture').click(); await settle(page); await button(sheet(page), 'Photo').click(); await until(async () => await tray.locator('img').count() === 1, 'the photo is in the kit');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await settle(page); await page.goBack(); await settle(page); await button(page, 'Finds').click(); await settle(page);
    await button(page, 'Select').click(); for (const n of ['Jetboil', 'Garmin']) await row(page, n).locator('.op').click(); await button(page, 'Next').click(); await settle(page); await button(sheet(page), 'Drawing everywhere').click(); await toast(page, 'Pictures changed');
    assert.deepEqual((await read(page)).items.filter(i => i.image).map(i => i.art).sort(), ['sat', 'stove']); assert.equal(await row(page, 'Garmin').locator('.tl .dr').count(), 1);
    await settle(page); await button(page, 'Save something').click(); await settle(page); await sheet(page).getByLabel('Paste a link, or just name it').fill('Gadget'); await button(sheet(page), 'Picture').click(); await sheet(page).getByLabel('Find a drawing').fill('drill'); await button(sheet(page), 'drill').click(); await button(sheet(page), 'Save placeholder').click(); await toast(page, 'Gadget saved'); assert.equal((await read(page)).projects.find(p => p.name === 'Gadget').art, 'drill');
  },

  async 'reviews and links on any page'({ page, start }) {
    const id = 'dQw4w9WgXcQ', svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#345"/></svg>'; let up = true;
    await page.route('https://i.ytimg.com/**', r => r.fulfill({ contentType: 'image/svg+xml', body: svg }));
    await page.route('https://www.youtube.com/oembed**', r => up ? r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { title: 'MiniMo <b>two years</b> on', author_name: 'Bush Kit' } }) : r.abort());
    await start(withKits()); await row(page, 'Jetboil').locator('.op').click(); await settle(page);
    const field = sheet(page).getByLabel('Add a link'), add = async text => { await field.fill(text); await field.press('Enter'); }, links = sheet(page).locator('.lk');
    await add(`https://youtu.be/${id}?si=abc`); await links.filter({ hasText: 'MiniMo <b>two years</b> on' }).waitFor(); assert.match(await links.innerText(), /Bush Kit/); assert.equal(await links.locator('a').getAttribute('href'), `https://www.youtube.com/watch?v=${id}`); assert.equal(await links.locator('img').count(), 1); assert.equal(await field.inputValue(), '');
    await add(`https://www.youtube.com/watch?v=${id}&list=PL1`); assert.match(await sheet(page).getByRole('alert').innerText(), /already here/); await add('not a link'); assert.match(await sheet(page).getByRole('alert').innerText(), /isn’t a web link/);
    await add('https://www.outdoorgearlab.com/reviews/jetboil-minimo'); await links.nth(1).waitFor(); assert.match(await links.nth(1).innerText(), /Jetboil minimo\s*outdoorgearlab\.com/);
    await links.nth(1).getByRole('button').click(); await settle(page); await sheet(page).getByLabel('Title').fill('Gear Lab: slow in wind'); await button(sheet(page), 'Done').click(); await settle(page); assert.match(await links.nth(1).innerText(), /slow in wind/);
    await links.nth(0).getByRole('button').click(); await settle(page); await button(sheet(page), 'Remove').click(); await until(async () => await links.count() === 1, 'it is removed'); await button(page, 'Undo').click(); await until(async () => await links.count() === 2, 'and put back');
    assert.deepEqual((await read(page)).items.find(i => i.name.startsWith('Jetboil')).links.map(l => l.title), ['MiniMo <b>two years</b> on', 'Gear Lab: slow in wind']); await page.keyboard.press('Escape'); await settle(page);
    // A project's page has them too. A title that couldn't be read is asked for again next time.
    up = false; await row(page, 'Camp mattress').locator('.op').click(); await settle(page); await add('https://youtu.be/aaaaaaaaaaa'); await links.filter({ hasText: 'YouTube video' }).waitFor(); await page.waitForTimeout(200); assert.equal((await read(page)).projects.find(p => p.name === 'Camp mattress').links[0].title, '');
    up = true; await page.reload(); await row(page, 'Camp mattress').locator('.op').click(); await links.filter({ hasText: 'two years' }).waitFor(); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Water filter').locator('.op').click(); await settle(page); await add('https://youtu.be/bbbbbbbbbbb'); await links.filter({ hasText: 'two years' }).waitFor();
  },

  async 'every price is beside the lowest seen'({ page, start }) {
    const d = withKits(), garmin = d.items.find(i => i.name.startsWith('Garmin')); garmin.offers = [shop('JB Hi-Fi', 'https://www.jbhifi.com.au/d', [649, 100], [499, 60], [649, 50], [549, 25])]; garmin.offers[0].checkedAt = ago(0);
    d.items.find(i => i.name === 'Ether Light').offers = [shop('Wild Earth', 'https://www.wildearth.com.au/a', [289, 40], [319, 9])]; d.items.push(item('Thermos', { offers: [shop('BCF', 'https://www.bcf.com.au/t', [60, 5])] })); await start(d);
    const price = async name => (await row(page, name).locator('.pr').innerText()).replace(/\s+/g, ' ');
    assert.deepEqual([await price('Garmin'), await price('Jetboil'), await price('Camp mattress'), await price('Thermos')], ['$549 lowest $499', '$249.95 lowest $249.95', 'from $319 lowest $289', '$60 lowest $60']);
    const first = await page.locator('#scr').evaluate(e => [...e.children].map(c => c.className).slice(0, 4)); assert.deepEqual(first, ['top', 'nudge sale', 'chips', 'sec'], 'a price that’s on a third of the time gets the small banner');
    await row(page, 'Garmin').locator('.op').click(); await settle(page); const text = await sheet(page).innerText(); assert.match(text, /\$549\s*It’s been this price or lower about 35% of the time since/); assert.match(text, /Lowest\s*\$499/); assert.doesNotMatch(text, /[Dd]own \$/); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Thermos').locator('.op').click(); await settle(page); assert.match(await sheet(page).innerText(), /\$60\s*The lowest and only price seen since/); await page.keyboard.press('Escape'); await settle(page);
    await row(page, 'Camp mattress').locator('.op').click(); await settle(page); assert.match(await sheet(page).locator('.opt', { hasText: 'Ether' }).innerText(), /\$319\s*lowest \$289/); await page.keyboard.press('Escape'); await settle(page);
    await button(page, 'Kits').click(); await settle(page); await page.locator('.tray', { hasText: 'Hike' }).click(); await settle(page); assert.equal(await price('Camp mattress'), 'from $319 lowest $289');
  },

  async 'mentions sales: small when unsure, larger when rare'({ page, start }) {
    const deal = (name, ...points) => item(name, { offers: [{ ...shop('One', `https://one.com.au/${name}`, ...points), checkedAt: ago(0) }] }), small = page.locator('.sale'), large = page.locator('.rare'), reload = async () => { await page.reload(); await page.locator('#scr .rw').first().waitFor(); };
    const rows = async where => (await where.locator('.rw').allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
    await start({ projects: [], items: [deal('Stove', [280, 60], [199, 3]), deal('Lamp', [100, 5], [70, 1])] });
    assert.match(await large.innerText(), /^Rarely this cheap/); assert.deepEqual(await rows(large), ['Stove Usually $280 $199 lowest $199']); assert.match(await small.innerText(), /^Lamp\s*\$70, was \$100, lowest \$70$/, 'five days isn’t enough to go by');
    await small.locator('.to').click(); await settle(page); assert.match(await sheet(page).innerText(), /Lamp[\s\S]*too soon to say what’s usual/); await page.keyboard.press('Escape'); await settle(page);
    await large.locator('.op').click(); await settle(page); assert.match(await sheet(page).innerText(), /Stove[\s\S]*this price or lower about 5% of the time/); await page.keyboard.press('Escape'); await settle(page); assert.deepEqual([await large.count(), await small.count()], [1, 1], 'looking isn’t dismissing');
    await button(page, 'Dismiss rare prices').click(); await settle(page); assert.deepEqual([await large.count(), await small.count()], [0, 1]); await button(page, 'Dismiss lower prices').click(); await settle(page); await reload(); assert.deepEqual([await large.count(), await small.count()], [0, 0], 'they stay dismissed');
    // A further drop is worth mentioning again, and with several, each banner opens a list.
    const stove = (await read(page)).items.find(i => i.name === 'Stove'); stove.offers[0].history.push({ ...stove.offers[0].history[1], id: uid(), price: 150, at: ago(0) });
    await fill(page, { items: [stove, ...['Tarp', 'Tent', 'Towel'].map((n, i) => deal(n, [120, 60], [90 + i, 2])), deal('Cup', [20, 9], [15, 2]), deal('Pot', [60, 9], [48, 2])] }); await reload();
    assert.deepEqual((await rows(large)).map(t => t.split(' ')[0]), ['Stove', 'Tarp']); assert.match(await small.innerText(), /^Cheaper than before\s*Cup, Pot$/);
    await button(page, 'See the rest').click(); await settle(page); assert.deepEqual((await rows(sheet(page))).at(-1), 'Towel Usually $120 $92 lowest $92'); await page.keyboard.press('Escape'); await settle(page);
    await small.locator('.to').click(); await settle(page); assert.deepEqual(await rows(sheet(page)), ['Cup Was $20 $15 lowest $15', 'Pot Was $60 $48 lowest $48']);
    await sheet(page).locator('.op', { hasText: 'Pot' }).click(); await settle(page); await button(sheet(page), 'Got it').click(); await settle(page); await until(async () => /^Cup\s/.test(await small.innerText()), 'what you have isn’t mentioned');
  },

  async 'a project says which shop is cheapest'({ page, start }) {
    const d = sample(); d.items[0].offers.push(shop('BCF', 'https://www.bcf.com.au/a', [299, 5])); await start(d);
    await row(page, 'Camp mattress').locator('.op').click(); await settle(page); const text = await sheet(page).innerText();
    assert.match(text, /2 options, cheapest at BCF/); assert.doesNotMatch(text, /more\.|Cheapest\./);
    assert.deepEqual(await page.locator('.opt .at').allInnerTexts(), ['BCF', 'Wild Earth']);
  },

  async 'a missed sale stays readable on the graph'({ page, start }) {
    await start({ projects: [], items: [item('Stove', { offers: [shop('One', 'https://one.com.au/a', [249, 90], [179, 40], [229, 37], [239, 10])] })] });
    await row(page, 'Stove').locator('.op').click(); await settle(page);
    const graph = page.getByRole('slider', { name: 'Price history' }), says = () => page.locator('.hist p').innerText();
    assert.match(await says(), /Lowest \$179/); for (const t of ['$179', '$249']) assert.ok((await graph.locator('text').allTextContents()).includes(t), `${t} is written up the side`);
    const box = await graph.boundingBox(); await graph.click({ position: { x: box.width * .4, y: 50 } }); assert.match(await says(), /^\$249/);
    await graph.press('ArrowRight'); assert.match(await says(), /Lowest \$179/); await graph.press('End'); assert.match(await says(), /\$239\s*since/);
  },

  async 'opens with no signal'({ page, start, state }) {
    await start(withKits()); await page.evaluate(() => navigator.serviceWorker.ready); await until(() => page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker takes over');
    state.down = true; await page.reload(); await page.locator('h1').waitFor(); assert.equal(await h1(page), 'Caught your eye'); assert.equal(await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px Gelasio'); }), true);
    await row(page, 'Jetboil').locator('.op').click(); await settle(page); await button(sheet(page), 'Got it').click(); await toast(page, 'Got it');
  },
};
for (const width of [320, 360]) for (const colorScheme of ['light', 'dark']) checks[`fits ${width} px, ${colorScheme}`] = Object.assign(async ({ page, start }) => {
  const d = withKits(); d.items.push(item('An unreasonably-long-product-name-without-many-breaks 3000 Professional Edition', { offers: [shop('A shop with a very long trading name Pty Ltd', 'https://www.long.com.au/x', [12999.95, 30], [11999.95, 3])] })); d.items.at(-1).offers[0].checkedAt = ago(0); d.items.at(-1).offers[0].history[1].price = 9999.95; await start(d); assert.equal(await page.locator('.rare').count(), 1); d.items.at(-1).offers[0].history[0].at = ago(9); await fill(page, d); await page.reload(); await page.locator('.sale').waitFor();
  const fits = async where => { const wide = await page.evaluate(() => /* a row's tick hangs 9 px into the margin on purpose */ [...document.querySelectorAll('#scr, dialog[open] .sb, dialog[open], #bar, .tray, .shop, .rw')].filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + (e.className === 'rw' ? 9 : 1)).map(e => e.className || e.id || e.tagName)); assert.deepEqual(wide, [], `${where} scrolls sideways`); };
  await fits('Finds'); for (const name of ['An unreasonably', 'Camp mattress', 'Water filter']) { await row(page, name).locator('.op').click(); await settle(page); await fits(name); await page.keyboard.press('Escape'); await settle(page); }
  await button(page, 'Settings and backup').click(); await settle(page); await fits('Settings'); await page.keyboard.press('Escape'); await settle(page);
  await button(page, 'Kits').click(); await settle(page); await fits('Kits'); await page.locator('.tray').first().click(); await settle(page); await fits('Kit'); await page.goBack(); await settle(page); await button(page, 'Owned').click(); await settle(page); await fits('Owned');
}, { options: { viewport: { width, height: 640 }, colorScheme } });

// ---------- run ----------
const only = process.argv[2] ?? '', names = Object.keys(checks).filter(n => n.includes(only)), browser = await chromium.launch(); let failed = 0;
async function run(name) {
  const server = await serve(), context = await browser.newContext({ viewport: { width: 412, height: 800 }, isMobile: true, hasTouch: true, acceptDownloads: true, ...checks[name].options }), page = await context.newPage(), problems = [];
  page.setDefaultTimeout(5000); page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(m.text()); });
  await context.route(u => u.hostname !== 'localhost', r => r.abort()); // nothing real is contacted
  const start = async data => { await page.goto(server.url); await page.locator('h1').waitFor(); await fill(page, data); await page.reload(); await page.locator('#scr .rw').first().waitFor(); };
  try { await checks[name]({ page, start, context, url: server.url, state: server.state }); assert.deepEqual(problems, []); console.log(`✓ ${name}`); }
  catch (e) { failed++; console.log(`✗ ${name}\n    ${e.message.split('\n').slice(0, 14).join('\n    ')}\n    ${(e.stack.match(/browser\.mjs:\d+/g) ?? []).slice(0, 3).join(' ')}`); if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `fail-${name.replace(/\W+/g, '-')}.png`) }).catch(() => {}); }
  finally { await context.close(); server.stop(); }
}
const queue = [...names]; await Promise.all(Array.from({ length: 4 }, async () => { for (let n; (n = queue.shift());) await run(n); }));
await browser.close(); console.log(`${names.length - failed} of ${names.length} passed`); process.exit(failed ? 1 : 0);
