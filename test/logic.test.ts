// Everything that can be checked without a browser: node --test test/logic.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { lowest, spanAt, spans, ticks, usual } from '../lib/graph.ts';
import { choose, convert, discard, have, intoProject, kitLine, outOfProject, pass, record, reopen, setInKit, unhave, unpass, setOptions } from '../lib/actions.ts';
import { applyReadings, dueOffers, miss, readPrices } from '../lib/check.ts';
import { driveUrl, markOf } from '../lib/backups.ts';
import { age, ago, blankPrice, cleanTitle, findLink, isBlankPhoto, showName, toPoint } from '../lib/format.ts';
import { extractProduct, nameFromLink, shopName } from '../lib/importer.ts';
import { byHand, newItem, newKit, newProject, type Data, type Offer, type Point } from '../lib/model.ts';
import { linkSource, linkTitle, reviewsOn, thumbnail, tidyLink, videoId } from '../lib/links.ts';
import { matchPicture, PICTURES } from '../lib/pictures.ts';
import { sales } from '../lib/sales.ts';
import { readBackup, type Batch } from '../lib/store.ts';
import { buildWorld, sameKind, sameThing, search, sortThings, isShortlist, allTags, hasTag, type Thing } from '../lib/things.ts';

const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
const pt = (price: number, days = 0, more: Partial<Point> = {}): Point => ({ id: crypto.randomUUID(), price, currency: 'AUD', shipping: 0, audRate: 1, at: daysAgo(days), source: 'manual', ...more });
const shop = (name: string, ...history: Point[]): Offer => ({ id: crypto.randomUUID(), shop: name, url: `https://${name.toLowerCase()}.com.au/p`, history });
const data = (d: Partial<Data>): Data => ({ items: [], projects: [], kits: [], ...d });
// What the store does with a batch, minus the storage.
function apply(d: Data, b: Batch): Data {
  const put = <T extends { id: string }>(rows: T[], next: T[] = [], gone: string[] = []) => [...rows.filter(r => !gone.includes(r.id) && !next.some(n => n.id === r.id)), ...next];
  const gone = (b.remove ?? []).map(r => r.id);
  return { items: put(d.items, b.items, gone), projects: put(d.projects, b.projects, gone), kits: put(d.kits, b.kits, gone) };
}

test('a project is a placeholder, then a choice, then yours', () => {
  const filter = newProject({ name: 'Water filter' }), kit = newKit({ name: 'Hike', lines: [filter.id] });
  let d = data({ projects: [filter], kits: [kit] });
  assert.equal(buildWorld(d).things.get(filter.id)!.state, 'gap');
  const a = newItem({ name: 'Sawyer', projectId: filter.id, offers: [shop('Snowys', pt(60))] }), b = newItem({ name: 'BeFree', projectId: filter.id, offers: [shop('BCF', pt(75))] });
  d = { ...d, items: [a, b] };
  let w = buildWorld(d);
  assert.equal(w.things.get(filter.id)!.state, 'deciding');
  assert.deepEqual(w.open.map(t => t.name), ['Water filter'], 'options are folded into their project');
  assert.equal(w.kits[0].cost, 60, 'a kit counts the cheapest option');
  d = apply(d, have(d, [w.things.get(b.id)!])); w = buildWorld(d);
  assert.equal(w.kits[0].complete, true); assert.deepEqual(w.owned.map(t => t.name), ['BeFree']); assert.equal(w.open.length, 0);
  assert.equal(w.things.get(filter.id)!.chosen!.name, 'BeFree');
  d = apply(d, unhave(d, w.things.get(b.id)!)); w = buildWorld(d);
  assert.deepEqual([w.things.get(filter.id)!.state, w.owned.length, w.open.map(t => t.name)], ['want', 0, ['BeFree']], 'it’s still the one you chose');
  d = apply(d, reopen(d, w.things.get(filter.id)!)); assert.equal(buildWorld(d).things.get(filter.id)!.state, 'deciding');
  d = apply(d, have(d, [buildWorld(d).things.get(b.id)!])); d = apply(d, reopen(d, buildWorld(d).things.get(filter.id)!)); w = buildWorld(d); assert.deepEqual([w.owned.length, w.open.map(t => t.name)], [0, ['Water filter']], 'looking again takes it back out of Owned');
});

