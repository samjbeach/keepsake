// What each tap changes. Every function returns a batch for the store to save as one.
import { latest, newItem, newProject, type Data, type Item, type Kit, type Offer, type Point, type Project } from './model.ts';
import type { Batch } from './store.ts';
import type { Thing } from './things.ts';

const item = (d: Data, id?: string | null) => d.items.find(i => i.id === id);
const project = (d: Data, id?: string | null) => d.projects.find(p => p.id === id);
const swap = (kits: Kit[], from: string, to: string) => kits.filter(k => k.lines.includes(from)).map(k => ({ ...k, lines: k.lines.map(l => l === from ? to : l) }));

export const patch = (d: Data, t: Thing, changes: Partial<Item & Project>): Batch => {
  const i = t.item && item(d, t.id), p = t.project && project(d, t.id);
  return i ? { items: [{ ...i, ...changes }] } : p ? { projects: [{ ...p, ...changes }] } : {};
};

/** Got it. Getting an option settles its project, which fills that project's place in every kit. */
export function have(d: Data, things: Thing[], at = new Date().toISOString()): Batch {
  const items = new Map<string, Item>(), projects = new Map<string, Project>();
  for (const t of things.map(t => t.chosen ?? t)) {
    const i = t.item && item(d, t.id), p = project(d, t.item ? t.item.projectId : t.id);
    if (i) { items.set(i.id, { ...i, archivedAt: i.archivedAt ?? at, passedAt: null }); if (p && !p.haveAt && !item(d, p.chosenId)?.archivedAt) projects.set(p.id, { ...p, chosenId: i.id, passedAt: null }); }
    else if (p) projects.set(p.id, { ...p, haveAt: at, passedAt: null });
  }
  return { items: [...items.values()], projects: [...projects.values()] };
}
/** Back in Finds. If you chose it from a project, it's still your choice. */
export function unhave(d: Data, t: Thing): Batch {
  const i = item(d, t.item ? t.id : t.chosen?.id), p = t.project && project(d, t.id);
  return { items: i ? [{ ...i, archivedAt: null }] : [], projects: p?.haveAt ? [{ ...p, haveAt: null }] : [] };
}

/** Settles on one option without needing to own it. The project keeps its place in every kit, and the choice stands in it. */
export function choose(d: Data, t: Thing): Batch {
  const p = project(d, item(d, t.id)?.projectId);
  return p ? { projects: [{ ...p, chosenId: t.id }], kits: d.kits.filter(k => k.lines.includes(t.id)).map(k => ({ ...k, lines: [...new Set(k.lines.map(l => l === t.id ? p.id : l))] })) } : {};
}
/** Undecided again, with every option back in the running. */
export function reopen(d: Data, t: Thing): Batch {
  const p = project(d, t.id), i = item(d, t.chosen?.id);
  return { items: i?.archivedAt ? [{ ...i, archivedAt: null }] : [], projects: p ? [{ ...p, chosenId: null, haveAt: null }] : [] };
}

/** What goes in a kit for something: a choice goes in as its project, so the place is kept if you change your mind. */
export const kitLine = (d: Data, id: string) => { const p = project(d, item(d, id)?.projectId); return p?.chosenId === id ? p.id : id; };
export const setInKit = (d: Data, kitId: string, ids: string[], on: boolean): Batch => ({
  kits: d.kits.filter(k => k.id === kitId).map(k => ({ ...k, lines: on ? [...new Set([...k.lines, ...ids.map(id => kitLine(d, id))])] : k.lines.filter(l => !ids.includes(l)) })),
});

/** Decided against. Everything about it is kept, and so is its place in any kit, in case you change your mind. */
export function pass(d: Data, things: Thing[], why = '', at = new Date().toISOString()): Batch {
  const ids = things.filter(t => t.state !== 'have').map(t => t.id), gone = { passedAt: at, passedWhy: why.trim() };
  // Turning down what you'd chosen opens its project again.
  return { items: d.items.filter(i => ids.includes(i.id)).map(i => ({ ...i, ...gone })), projects: d.projects.filter(p => ids.includes(p.id) || ids.includes(p.chosenId ?? '')).map(p => ({ ...p, ...(ids.includes(p.id) ? gone : {}), chosenId: ids.includes(p.chosenId ?? '') ? null : p.chosenId })) };
}
export const unpass = (d: Data, t: Thing): Batch => patch(d, t, { passedAt: null });

