import { z } from 'zod';
export function webUrl(raw: string) {
 const u = new URL(raw); const h = u.hostname.toLowerCase();
 if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || (u.port && !['80','443'].includes(u.port)) || !h.includes('.') || h.includes(':') || /^\d+(\.\d+)*$/.test(h) || /(^|\.)(localhost|local|internal|test|invalid|example|lan|home|arpa)$/.test(h) || h.endsWith('.nip.io') || h.endsWith('.sslip.io')) throw new Error('Use a public product URL starting with https://.');
 u.hash=''; for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/.test(k)) u.searchParams.delete(k);
 return u.toString();
}
const url = z.string().max(2048).refine(v=>{try {return !v || !!webUrl(v)} catch {return false}}, 'Enter a valid public website URL.');
export const pointSchema=z.object({id:z.string().uuid(),price:z.number().finite().nonnegative().max(1e9),currency:z.string().regex(/^[A-Z]{3}$/),shipping:z.number().finite().nonnegative().max(1e9).default(0),audRate:z.number().finite().positive().max(1e9).optional(),rateDate:z.string().max(32).optional(),at:z.string().datetime(),source:z.enum(['manual','import'])});
export const offerSchema=z.object({id:z.string().uuid(),shop:z.string().trim().min(1).max(120),url,history:z.array(pointSchema).max(2000)});
const tagsSchema=z.array(z.string().trim().min(1).max(32, 'Keep each tag to 32 characters or fewer.')).max(12, 'Use up to 12 tags per product.').default([]).transform(tags=>[...new Set(tags.map(t=>t.toLowerCase().replace(/\s+/g,' ')))]);
export const itemSchema=z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(200),image:url,notes:z.string().max(4000),tags:tagsSchema,projectId:z.string().uuid().nullable().default(null),archivedAt:z.string().datetime().nullish(),pinned:z.boolean().default(false),offers:z.array(offerSchema).max(40)}).superRefine((v,ctx)=>{const ids=v.offers.map(o=>o.id);const urls=v.offers.filter(o=>o.url).map(o=>webUrl(o.url)); if(new Set(ids).size!==ids.length || new Set(urls).size!==urls.length)ctx.addIssue({code:'custom',message:'This shop URL is already saved for this product.'});});
export const projectSchema=z.object({id:z.string().uuid(),name:z.string().trim().min(1,'Give your project a name.').max(80,'Keep project names to 80 characters.')});
export type Project=z.infer<typeof projectSchema>&{revision:number};
export type Point=z.infer<typeof pointSchema>;
export type Offer=z.infer<typeof offerSchema>;
export type Item=z.infer<typeof itemSchema>&{revision:number};
export const latest=(o:Offer)=>o.history[o.history.length-1];
export function money(p:number,c:string){return new Intl.NumberFormat('en-AU',{style:'currency',currency:c,currencyDisplay:'code'}).format(p)}