test('choosing an option without buying it', () => {
  const url = (n: string) => `https://${n}.com.au/p`, p = newProject({ name: 'Tent', tags: ['camping'] }), other = newProject({ name: 'Shelter' }), of = (name: string, price: number) => newItem({ name, projectId: p.id, offers: [{ ...shop(name, pt(price, 9)), url: url(name.toLowerCase()) }] });
  const a = of('Alto', 600), b = of('Bora', 400), kits = [newKit({ name: 'Hike', lines: [p.id] }), newKit({ name: 'Drive', lines: [a.id, p.id] })];
  const start = data({ items: [a, b], projects: [p, other], kits }); let d = start; const at = (id: string) => buildWorld(d).things.get(id)!, open = () => buildWorld(d).open.map(t => t.name).sort(), hike = () => buildWorld(d).kits.find(k => k.kit.name === 'Hike')!;
  assert.deepEqual([open(), hike().cost], [['Shelter', 'Tent'], 400]);
  d = apply(d, choose(d, at(a.id))); const chosen = d;
  assert.deepEqual([open(), at(p.id).state, at(p.id).chosen!.name, buildWorld(d).owned.length], [['Alto', 'Shelter'], 'want', 'Alto', 0], 'the shortlist folds into it');
  assert.deepEqual([hike().cost, hike().missing.map(t => t.chosen?.name), hike().complete], [600, ['Alto'], false], 'it stands in the shortlist’s place, at its own price'); assert.deepEqual(d.kits.find(k => k.name === 'Drive')!.lines, [p.id], 'one place, not two');
  assert.deepEqual(at(a.id).kits.map(k => k.name).sort(), ['Drive', 'Hike']); assert.deepEqual(at(b.id).kits, []); assert.deepEqual(dueOffers(buildWorld(d), { force: true }).map(o => o.item), [a.id], 'the others aren’t checked');
  assert.deepEqual([hasTag(at(a.id), 'camping'), allTags(buildWorld(d).open)], [true, ['camping']], 'it’s found under the shortlist’s tags');
  // Getting it from the kit, or getting another one after all.
  d = apply(chosen, have(chosen, [at(p.id)])); assert.deepEqual([hike().complete, buildWorld(d).owned.map(t => t.name)], [true, ['Alto']]);
  d = apply(chosen, have(chosen, [buildWorld(chosen).things.get(b.id)!])); assert.deepEqual([at(p.id).chosen!.name, hike().complete, open()], ['Bora', true, ['Shelter']]);
  // Changing your mind keeps the kit's place, however you do it.
  for (const [how, batch] of Object.entries({ 'keep looking': (x: Data, w: Map<string, Thing>) => reopen(x, w.get(p.id)!), 'take it off': (x: Data) => outOfProject(x, a.id), 'move it': (x: Data) => intoProject(x, [a.id], other), 'turn it down': (x: Data, w: Map<string, Thing>) => pass(x, [w.get(a.id)!]) })) {
    d = apply(chosen, batch(chosen, buildWorld(chosen).things)); assert.deepEqual([at(p.id).state, at(p.id).chosen, hike().lines.map(t => t.name)], ['deciding', undefined, ['Tent']], how);
  }
  assert.equal(at(p.id).passed.length, 1); d = apply(d, unpass(d, at(a.id))); assert.equal(at(p.id).state, 'deciding', 'considering it again doesn’t choose it');
  // Removing the shortlist leaves the choice in its place. A choice goes into a new kit as its shortlist.
  assert.ok(discard(chosen, [buildWorld(chosen).things.get(p.id)!]).kits!.every(k => k.lines.join() === a.id)); assert.deepEqual([kitLine(chosen, a.id), kitLine(start, a.id)], [p.id, a.id]);
  // Turning down the whole shortlist, or getting something else, isn't a choice.
  d = apply(chosen, { projects: [{ ...chosen.projects.find(x => x.id === p.id)!, haveAt: daysAgo(0) }] }); assert.deepEqual([at(p.id).state, at(p.id).chosen, buildWorld(d).owned.map(t => t.name)], ['have', undefined, ['Tent']]);
});

test('one thing fills its place in every kit', () => {
  const lamp = newItem({ name: 'Headlamp' }), kits = ['Hike', 'Camp'].map(name => newKit({ name, lines: [lamp.id] }));
  let d = data({ items: [lamp], kits });
  d = apply(d, have(d, [buildWorld(d).things.get(lamp.id)!]));
  assert.ok(buildWorld(d).kits.every(k => k.complete));
});

test('deciding against something keeps it, but out of the way', () => {
  const stove = newItem({ name: 'Stove', notes: 'for Tassie', offers: [shop('One', pt(100, 30), pt(80, 2))] }), lamp = newItem({ name: 'Lamp', archivedAt: daysAgo(3) }), kit = newKit({ name: 'Hike', lines: [stove.id, lamp.id] });
  const d0 = data({ items: [stove, lamp], kits: [kit] }), d = apply(d0, pass(d0, [...buildWorld(d0).things.values()], ' too heavy ')), w = buildWorld(d), t = w.things.get(stove.id)!;
  assert.deepEqual([t.state, t.why, t.notes, t.item!.offers[0].history.length], ['passed', 'too heavy', 'for Tassie', 2]);
  assert.deepEqual([w.open.length, w.passed.map(t => t.name), w.owned.map(t => t.name)], [0, ['Stove'], ['Lamp']], 'what you own is left alone');
  assert.deepEqual([w.kits[0].lines.length, w.kits[0].complete], [1, true], 'a kit doesn’t wait for it');
  assert.deepEqual(search(w.things.values(), 'heavy').map(t => t.name), ['Stove']);
  assert.equal(dueOffers(w, { force: true }).length, 0, 'its price isn’t checked');
  const back = buildWorld(apply(d, unpass(d, t)));
  assert.deepEqual([back.open.map(t => t.name), back.passed.length, back.kits[0].missing.map(t => t.name)], [['Stove'], 0, ['Stove']], 'its place in the kit was kept');
  const got = apply(d, have(d, [t])); assert.equal(got.items.find(i => i.id === stove.id)!.passedAt, null, 'getting it settles the question');
  const turned = apply(d, convert(d, t)); assert.deepEqual([turned.projects[0].passedAt, turned.projects[0].passedWhy], [t.passedAt, 'too heavy'], 'it survives becoming a placeholder');
});

