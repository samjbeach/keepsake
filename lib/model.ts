import { z } from 'zod';

export function webUrl(raw: string) {
  const u = new URL(raw), h = u.hostname.toLowerCase();
  if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port)) || !h.includes('.') || h.includes(':') || /^\d+(\.\d+)*$/.test(h) || /(^|\.)(localhost|local|internal|test|invalid|example|lan|home|arpa)$/.test(h) || h.endsWith('.nip.io') || h.endsWith('.sslip.io')) throw new Error('Use a public product URL starting with https://.');
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/.test(k)) u.searchParams.delete(k);
  return u.toString();
}
const url = z.string().max(2048).refine(v => { try { return !v || !!webUrl(v); } catch { return false; } }, 'Enter a valid public website URL.');
const id = z.string().uuid(), when = z.string().datetime();
const tags = z.array(z.string().trim().min(1).max(32, 'Keep each tag to 32 characters or fewer.')).max(12, 'Use up to 12 tags.').default([]).transform(list => [...new Set(list.map(t => t.toLowerCase().replace(/\s+/g, ' ')))]);
/** Decided against: when, and why if you said. The reason outlives putting it back, in case you decide again. */
const passedAt = when.nullish(), passedWhy = z.string().max(500, 'Keep the reason to 500 characters.').default('');
/** '' picks a drawing from the name, 'photo' insists on the shop photo, 'words' shows the name, anything else is a drawing's id. */
const art = z.string().max(40).default(''), tint = z.string().regex(/^(#[0-9a-f]{6})?$/).default('');

export const pointSchema = z.object({ id, price: z.number().finite().nonnegative().max(1e9), currency: z.string().regex(/^[A-Z]{3}$/), shipping: z.number().finite().nonnegative().max(1e9).default(0), audRate: z.number().finite().positive().max(1e9).optional(), rateDate: z.string().max(32).optional(), at: when, source: z.enum(['manual', 'import']) });
export const offerSchema = z.object({ id, shop: z.string().trim().min(1, 'Add the shop’s name.').max(120), url, history: z.array(pointSchema).max(2000), /** Last time the shop's page was read, whether or not the price had moved. */ checkedAt: when.optional(),
  /** Set while reading the shop's page keeps failing, and gone once it works. */ missed: z.object({ at: when, why: z.string().max(300), times: z.number().int().positive() }).optional() });

/** A review or anything else worth reading. The title is empty until it's known. */
export const linkSchema = z.object({ id, url: url.refine(v => !!v, 'Add the link.'), title: z.string().max(200).default(''), /** The channel, for a video. */ by: z.string().max(120).default(''), at: when });
const links = z.array(linkSchema).max(60, 'Up to 60 links can be kept with one thing.').default([]);

/** One specific product. It is owned once archivedAt is set, and decided against once passedAt is. */
export const itemSchema = z.object({ id, name: z.string().trim().min(1, 'Give it a name.').max(200), image: url, notes: z.string().max(4000), tags, projectId: id.nullable().default(null), archivedAt: when.nullish(), passedAt, passedWhy, links, pinned: z.boolean().default(false), art, tint, offers: z.array(offerSchema).max(40) }).superRefine((v, ctx) => {
  const ids = v.offers.map(o => o.id), urls = v.offers.filter(o => o.url).map(o => webUrl(o.url));
  if (new Set(ids).size !== ids.length || new Set(urls).size !== urls.length) ctx.addIssue({ code: 'custom', message: 'This shop link is already saved for this product.' });
});

/**
 * Something described by name rather than by product: "water filter".
 * With no options it is a placeholder. With options (items whose projectId points here)
 * it is a shortlist, which is what the app calls a project. Choosing an option folds it into that one. It counts as owned once the chosen one is yours, or once
 * haveAt is set because you simply have one.
 */
export const projectSchema = z.object({ id, name: z.string().trim().min(1, 'Give it a name.').max(80, 'Keep the name to 80 characters.'), notes: z.string().max(4000).default(''), tags, pinned: z.boolean().default(false), haveAt: when.nullish(), chosenId: id.nullish(), /** Made as a shortlist, so it stays one while there's nothing on it. */ shortlist: z.boolean().default(false), passedAt, passedWhy, links, art, tint });

/** A tray of things that go together. Lines are ids of items or projects, and one thing can be in many kits. */
export const kitSchema = z.object({ id, name: z.string().trim().min(1, 'Give the kit a name.').max(80, 'Keep the name to 80 characters.'), ground: z.number().int().min(0).max(3).default(0), lines: z.array(id).max(500, 'A kit can hold up to 500 things.').transform(l => [...new Set(l)]) });

type Saved = { revision: number; createdAt: string };
export type Point = z.infer<typeof pointSchema>;
export type Offer = z.infer<typeof offerSchema>;
export type Link = z.infer<typeof linkSchema>;
export type Item = z.infer<typeof itemSchema> & Saved;
export type Project = z.infer<typeof projectSchema> & Saved;
export type Kit = z.infer<typeof kitSchema> & Saved;
export type Data = { items: Item[]; projects: Project[]; kits: Kit[] };

const fresh = (): Saved & { id: string } => ({ id: crypto.randomUUID(), revision: 0, createdAt: new Date().toISOString() });
export const newItem = (o: Partial<Item> & { name: string }): Item => ({ ...fresh(), image: '', notes: '', tags: [], projectId: null, archivedAt: null, passedAt: null, passedWhy: '', links: [], pinned: false, art: '', tint: '', offers: [], ...o });
export const newProject = (o: Partial<Project> & { name: string }): Project => ({ ...fresh(), notes: '', tags: [], pinned: false, haveAt: null, chosenId: null, shortlist: false, passedAt: null, passedWhy: '', links: [], art: '', tint: '', ...o });
export const newKit = (o: Partial<Kit> & { name: string }): Kit => ({ ...fresh(), ground: 0, lines: [], ...o });

export const latest = (o: Offer): Point | undefined => o.history[o.history.length - 1];
/** When its price was last seen, by you or by Keepsake. */
export const lastSeen = (o: Offer) => o.checkedAt ?? latest(o)?.at ?? '';
/** A price only you can check: there's no link, or its page can't be read. One failure is let go if it has been read before, as shops have bad days. */
export const byHand = (o: Offer) => o.url ? !!o.missed && (o.missed.times > 1 || !o.history.some(p => p.source === 'import')) : !!latest(o);
export const parseTags = (value: string) => [...new Set(value.split(',').map(t => t.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean))];
