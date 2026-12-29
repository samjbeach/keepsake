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
  for (const t of things) {
    const i = t.item && item(d, t.id), p = project(d, t.item ? t.item.projectId : t.id);
    if (i) { items.set(i.id, { ...i, archivedAt: i.archivedAt ?? at }); if (p && !p.chosenId && !p.haveAt) projects.set(p.id, { ...p, chosenId: i.id }); }
    else if (p) projects.set(p.id, { ...p, haveAt: at });
  }
  return { items: [...items.values()], projects: [...projects.values()] };
}
/** Back on the list. Reopens the project it settled. */
export function unhave(d: Data, t: Thing): Batch {
  const i = item(d, t.item ? t.id : t.chosen?.id), p = project(d, t.item ? t.item.projectId : t.id);
  const reopen = p && (!i || !p.chosenId || p.chosenId === i.id);
  return { items: i ? [{ ...i, archivedAt: null }] : [], projects: p && reopen && (p.chosenId || p.haveAt) ? [{ ...p, chosenId: null, haveAt: null }] : [] };
}

export const setInKit = (d: Data, kitId: string, ids: string[], on: boolean): Batch => ({
  kits: d.kits.filter(k => k.id === kitId).map(k => ({ ...k, lines: on ? [...new Set([...k.lines, ...ids])] : k.lines.filter(l => !ids.includes(l)) })),
});

/** Moves finds into a project. If a kit listed one of them itself, the project takes that place. */
export function intoProject(d: Data, ids: string[], target: Project): Batch {
  const items = d.items.filter(i => ids.includes(i.id)).map(i => ({ ...i, projectId: target.id }));
  const open = items.filter(i => !i.archivedAt).map(i => i.id);
  const kits = d.kits.filter(k => k.lines.some(l => open.includes(l))).map(k => ({ ...k, lines: [...new Set(k.lines.map(l => open.includes(l) ? target.id : l))] }));
  return { items, kits, ...(target.revision ? {} : { projects: [target] }) };
}

/** A placeholder that turned out to be one exact product, or a bookmark that never was one. */
export function convert(d: Data, t: Thing): Batch {
  const p = t.project && project(d, t.id), i = t.item && item(d, t.id);
  const shared = { name: t.name, notes: t.notes, tags: t.tags, pinned: t.pinned, art: t.art, tint: t.tint, createdAt: t.createdAt };
  if (p) { const made = newItem({ ...shared, archivedAt: p.haveAt ?? null }); return { items: [made], kits: swap(d.kits, p.id, made.id), remove: [{ kind: 'projects', id: p.id, revision: p.revision }] }; }
  if (i) { const made = newProject({ ...shared, name: t.name.slice(0, 80), art: t.art === 'photo' ? '' : t.art, haveAt: i.archivedAt ?? null }); return { projects: [made], kits: swap(d.kits, i.id, made.id), remove: [{ kind: 'items', id: i.id, revision: i.revision }] }; }
  return {};
}

/** Adds a price to a shop. Fixing one typed in the last hour replaces it, so a typo never shows up as a price drop. */
export function record(offer: Offer, point: Point): Offer {
  const last = latest(offer), same = last && last.price === point.price && last.shipping === point.shipping && last.currency === point.currency && last.audRate === point.audRate;
  if (same) return { ...offer, checkedAt: point.at };
  const fixing = last && Date.parse(point.at) - Date.parse(last.at) < 36e5;
  return { ...offer, checkedAt: point.at, history: [...(fixing ? offer.history.slice(0, -1) : offer.history), fixing ? { ...point, at: last.at } : point] };
}

export const discard = (d: Data, things: Thing[]): Batch => ({
  remove: things.flatMap(t => { const kind = t.item ? 'items' as const : 'projects' as const, row = t.item ? item(d, t.id) : project(d, t.id); return row ? [{ kind, id: t.id, revision: row.revision }] : []; }),
});