test('deciding against options, and against the whole project', () => {
  const p = newProject({ name: 'Water filter' }), of = (name: string, price: number) => newItem({ name, projectId: p.id, offers: [shop(name, pt(price))] }), a = of('Sawyer', 60), b = of('BeFree', 75), kit = newKit({ name: 'Hike', lines: [p.id] });
  let d = data({ projects: [p], items: [a, b], kits: [kit] }); const at = (id: string) => buildWorld(d).things.get(id)!;
  d = apply(d, pass(d, [at(a.id)]));
  assert.deepEqual([at(p.id).state, at(p.id).options.map(o => o.name), at(p.id).passed.map(o => o.name), at(p.id).price], ['deciding', ['BeFree'], ['Sawyer'], 75]);
  d = apply(d, pass(d, [at(b.id)])); assert.equal(at(p.id).state, 'gap', 'with none left it’s a placeholder again');
  d = apply(d, unpass(d, at(b.id))); d = apply(d, pass(d, [at(p.id)]));
  assert.deepEqual([at(p.id).state, buildWorld(d).open.length, buildWorld(d).kits[0].lines.length, dueOffers(buildWorld(d), { force: true }).length], ['passed', 0, 0, 0]);
  d = apply(d, have(d, [at(b.id)])); assert.deepEqual([at(p.id).state, at(p.id).chosen!.name], ['have', 'BeFree']);
});

test('every price comes with the lowest seen', () => {
  const p = newProject({ name: 'Mats' }), once = newItem({ name: 'Once', offers: [shop('One', pt(89, 3))] }), moved = newItem({ name: 'Moved', offers: [shop('One', pt(100, 90), pt(70, 60), pt(80, 2)), shop('Two', pt(75, 80), pt(95, 1))] });
  const a = newItem({ name: 'A', projectId: p.id, offers: [shop('One', pt(50, 9))] }), b = newItem({ name: 'B', projectId: p.id, offers: [shop('One', pt(40, 30), pt(60, 9))] }), out = newItem({ name: 'C', projectId: p.id, passedAt: daysAgo(1), offers: [shop('One', pt(5, 9))] });
  const w = buildWorld(data({ projects: [p], items: [once, moved, a, b, out, newItem({ name: 'Unpriced' })] })), of = (id: string) => { const t = w.things.get(id)!; return [t.price, t.low]; };
  assert.deepEqual([once.id, moved.id, p.id].map(of), [[89, 89], [80, 70], [50, 40]], 'a project counts options still in the running');
  assert.equal(w.open.find(t => t.name === 'Unpriced')!.low, null);
});

test('how usual a price is', () => {
  const at = (day: number) => new Date(Date.UTC(2026, 0, 1 + day, 12)).toISOString(), says = (seen: number, ...h: [number, number][]) => usual(spans(h.map(([day, total]) => ({ at: at(day), total, shop: 'One' }))), at(seen), Date.parse(at(seen))).replace(/ since .*/, '');
  assert.equal(says(100, [0, 280], [25, 250], [50, 280], [75, 250]), 'It’s been this price or lower about 50% of the time', 'the sale that’s on half the time');
  assert.equal(says(100, [0, 280], [98, 250]), 'It’s been this price or lower less than 5% of the time');
  assert.equal(says(100, [0, 250], [40, 280], [80, 251]), 'It’s been this price or lower about 60% of the time', 'a dollar either way is the same price');
  assert.equal(says(100, [0, 250], [70, 280]), 'It’s been cheaper than this about 70% of the time');
  assert.equal(says(100, [0, 250], [70, 252]), 'It’s been about this price');
  assert.equal(says(100, [0, 250]), 'The lowest and only price seen'); assert.equal(says(20, [0, 280], [10, 250]), 'It’s too soon to say what’s usual, with prices only'); assert.equal(usual([], ''), '');
  const old = spans([{ at: at(0), total: 280, shop: 'One' }, { at: at(40), total: 250, shop: 'One' }]);
  assert.match(usual(old, '', Date.parse(at(90))), /less than 5% of the time from 1 Jan\S*(?: 2026)? to 10 Feb\S*(?: 2026)?, when it was last checked\.$/, 'nothing is assumed after the last check');
});

test('any clear fall is mentioned, and only a rare one is called rare', () => {
  const read = (price: number, days: number) => pt(price, days, { source: 'import' }), one = (...h: Point[]) => shop('One', ...h), fresh = (o: Offer): Offer => ({ ...o, checkedAt: daysAgo(0) });
  const found = (...offers: Offer[]) => sales(buildWorld(data({ items: [newItem({ name: 'A', offers })] }))).map(s => [s.rare ? 'rare' : 'maybe', s.price, s.was])[0];
  assert.deepEqual(found(fresh(one(read(280, 60), read(199, 3)))), ['rare', 199, 280]);
  assert.deepEqual(found(fresh(one(read(280, 90), read(189, 60), read(280, 57), read(199, 3)))), ['rare', 199, 280], 'it has been lower, but hardly ever');
  assert.deepEqual(found(fresh(one(read(280, 60), read(180, 6), read(199, 3)))), ['rare', 199, 280], 'a little of the way back up is still a sale');
  // Mentioned, without vouching for it.
  assert.deepEqual(found(fresh(one(read(280, 1), read(199, 0)))), ['maybe', 199, 280], 'the day after saving it');
  assert.deepEqual(found(fresh(one(read(199, 20), read(280, 15), read(199, 3)))), ['maybe', 199, 280], 'saved while it was on sale');
  assert.deepEqual(found(fresh(one(read(280, 60), read(199, 45), read(280, 30), read(199, 3)))), ['maybe', 199, 280], 'on often enough to be the price');
  assert.deepEqual(found(fresh(one(read(280, 60), read(265, 3)))), ['maybe', 265, 280], 'not much off'); assert.deepEqual(found(fresh(one(read(20, 60), read(16, 3)))), ['maybe', 16, 20]);
  // Not sales at all.
  assert.equal(found(fresh(one(read(280, 60), read(275, 3)))), undefined, 'hardly a change'); assert.equal(found(fresh(one(read(280, 60), read(199, 35)))), undefined, 'after a month it’s just the price');
  assert.equal(found(fresh(one(read(280, 60), read(199, 9), read(280, 2)))), undefined, 'it’s over'); assert.equal(found(fresh(one(read(280, 60)))), undefined);
  assert.equal(found(one(read(280, 60), read(199, 5))), undefined, 'nobody has looked for days'); assert.equal(found(fresh(one(read(280, 60), pt(199, 3)))), undefined, 'you typed it in');
  assert.equal(found(fresh(one(read(280, 60))), fresh(shop('Two', read(199, 3)))), undefined, 'a cheaper shop isn’t a sale');
  assert.equal(found(fresh(one(read(190, 60))), fresh(shop('Two', read(280, 60), read(189, 3)))), undefined, 'nor is catching up with another shop');
});

