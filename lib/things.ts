// Everything the screens show is worked out here from what is saved: what you have,
// what you're deciding, what you decided against, and what each kit still needs.
import { isBlankPhoto, showName } from './format.ts';
import { byHand, lastSeen, latest, type Data, type Item, type Kit, type Link, type Offer, type Project } from './model.ts';
import { TINTS, matchPicture, picture } from './pictures.ts';
import { pointAud, type Rates } from './pricing.ts';

/** have: yours. want: a product you like. deciding: a project with options. gap: a placeholder. passed: decided against. */
export type State = 'have' | 'want' | 'deciding' | 'gap' | 'passed';
export type Step = { at: string; total: number; shop: string };
export type Best = { offer: Offer; total: number; estimated: boolean };
export type Thing = {
  id: string; name: string; state: State; tags: string[]; notes: string; links: Link[]; pinned: boolean; createdAt: string;
  /** The record behind it: exactly one of these is set. */
  item?: Item; project?: Project;
  /** For a product being compared, the project it belongs to. */
  of?: Project;
  /** For a project: its options, pinned first and then cheapest first, and the one you got. */
  options: Thing[]; chosen?: Thing;
  /** For a project: options you decided against. They aren't in options. */
  passed: Thing[];
  /** When you decided against it, and why if you said. */
  passedAt: string; why: string;
  best?: Best; price: number | null; prices: number[]; unpriced: boolean;
  /** The lowest price seen, at any shop; for a project, of any option still in the running. */
  low: number | null;
  /** The cheapest price at each change, and when any shop was last checked. */
  steps: Step[]; seen: string;
  /** Shops whose price only you can check; for a project, at any option still in the running. */
  byHand: Offer[];
  kits: Kit[];
  /** art is the choice you made, if any; picture is the drawing that goes with it or with the name. */
  art: string; picture: string; tint: string; image: string;
};
export type KitView = { kit: Kit; lines: Thing[]; missing: Thing[]; ready: number; complete: boolean; cost: number; unpriced: number };
export type World = {
  things: Map<string, Thing>; kits: KitView[];
  /** What the Finds list shows: everything not yet yours, with options folded into their projects. */
  open: Thing[]; owned: Thing[];
  /** Decided against, latest first. */
  passed: Thing[];
};

const drawing = (row: { art: string; name: string }) => picture(row.art) ? row.art : matchPicture(row.name);
const SHADES = [TINTS[6], TINTS[3], TINTS[2], TINTS[0], TINTS[7]];
const total = (offer: Offer, rates: Rates, at?: string) => {
  const point = at ? offer.history.filter(p => p.at <= at).at(-1) : latest(offer);
  return point ? pointAud(point, rates) : null;
};

