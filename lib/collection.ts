import { type Item, type Project, latest } from './model';
import { bestPrice, type Rates } from './pricing';
export function normalizeTags(tags:string[]){return [...new Set(tags.map(t=>t.trim().toLowerCase().replace(/\s+/g,' ')).filter(Boolean))]}
export function parseTags(value:string){return normalizeTags(value.split(','))}
export function priceSummary(item:Item){const byCurrency=new Map<string,number>();for(const o of item.offers){const p=latest(o);if(p)byCurrency.set(p.currency,Math.min(byCurrency.get(p.currency)??Infinity,p.price))}return [...byCurrency].sort(([a],[b])=>a.localeCompare(b)).map(([currency,price])=>({currency,price}))}
export function recordedAt(item:Item){return item.offers.flatMap(o=>o.history.map(p=>p.at)).sort().at(-1)??''}
export type SortKey='default'|'name'|'tags'|'offers'|'price'|'recorded';
export function sortItems(items:Item[],key:SortKey,direction:'asc'|'desc',rates:Rates={}){
 const sign=direction==='asc'?1:-1;const compare=(a:string,b:string)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
 return [...items].sort((a,b)=>{let diff=0;
 if(key==='default')return Number(!!b.pinned)-Number(!!a.pinned)||compare(a.name,b.name)||a.id.localeCompare(b.id);
 if(key==='price'){const x=bestPrice(a,rates),y=bestPrice(b,rates);if(!x!==!y)return x?-1:1;if(x&&y)diff=x.total-y.total}
 else if(key==='offers')diff=a.offers.length-b.offers.length;
 else if(key==='recorded'||key==='tags'){const x=key==='recorded'?recordedAt(a):(a.tags??[]).slice().sort().join(', '),y=key==='recorded'?recordedAt(b):(b.tags??[]).slice().sort().join(', ');if(!x!==!y)return x?-1:1;diff=compare(x,y)}
 else diff=compare(a.name,b.name);
 return diff*sign||compare(a.name,b.name)||a.id.localeCompare(b.id);
 });
}

export function filterItems(items:Item[],query:string,tag:string,projects:Project[],scope:'all'|'saved'|'projects'|'archive'){
 const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 const names=new Map(projects.map(p=>[p.id,p.name]));
 return items.filter(i=>{
  if(!!i.archivedAt !== (scope==='archive'))return false;
  const grouped=!!i.projectId&&names.has(i.projectId);
  if(scope==='saved'&&grouped||scope==='projects'&&!grouped)return false;
  if(tag==='untagged'&&i.tags?.length)return false;
  if(tag.startsWith('tag:')&&!(i.tags??[]).includes(tag.slice(4)))return false;
  const text=[i.name,i.notes,...(i.tags??[]),...i.offers.map(o=>o.shop),names.get(i.projectId??'')??''].join(' ').toLocaleLowerCase();
  return terms.every(term=>text.includes(term));
 });
}