test('it’s the same sale until the price falls clearly again', () => {
  const a = pt(280, 60, { source: 'import' }), b = pt(199, 6, { source: 'import' }), id = (...more: Point[]) => sales(buildWorld(data({ items: [newItem({ name: 'A', offers: [{ ...shop('One', a, b, ...more), checkedAt: daysAgo(0) }] })] })))[0].id, next = (price: number) => pt(price, 1, { source: 'import' });
  assert.equal(id(), b.id); assert.equal(id(next(205)), b.id, 'up a little'); assert.equal(id(next(195)), b.id, 'down a little');
  const more = next(150); assert.equal(id(more), more.id, 'down a lot');
  const again = next(199); assert.equal(id(pt(280, 3, { source: 'import' }), again), again.id, 'the next sale');
});

test('sales are only mentioned for what you might still choose', () => {
  const deal = (to: number): Offer => ({ ...shop('One', pt(280, 60, { source: 'import' }), pt(to, 3, { source: 'import' })), checkedAt: daysAgo(0) }), list = newProject({ name: 'Mats' });
  const items = [newItem({ name: 'Find', offers: [deal(220)] }), newItem({ name: 'Option', projectId: list.id, offers: [deal(140)] }), newItem({ name: 'Mine', archivedAt: daysAgo(1), offers: [deal(140)] }), newItem({ name: 'Against', passedAt: daysAgo(1), offers: [deal(140)] })];
  const names = (d: Data) => sales(buildWorld(d)).map(s => s.thing.name);
  assert.deepEqual(names(data({ projects: [list], items })), ['Option', 'Find'], 'furthest below its usual price first');
  assert.deepEqual(names(data({ projects: [{ ...list, haveAt: daysAgo(1) }], items })), ['Find'], 'not once that’s settled');
});

test('correcting a typo is not a price drop', () => {
  let o = record({ ...shop('One'), history: [] }, pt(2499)); o = record(o, pt(249.9));
  assert.deepEqual(o.history.map(p => p.price), [249.9]);
  o = record({ ...o, history: [pt(249.9, 5)] }, pt(199)); assert.deepEqual(o.history.map(p => p.price), [249.9, 199]);
  assert.equal(record(o, pt(199)).history.length, 2, 'an unchanged price adds nothing');
});

test('foreign prices count shipping and say they are estimates', () => {
  const t = [...buildWorld(data({ items: [newItem({ name: 'Mat', offers: [shop('REI', pt(100, 1, { currency: 'USD', shipping: 20, audRate: 1.5 }))] })] })).things.values()][0];
  assert.equal(t.price, 180); assert.equal(t.best!.estimated, true);
  assert.throws(() => toPoint({ ...blankPrice(), price: '10', currency: 'USD' }, {}), /1 USD/);
  assert.equal(toPoint({ ...blankPrice(), price: '$1,299.50' }, {})!.price, 1299.5);
  assert.equal(toPoint(blankPrice(), {}), undefined);
});

test('placeholders and products convert into each other and keep their kits', () => {
  const gap = newProject({ name: 'Kindle', notes: 'the big one', tags: ['travel'], links: [{ id: crypto.randomUUID(), url: 'https://a.com/r', title: 'R', by: '', at: daysAgo(1) }] }), kit = newKit({ name: 'Trip', lines: [gap.id] });
  let d = data({ projects: [gap], kits: [kit] }); d = apply(d, convert(d, buildWorld(d).things.get(gap.id)!));
  assert.equal(d.projects.length, 0); assert.equal(d.items[0].notes, 'the big one'); assert.deepEqual(d.kits[0].lines, [d.items[0].id]);
  d = apply(d, convert(d, buildWorld(d).things.get(d.items[0].id)!));
  assert.equal(d.items.length, 0); assert.deepEqual(d.projects[0].tags, ['travel']); assert.equal(d.projects[0].links[0].title, 'R'); assert.deepEqual(d.kits[0].lines, [d.projects[0].id]);
});

test('a shortlist stays one when it’s empty, and what’s on it can change', () => {
  const made = newProject({ name: 'Tent', shortlist: true }), gap = newProject({ name: 'Torch' }), a = newItem({ name: 'A' }), b = newItem({ name: 'B' }), mine = newItem({ name: 'Mine', projectId: made.id, archivedAt: daysAgo(1) }), no = newItem({ name: 'No', projectId: gap.id, passedAt: daysAgo(1) }), kit = newKit({ name: 'Hike', lines: [a.id] });
  let d = data({ projects: [made, gap], items: [a, b, mine, no], kits: [kit] }); const at = (id: string) => buildWorld(d).things.get(id)!, row = (id: string) => d.projects.find(p => p.id === id)!, on = (id: string) => d.items.filter(i => i.projectId === id).map(i => i.name).sort();
  assert.deepEqual([made, gap, newProject({ name: 'X' })].map(p => isShortlist(buildWorld(data({ projects: [p] })).things.get(p.id)!)), [true, false, false]); assert.equal(isShortlist(at(gap.id)), true, 'ruling out its last option doesn’t undo it');
  d = apply(d, setOptions(d, row(made.id), [a.id, b.id])); assert.deepEqual(on(made.id), ['A', 'B', 'Mine']); assert.deepEqual(d.kits[0].lines, [made.id]);
  d = apply(d, setOptions(d, row(made.id), [b.id])); assert.deepEqual(on(made.id), ['B', 'Mine'], 'what you own stays with it');
  d = apply(d, setOptions(d, row(gap.id), [])); assert.deepEqual(on(gap.id), ['No']); assert.equal(row(gap.id).shortlist, true);
});