/** Moves finds into a project. If a kit listed one of them itself, the project takes that place. */
export function intoProject(d: Data, ids: string[], target: Project): Batch {
  const items = d.items.filter(i => ids.includes(i.id)).map(i => ({ ...i, projectId: target.id }));
  const open = items.filter(i => !i.archivedAt).map(i => i.id);
  const kits = d.kits.filter(k => k.lines.some(l => open.includes(l))).map(k => ({ ...k, lines: [...new Set(k.lines.map(l => open.includes(l) ? target.id : l))] }));
  // One it was the choice for has to be decided again.
  const left = d.projects.filter(p => p.id !== target.id && ids.includes(p.chosenId ?? '')).map(p => ({ ...p, chosenId: null }));
  return { items, kits, projects: target.revision ? left : [...left, target] };
}
/** Stands on its own again. Its project stays, and so does the project's place in any kit. */
export const outOfProject = (d: Data, id: string): Batch => ({ items: d.items.filter(i => i.id === id).map(i => ({ ...i, projectId: null })), projects: d.projects.filter(p => p.chosenId === id).map(p => ({ ...p, chosenId: null })) });

/** Sets which finds are on a shortlist. Any taken off go back to Finds; ones you own or decided against stay with it. */
export function setOptions(d: Data, target: Project, ids: string[]): Batch {
  const on = intoProject(d, ids.filter(id => item(d, id)?.projectId !== target.id), target);
  const off = d.items.filter(i => i.projectId === target.id && !i.archivedAt && !i.passedAt && !ids.includes(i.id)).map(i => ({ ...i, projectId: null }));
  return { ...on, items: [...on.items!, ...off], projects: [...on.projects!.filter(p => p.id !== target.id), { ...target, shortlist: true, chosenId: null }] };
}

/** A placeholder that turned out to be one exact product, or a bookmark that never was one. */
export function convert(d: Data, t: Thing): Batch {
  const p = t.project && project(d, t.id), i = t.item && item(d, t.id);
  const shared = { name: t.name, notes: t.notes, tags: t.tags, pinned: t.pinned, art: t.art, tint: t.tint, links: t.links, createdAt: t.createdAt };
  const gone = { passedAt: (p ?? i)?.passedAt ?? null, passedWhy: (p ?? i)?.passedWhy ?? '' };
  if (p) { const made = newItem({ ...shared, ...gone, archivedAt: p.haveAt ?? null }); return { items: [made], kits: swap(d.kits, p.id, made.id), remove: [{ kind: 'projects', id: p.id, revision: p.revision }] }; }
  if (i) { const made = newProject({ ...shared, ...gone, name: t.name.slice(0, 80), art: t.art === 'photo' ? '' : t.art, haveAt: i.archivedAt ?? null }); return { projects: [made], kits: swap(d.kits, i.id, made.id), remove: [{ kind: 'items', id: i.id, revision: i.revision }] }; }
  return {};
}

/** Adds a price to a shop. Fixing one typed in the last hour replaces it, so a typo never shows up as a price drop. */
export function record(offer: Offer, point: Point): Offer {
  const last = latest(offer), same = last && last.price === point.price && last.shipping === point.shipping && last.currency === point.currency && last.audRate === point.audRate;
  if (same) return { ...offer, checkedAt: point.at };
  const fixing = last && Date.parse(point.at) - Date.parse(last.at) < 36e5;
  return { ...offer, checkedAt: point.at, history: [...(fixing ? offer.history.slice(0, -1) : offer.history), fixing ? { ...point, at: last.at } : point] };
}

/** Removes for good. If a project goes, the one you chose from it takes its place in kits. */
export const discard = (d: Data, things: Thing[]): Batch => ({
  kits: d.kits.flatMap(k => { const lines = [...new Set(k.lines.map(l => things.find(t => t.id === l)?.chosen?.id ?? l))]; return lines.some((l, n) => l !== k.lines[n]) ? [{ ...k, lines }] : []; }),
  remove: things.flatMap(t => { const kind = t.item ? 'items' as const : 'projects' as const, row = t.item ? item(d, t.id) : project(d, t.id); return row ? [{ kind, id: t.id, revision: row.revision }] : []; }),
});