export function buildWorld(data: Data, rates: Rates = {}, now = Date.now()): World {
  const things = new Map<string, Thing>(), projects = new Map(data.projects.map(p => [p.id, p])), open: Thing[] = [], owned: Thing[] = [], passed: Thing[] = [];
  const inKits = (...ids: (string | undefined)[]) => data.kits.filter(k => ids.some(id => id && k.lines.includes(id)));

  for (const item of data.items) {
    const of = item.projectId ? projects.get(item.projectId) : undefined;
    const priced = item.offers.flatMap(offer => { const t = total(offer, rates); return t ? [{ offer, total: t.total, estimated: t.estimated }] : []; }).sort((a, b) => a.total - b.total);
    const best = priced[0], steps: Step[] = [];
    for (const at of [...new Set(item.offers.flatMap(o => o.history.map(p => p.at)))].sort()) {
      const totals = item.offers.flatMap(o => { const t = total(o, rates, at); return t ? [{ at, total: t.total, shop: o.shop }] : []; });
      if (totals.length) steps.push(totals.reduce((a, b) => b.total < a.total ? b : a));
    }
    const low = best ? Math.min(best.total, ...steps.map(s => s.total)) : null, seen = item.offers.map(lastSeen).sort().at(-1) ?? '';
    things.set(item.id, {
      id: item.id, name: showName(item.name, item.offers.map(o => o.shop)), state: item.archivedAt ? 'have' : item.passedAt ? 'passed' : 'want', tags: item.tags, notes: item.notes, links: item.links, pinned: item.pinned, createdAt: item.createdAt, item, of,
      options: [], passed: [], passedAt: item.passedAt ?? '', why: item.passedWhy, best, price: best?.total ?? null, low, prices: best ? [best.total] : [], unpriced: !best && item.offers.some(o => latest(o)), steps, seen, byHand: item.archivedAt || item.passedAt ? [] : item.offers.filter(byHand),
      kits: inKits(item.id, of && (of.chosenId === item.id || !of.chosenId) ? of.id : undefined),
      art: item.art, picture: drawing(item) || (of ? drawing(of) : ''), tint: item.tint, image: isBlankPhoto(item.image) ? '' : item.image,
    });
  }
  for (const project of data.projects) {
    const all = data.items.filter(i => i.projectId === project.id).map(i => things.get(i.id)!), against = all.filter(o => o.state === 'passed');
    const options = all.filter(o => o.state !== 'passed').sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.price ?? Infinity) - (b.price ?? Infinity) || 0);
    const undecided = options.filter(o => o.state !== 'have'), prices = undecided.flatMap(o => o.price ?? []).sort((a, b) => a - b);
    // Options that share a drawing get a colour each, so they can be told apart.
    const seen = new Map<string, number>();
    for (const o of [...options].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      const n = seen.get(o.picture) ?? 0;
      seen.set(o.picture, n + 1);
      if (n && !o.tint) o.tint = SHADES[(n - 1) % SHADES.length];
    }
    // Before kits, an option could be bought without closing its project. If nothing else is left to choose, that settled it.
    const chosen = options.find(o => o.id === project.chosenId) ?? (options.length && !undecided.length ? options[0] : undefined);
    things.set(project.id, {
      id: project.id, name: project.name, state: chosen || project.haveAt ? 'have' : project.passedAt ? 'passed' : options.length ? 'deciding' : 'gap', tags: project.tags, notes: project.notes, links: project.links, pinned: project.pinned, createdAt: project.createdAt, project,
      options, chosen, passed: against, passedAt: project.passedAt ?? '', why: project.passedWhy, price: prices[0] ?? null, low: undecided.reduce<number | null>((low, o) => o.low == null ? low : Math.min(low ?? o.low, o.low), null), prices, unpriced: false, steps: [], seen: '', byHand: chosen || project.haveAt || project.passedAt ? [] : undecided.flatMap(o => o.byHand),
      kits: inKits(project.id), art: project.art, picture: drawing(project), tint: project.tint, image: '',
    });
  }
  for (const thing of things.values()) {
    if (thing.of && ['have', 'passed'].includes(things.get(thing.of.id)!.state)) thing.byHand = []; // Its project is settled.
    if (thing.state === 'have') { if (!thing.chosen) owned.push(thing); }
    else if (thing.state === 'passed') passed.push(thing);
    else if (!thing.of) open.push(thing);
  }
  const byNew = (a: Thing, b: Thing) => b.createdAt.localeCompare(a.createdAt);
  const kits = data.kits.map(kit => {
    // Something decided against isn't missing. Its place is only hidden, so putting it back fills it in again.
    const lines = kit.lines.flatMap(id => things.get(id) ?? []).filter(t => t.state !== 'passed'), missing = lines.filter(t => t.state !== 'have');
    return { kit, lines, missing, ready: lines.length - missing.length, complete: lines.length > 0 && !missing.length, cost: missing.reduce((sum, t) => sum + (t.price ?? 0), 0), unpriced: missing.filter(t => t.price == null).length };
  });
  return { things, kits, open: open.sort(byNew), owned: owned.sort(byNew), passed: passed.sort((a, b) => b.passedAt.localeCompare(a.passedAt)) };
}

const words = (s: string) => [...new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3).map(w => w.replace(/s$/, '')))];
/** How many telling words two names share. */
export const alike = (a: { name: string }, b: { name: string }) => { const theirs = words(b.name); return words(a.name).filter(w => theirs.includes(w)).length; };
type Named = { name: string; picture: string };
const akin = (a: Named, b: Named) => { const enough = Math.min(2, words(a.name).length, words(b.name).length); return enough > 0 && alike(a, b) >= enough; };
/** Two headlamps, whoever makes them. The drawing picked for each name says what it is; without one, go by the names. */
export const sameKind = (a: Named, b: Named) => a.picture && b.picture ? a.picture === b.picture : akin(a, b);
/** Probably the very same product, from another shop or by another link. */
export const sameThing = (a: Named, b: Named) => (!a.picture || !b.picture || a.picture === b.picture) && akin(a, b);

export type Sort = 'new' | 'price' | 'kits' | 'name';
export function sortThings(list: Thing[], sort: Sort) {
  const by: Record<Sort, (a: Thing, b: Thing) => number> = {
    new: (a, b) => b.createdAt.localeCompare(a.createdAt),
    price: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || 0,
    kits: (a, b) => b.kits.length - a.kits.length,
    name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }),
  };
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || by[sort](a, b) || by.new(a, b));
}
/** Something you're choosing between options for, even if there are none on it right now. Any other gap is a placeholder. */
export const isShortlist = (t: Thing) => t.state === 'deciding' || (t.state === 'gap' && (t.project!.shortlist || t.passed.length > 0));
export const allTags = (list: Thing[]) => [...new Set(list.flatMap(t => [...t.tags, ...t.options.flatMap(o => o.tags)]))].sort();
export const hasTag = (thing: Thing, tag: string) => !tag || thing.tags.includes(tag) || thing.options.some(o => o.tags.includes(tag));
export function search(things: Iterable<Thing>, query: string) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return !terms.length ? [] : [...things].filter(t => {
    const text = [t.name, t.notes, t.passedAt && t.why, ...t.tags, t.of?.name ?? '', ...(t.item?.offers.map(o => o.shop) ?? [])].join(' ').toLocaleLowerCase();
    return !t.chosen && terms.every(term => text.includes(term));
  });
}