test('moving finds into a project moves their place in kits', () => {
  const a = newItem({ name: 'A' }), b = newItem({ name: 'B' }), kit = newKit({ name: 'K', lines: [a.id, b.id] }), p = newProject({ name: 'Which' });
  const d0 = data({ items: [a, b], kits: [kit] }), d = apply(d0, intoProject(d0, [a.id, b.id], p));
  assert.deepEqual(d.kits[0].lines, [p.id]); assert.equal(buildWorld(d).things.get(p.id)!.options.length, 2);
  assert.deepEqual(setInKit(d, kit.id, [p.id], false).kits![0].lines, []);
  assert.deepEqual(discard(d, [buildWorld(d).things.get(p.id)!]).remove, [{ kind: 'projects', id: p.id, revision: 0 }]);
});

test('sorting and search', () => {
  const w = buildWorld(data({ items: [newItem({ name: 'Cheap', offers: [shop('A', pt(5))] }), newItem({ name: 'Dear', pinned: true, offers: [shop('B', pt(50))] }), newItem({ name: 'Unpriced', tags: ['kayaking'] })] }));
  assert.deepEqual(sortThings(w.open, 'price').map(t => t.name), ['Dear', 'Cheap', 'Unpriced'], 'pinned first, unpriced last');
  assert.deepEqual(search(w.things.values(), 'kayak').map(t => t.name), ['Unpriced']);
});

test('backups from the first version still restore', () => {
  const id = crypto.randomUUID(), pid = crypto.randomUUID();
  const v1 = { format: 'keepsake', version: 1, exportedAt: daysAgo(1), projects: [{ id: pid, name: 'Tents', revision: 1, createdAt: daysAgo(9) }], items: [{ id, name: 'Tent', image: '', notes: '', projectId: pid, offers: [shop('Snowys', pt(400, 3))], revision: 2, createdAt: daysAgo(9) }] };
  const b = readBackup(JSON.stringify(v1));
  assert.equal(b.items[0].projectId, pid); assert.deepEqual(b.kits, []); assert.equal(b.items[0].art, ''); assert.equal(b.projects[0].notes, ''); assert.equal(b.items[0].passedWhy, ''); assert.deepEqual([b.items[0].links, b.projects[0].links], [[], []]); assert.equal(buildWorld(b).passed.length, 0);
  assert.throws(() => readBackup('{}'), /not a Keepsake backup/); assert.throws(() => readBackup(JSON.stringify({ ...v1, version: 3 })), /newer/);
  const kit = newKit({ name: 'K', lines: [id, crypto.randomUUID()] });
  assert.deepEqual(readBackup(JSON.stringify({ ...v1, version: 2, kits: [kit] })).kits[0].lines, [id], 'a missing thing is dropped from its kit');
});

test('the price graph names the sale, however short', () => {
  const step = (days: number, total: number, shop = 'One') => ({ at: new Date(Date.UTC(2026, 0, days)).toISOString(), total, shop });
  const all = spans([step(1, 300), step(5, 300), step(20, 199), step(22, 289), step(40, 199, 'Two'), step(41, 300)]);
  assert.deepEqual(all.map(s => s.total), [300, 199, 289, 199, 300], 'no stretch for an unchanged price');
  assert.equal(all[0].until, all[1].at); assert.equal(all.at(-1)!.until, null);
  assert.equal(lowest(all), 3, 'the latest of two equal lows');
  assert.deepEqual(ticks(all, v => 300 - v, 16), [199, 300], '289 would overlap 300');
  assert.deepEqual(ticks(all, v => (300 - v) * 2, 16), [199, 300, 289]);
  const edges: [number, number][] = [[0, 100], [100, 103], [103, 200]];
  assert.deepEqual([50, 95, 110, 130, 500].map(x => spanAt(x, edges)), [0, 1, 1, 2, 2]);
});

test('price checks record real moves and leave odd readings alone', async () => {
  const item = newItem({ name: 'A', offers: [shop('One', pt(100, 5, { shipping: 10 })), shop('Two', pt(100, 5)), shop('Three', pt(100, 5)), shop('Four', pt(100, 5)), shop('Five', pt(100, 5))] }), [one, two, three, four, five] = item.offers, d = data({ items: [item] });
  const read = (o: Offer, price: number | null, currency = 'AUD') => ({ item: item.id, offer: o.id, url: o.url, price, currency });
  const { items: [next], read: ok, missed, why } = applyReadings(d, [read(one, 80), read(two, 100), read(three, 90, 'USD'), read(four, 9), { ...read(five, null), why: 'Blocked' }], { USD: { rate: 1.5, date: '' } });
  assert.deepEqual(next.offers.map(o => o.history.length), [2, 1, 1, 1, 1]); assert.equal(next.offers[0].history[1].shipping, 10, 'shipping carries over');
  assert.ok(next.offers[1].checkedAt); assert.deepEqual([ok, missed], [2, 3]); assert.match(why[1], /AUD 9, which looks wrong/); assert.equal(why[2], 'Blocked');
  assert.equal(applyReadings(d, [read(one, 80, '')], {}).read, 1, 'no currency means the same as before');
  assert.equal(dueOffers(buildWorld({ ...d, items: [next] })).length, 0, 'none is asked again the same day, read or not'); assert.equal(dueOffers(buildWorld({ ...d, items: [next] }), { now: Date.now() + 864e5 }).length, 5);
  assert.deepEqual(next.offers.map(o => o.missed?.why ?? ''), ['', '', why[0], why[1], 'Blocked'], 'each shop remembers why');
  const owned = newItem({ name: 'B', archivedAt: daysAgo(1), offers: [shop('Six', pt(1, 9))] });
  assert.equal(dueOffers(buildWorld(data({ items: [owned] })), { force: true }).length, 0);
  let calls = 0; const due = dueOffers(buildWorld(d)), result = await readPrices(due, async () => { calls++; throw new Error('key'); }, () => true);
  assert.ok(calls <= 3, 'a broken relay is not asked again'); assert.equal(result.problem!.message, 'key');
});

test('knowing which prices only you can check', () => {
  const read = (price: number, days: number) => pt(price, days, { source: 'import' }), again = (d: Data, offer: Offer, price: number | null) => ({ ...d, ...applyReadings(d, [{ item: d.items[0].id, offer: offer.id, url: offer.url, price, currency: 'AUD', why: price === null ? 'Blocked' : undefined }], {}) });
  const typed = shop('Typed', pt(50, 9)), known = shop('Known', read(60, 9)), noLink = { ...shop('Market', pt(40, 9)), url: '' }, bare = { ...shop('Bare'), url: '' };
  assert.deepEqual([typed, known, noLink, bare].map(byHand), [false, false, true, false], 'untried links get the benefit of the doubt');
  assert.deepEqual([byHand(miss(typed, 'x')), byHand(miss(known, 'x')), byHand(miss(miss(known, 'x'), 'x'))], [true, false, true], 'one bad day is let go at a shop that has worked');
  const project = newProject({ name: 'P' }), item = newItem({ name: 'A', projectId: project.id, offers: [typed] }); let d = data({ projects: [project], items: [item] });
  const flags = () => { const w = buildWorld(d); return [w.things.get(item.id)!.byHand.length, w.things.get(project.id)!.byHand.length]; };
  d = again(d, typed, null); assert.deepEqual(flags(), [1, 1], 'its project is flagged too');
  const mine = record(d.items[0].offers[0], pt(45)); assert.ok(byHand(mine), 'typing a price doesn’t make the page readable'); assert.equal(mine.missed!.why, 'Blocked');
  assert.deepEqual(buildWorld(apply(d, pass(d, [buildWorld(d).things.get(project.id)!]))).things.get(item.id)!.byHand, [], 'nothing to check once it’s decided');
  d = again(d, typed, 48); assert.deepEqual(flags(), [0, 0], 'it clears itself when the page works again'); assert.ok(!('missed' in d.items[0].offers[0]));
});

test('reading shop pages', () => {
  const url = 'https://www.snowys.com.au/products/jetboil-minimo?variant=22', product = (o: object) => ({ '@type': 'Product', name: 'Jetboil MiniMo', ...o });
  const offer = (price: unknown, more = {}) => ({ '@type': 'Offer', price, priceCurrency: 'AUD', ...more });
  const read = (nodes: unknown[], meta = {}) => extractProduct(nodes, meta, 'Title', url);
  assert.deepEqual([read([product({ offers: offer('249.95') })]).price, read([product({ offers: offer('1,249.95') })]).price], [249.95, 1249.95]);
  assert.equal(read([product({ offers: [offer(10), offer(10)] })]).price, 10, 'every size costs the same');
  assert.equal(read([product({ offers: [offer(10, { sku: '11' }), offer(20, { sku: '22' })] })]).price, 20, 'the link names a variant');
  const unsure = extractProduct([product({ offers: [offer(10), offer(20)] })], {}, '', 'https://www.snowys.com.au/x'); assert.equal(unsure.price, null); assert.ok(unsure.warning);
  assert.equal(read([{ '@type': 'ProductGroup', name: 'Shirt', hasVariant: [product({ offers: offer(30) }), product({ offers: offer(30) })] }]).price, 30);
  assert.equal(read([product({ offers: { '@type': 'AggregateOffer', lowPrice: 5, highPrice: 9, priceCurrency: 'AUD' } })]).price, null, 'a range is not a price');
  assert.equal(read([], { 'og:title': 'Mug', 'product:price:amount': '12.00', 'product:price:currency': 'AUD' }).price, 12);
  assert.equal(read([product({ name: 'Other', offers: offer(1) }), product({ offers: offer(2) })], { 'og:title': 'Jetboil MiniMo | Snowys' }).price, 2, 'not the related product');
  const club = read([product({ offers: offer(500, { priceSpecification: [{ price: 500, priceType: 'https://schema.org/StrikethroughPrice' }, { price: '249.00', priceType: 'Member Price' }] }) })]);
  assert.equal(club.price, 249); assert.match(club.warning, /member price/);
  assert.equal(read([product({ offers: offer(129, { priceSpecification: { price: 199, priceType: 'https://schema.org/StrikethroughPrice' } }) })]).price, 129, 'not the crossed-out price');
  assert.equal(shopName('https://www.paddypallin.com.au/x'), 'Paddypallin'); assert.equal(shopName('https://shop.com/x', 'Paddy Pallin'), 'Paddy Pallin');
  assert.equal(nameFromLink('https://www.snowys.com.au/products/nemo-fillo-pillow'), 'Nemo fillo pillow');
});

test('what was typed, pasted or shared', () => {
  assert.deepEqual(findLink('Jetboil https://a.com.au/x?y=1'), { url: 'https://a.com.au/x?y=1', rest: 'Jetboil' });
  assert.equal(findLink('snowys.com.au/jetboil')!.url, 'https://snowys.com.au/jetboil');
  for (const name of ['headlamp', 'Mug 0.5 L', 'USB-C cable', 'St. John kit']) assert.equal(findLink(name), null, name);
  assert.equal(cleanTitle('Jetboil MiniMo | Snowys Outdoors'), 'Jetboil MiniMo'); assert.equal(cleanTitle('Half-zip fleece'), 'Half-zip fleece');
  assert.equal(ago(new Date().toISOString()), 'today'); assert.equal(ago(daysAgo(1)), 'yesterday');
  assert.deepEqual([0, 1, 13, 14, 45, 60, 150, 365, 699, 700, 1100].map(n => age(daysAgo(n))), ['today', 'yesterday', '13 days ago', '2 weeks ago', '6 weeks ago', '2 months ago', '5 months ago', '12 months ago', '23 months ago', '2 years ago', '3 years ago']);
});

test('links to reviews', () => {
  assert.equal(reviewsOn('Google', 'Nemo & Co “Tensor”'), 'https://www.google.com/search?q=Nemo%20%26%20Co%20%E2%80%9CTensor%E2%80%9D%20review'); assert.match(reviewsOn('YouTube', 'Tent'), /youtube\.com\/results\?search_query=Tent%20review$/);
  const id = 'dQw4w9WgXcQ', clean = `https://www.youtube.com/watch?v=${id}`;
  for (const copied of [`https://youtu.be/${id}?si=AbC123`, `https://m.youtube.com/watch?v=${id}&list=PL1&index=2`, `https://www.youtube.com/shorts/${id}?feature=share`, `https://youtube.com/live/${id}`]) assert.equal(tidyLink(copied), clean, copied);
  assert.equal(tidyLink(`https://youtu.be/${id}?si=x&t=95`), `${clean}&t=95`, 'a chosen start time is kept'); assert.equal(thumbnail(clean), `https://i.ytimg.com/vi/${id}/mqdefault.jpg`);
  for (const other of ['https://www.youtube.com/@channel', 'https://www.youtube.com/playlist?list=PL1', `https://notyoutube.com/watch?v=${id}`, 'https://www.youtube.com/watch?v="><script>']) { assert.equal(videoId(other), '', other); assert.equal(thumbnail(other), ''); }
  const link = (url: string, title = '', by = '') => ({ id: '', url, title, by, at: '' }), says = (l: ReturnType<typeof link>) => [linkTitle(l), linkSource(l)];
  assert.deepEqual(says(link(clean)), ['YouTube video', 'YouTube']); assert.deepEqual(says(link(clean, 'MiniMo after 2 years', 'Bush Kit')), ['MiniMo after 2 years', 'Bush Kit']);
  assert.deepEqual(says(link('https://www.outdoorgearlab.com/reviews/jetboil-minimo')), ['Jetboil minimo', 'outdoorgearlab.com']); assert.deepEqual(says(link('https://a.com/1')), ['a.com', 'a.com']);
});

test('backing up to Google Drive', () => {
  const id = 'AKfycbx-long_enough1';
  for (const given of [`https://script.google.com/macros/s/${id}/exec`, ` https://script.google.com/macros/u/1/s/${id}/exec?x=1 `]) assert.equal(driveUrl(given), `https://script.google.com/macros/s/${id}/exec`);
  assert.equal(driveUrl(`https://script.google.com/a/macros/lab.org/s/${id}/exec`), `https://script.google.com/a/macros/lab.org/s/${id}/exec`);
  for (const wrong of ['', 'drive', `https://script.google.com/macros/s/${id}/dev`, `https://script.google.com/home/projects/${id}/edit`, `https://evil.com/macros/s/${id}/exec`]) assert.throws(() => driveUrl(wrong), /ends in \/exec/);
  const a = newItem({ name: 'A' }), b = newItem({ name: 'B' }), mark = markOf(data({ items: [a, b] }));
  assert.equal(markOf(data({ items: [b, a] })), mark, 'order doesn’t matter'); assert.notEqual(markOf(data({ items: [a, { ...b, revision: 1 }] })), mark); assert.notEqual(markOf(data({ items: [a] })), mark);
});

test('the script in your Google account', () => {
  // Just enough of Google's side to run it.
  type F = { name: string; text: string; binned: boolean }; let day = 1, held = 0; const folders: { files: F[]; binned: boolean }[] = [], props = new Map<string, string>();
  const file = (f: F) => ({ getName: () => f.name, setContent: (t: string) => { f.text = t; }, isTrashed: () => f.binned, setTrashed: (on: boolean) => { f.binned = on; } }), some = (fs: F[]) => { const left = [...fs]; return { hasNext: () => left.length > 0, next: () => file(left.shift()!) }; };
  const folder = (i: number) => ({ getId: () => String(i), isTrashed: () => folders[i].binned, getFiles: () => some(folders[i].files), getFilesByName: (n: string) => some(folders[i].files.filter(f => f.name === n)), createFile: (name: string, text: string) => { folders[i].files.push({ name, text, binned: false }); } });
  const google: Record<string, any> = {
    LockService: { getScriptLock: () => ({ waitLock: () => { held++; }, releaseLock: () => { held = 0; } }) }, Session: { getScriptTimeZone: () => '' }, Utilities: { formatDate: () => new Date(Date.UTC(2027, 0, day)).toISOString().slice(0, 10) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v) }) }, DriveApp: { createFolder: () => { folders.push({ files: [], binned: false }); return folder(folders.length - 1); }, getFolderById: (i: string) => folder(Number(i)) },
    ContentService: { MimeType: { JSON: '' }, createTextOutput: (t: string) => ({ setMimeType: () => t }) },
  };
  runInNewContext(readFileSync(new URL('../drive/backup-script.js', import.meta.url), 'utf8'), google);
  const post = (body: string, from = 'ab12') => JSON.parse(google.doPost({ postData: { contents: body }, parameter: { from } })), backup = (n: number) => JSON.stringify({ format: 'keepsake', items: [n] }), kept = (i = 0) => folders[i].files.filter(f => !f.binned);
  assert.deepEqual(post(backup(1)), { saved: true }); post(backup(2)); assert.deepEqual(kept().map(f => [f.name, f.text]), [['keepsake-2027-01-01-ab12.json', backup(2)]], 'one a day');
  post(backup(3), 'cd34'); assert.equal(kept().length, 2, 'another phone has its own');
  assert.match(post('{"items":[]}').error, /wasn’t a Keepsake backup/); assert.ok(post('<html>').error); assert.equal(kept().length, 2); assert.equal(held, 0, 'always let go');
  folders[0].files.push({ name: 'Notes-ab12.json', text: '', binned: false }); for (day = 2; day <= 40; day++) post(backup(day));
  const mine = kept().filter(f => f.name.startsWith('keepsake-') && f.name.includes('ab12')); assert.equal(mine.length, 30); assert.equal(mine[0].name, 'keepsake-2027-01-11-ab12.json'); assert.ok(kept().some(f => f.name.startsWith('Notes')) && kept().some(f => f.name.includes('cd34')), 'nothing else is touched');
  kept().at(-1)!.binned = true; day = 40; post(backup(99)); assert.equal(kept().at(-1)!.text, backup(99), 'never written into the bin');
  folders[0].binned = true; post(backup(5)); assert.deepEqual(kept(1).map(f => f.text), [backup(5)], 'a deleted folder is made again');
});

test('names and photos as shops send them', () => {
  assert.equal(showName('Rug Red &amp; Blue | Acme', ['acmestores.com']), 'Rug Red & Blue'); assert.equal(showName('Rug : | Acme', ['acme.com.au']), 'Rug');
  assert.equal(showName('Shelf | Oak', ['ikea.com']), 'Shelf | Oak', 'only a shop it is saved from'); assert.equal(showName('Acme', ['acmestores.com']), 'Acme');
  assert.equal(extractProduct([{ '@type': 'Product', name: 'Red &amp; Blue &#39;L&#39;', image: '/images/default-image.png' }], {}, '', 'https://a.com.au/x').name, "Red & Blue 'L'");
  assert.equal(extractProduct([{ '@type': 'Product', name: 'A', image: '/images/default-image.png' }], {}, '', 'https://a.com.au/x').image, '');
  assert.ok(isBlankPhoto('https://a.com/no-image.png')); assert.ok(!isBlankPhoto('https://a.com/casino-image.png'));
});

test('a pinned option leads its project without changing the price range', () => {
  const p = newProject({ name: 'Mats' }), of = (name: string, price: number, pinned = false) => newItem({ name, projectId: p.id, pinned, offers: [shop(name, pt(price))] });
  const t = buildWorld(data({ projects: [p], items: [of('Dear', 90), of('Liked', 70, true), of('Cheap', 40)] })).things.get(p.id)!;
  assert.deepEqual(t.options.map(o => o.name), ['Liked', 'Cheap', 'Dear']); assert.equal(t.price, 40); assert.deepEqual(t.prices, [40, 70, 90]);
});

test('knowing one when you see another', () => {
  const as = (name: string) => ({ name, picture: matchPicture(name) }), kind = (a: string, b: string) => sameKind(as(a), as(b)), thing = (a: string, b: string) => sameThing(as(a), as(b));
  assert.ok(kind('Nitecore NU25 headlamp', 'Petzl head torch')); assert.ok(kind('Zorblax widget pro', 'Zorblax widget'), 'no drawing for either, so by name');
  for (const [a, b] of [['Tent pegs', 'Tent'], ['Nemo tent', 'Nemo pillow'], ['Zorblax gizmo', 'Zorblax widget'], ['Mug', 'Hat']]) assert.ok(!kind(a, b), `${a}, ${b}`);
  assert.ok(thing('Jetboil MiniMo Cooking System', 'Jetboil MiniMo')); assert.ok(!thing('Nitecore headlamp', 'Petzl headlamp'), 'the same kind, but not the same one');
});

test('drawings', () => {
  for (const [name, id] of Object.entries({ 'Water filter': 'filter', 'Jetboil MiniMo': 'stove', 'Tent pegs': 'pegs', 'Tent for the car': 'bigtent', 'Something odd': '', 'Portable fridge/freezer 20L': 'fridge', 'Roof racks': 'roofrack', '10 person tent': 'bigtent', 'Queen self inflating mat': 'campmat', 'Memory foam mattress': 'bed', '2 burner stove': 'burner' })) assert.equal(matchPicture(name), id, name);
  for (const p of PICTURES) { assert.ok(p.svg.length > 40, p.id); assert.doesNotMatch(p.svg, /@[cd]|<script|on\w+=/, p.id); }
});
