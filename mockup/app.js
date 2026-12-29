'use strict';
{
const $=i=>document.getElementById(i),app=$('app');
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const hap=p=>{try{navigator.vibrate?.(p)}catch{}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nb=s=>esc(s).replace(/(\d) (?=(L|kg|cm|m)\b)/g,'$1&nbsp;');   // keep a number with its unit
const pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const $$=n=>'$'+n.toLocaleString('en-AU',{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2});
const about=n=>'$'+Math.round(n).toLocaleString('en-AU');
const ago=d=>d<1?'today':d<2?'yesterday':d<14?`${d} days ago`:d<60?`${Math.round(d/7)} weeks ago`:d<365?`${Math.round(d/30)} months ago`:d<548?'a year ago':`${Math.round(d/365)} years ago`;
const I={wish:'M7 3h10a1 1 0 0 1 1 1v17l-6-4.5L6 21V4a1 1 0 0 1 1-1z',kits:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',own:'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',plus:'M12 5v14M5 12h14',back:'M15 6l-6 6 6 6',more:'M5 12h.01M12 12h.01M19 12h.01',down:'M12 5v14M6 13l6 6 6-6',check:'M5 12.5l4.5 4.5L19 7.5',find:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L21 21',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',swap:'M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7',link:'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500',tag:'M4 4h8l8 8-8 8-8-8zM8.500 8.500h.01'};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"${n==='more'?' style="stroke-width:3.4"':''}><path d="${I[n]}"/></svg>`;

/* ---------- the sample ----------
   One shape for everything. A thing is something you need or have. It can have options (opts) you are choosing
   between, and one you own (own). No options yet: a placeholder. One: a product. Several: a decision.
   Kits only list things, so one thing can be in any number of them.
   Prices are [days ago, price], oldest first. */
const O=(name,img,shops,note='')=>({id:0,name,img,note,out:false,shops:shops.map(([n,h,ship=0])=>({n,h,ship}))});
const seed=()=>{let n=0;const T=[],id=()=>'t'+ ++n;
  const w=(k,name,at,tags,opts,note='')=>{T.push({k,id:id(),name,at,tags,note,opts,own:null})};
  const o=(k,name,img,at,tags,paid,shop,extra={})=>{T.push({k,id:id(),name,at,tags,note:'',opts:[],own:{opt:img&&O(name,img,[]),paid,shop,d:at},...extra})};
  w('pack','Hiking pack',2,['camping'],[O('65 L pack, charcoal','pack-a',[['Summit Co',[[2,289]]],['Alpine Post',[[2,275]],18]],'Tried on. Best hip belt.'),O('50 L pack, green trim','pack-b',[['Tent Barn',[[30,249],[2,219]],12]],'Might be small for a week away'),O('85 L frame pack','pack-c',[['Tent Barn',[[2,354]],12]])]);
  w('filter','Water filter',4,['camping'],[]);
  w('jacket','Rain shell',61,['clothing'],[O('Rain shell','rain-jacket',[['Summit Co',[[61,249],[34,249],[12,199]]],['Alpine Post',[[61,239]],15]])],'Size M. Pit zips?');
  w('solder','Soldering station',9,['electronics'],[O('Soldering station','soldering',[['Bench & Bolt',[[9,139]],9.5]])]);
  w('chair','Camp chair',15,['camping'],[O('Packable chair, 1 kg','chair-a',[['Alpine Post',[[15,119]],15]],'Low to the ground'),O('Folding chair','chair-b',[['Tent Barn',[[15,39]],12]]),O('Padded chair with arm pocket','chair-c',[['Tent Barn',[[15,69]],12],['Big River',[[15,74]]]])]);
  w('santoku','Santoku knife, 18 cm','20',['kitchen'],[O('Santoku knife, 18 cm','santoku',[['Knife & Board',[[20,165]]]])]);
  w('oven','Camp oven, 5 L',47,['camping','kitchen'],[O('Camp oven, 5 L','camp-oven',[['Big River',[[47,95],[12,79]],14],['Tent Barn',[[47,89]],12]])]);
  w('scope','Student microscope',52,['home lab'],[O('Student microscope','microscope',[['Lab Depot',[[52,329]],18]])],'Check it takes standard objectives');
  w('socket','Socket set',58,['tools'],[O('Socket set','socket-set',[['Bench & Bolt',[[58,72]],9.5]])]);
  w('canopy','Pop-up canopy, 3 m',243,['camping'],[O('Pop-up canopy, 3 m','canopy',[['Big River',[[243,189]],25]])]);
  w('dutch','Enamelled casserole',88,['kitchen'],[O('Enamelled casserole','dutch-oven',[['Knife & Board',[[88,210]]]])]);
  T.forEach(t=>t.at=+t.at);
  o('tent','Two-person tent','tent',410,['camping'],329,'Tent Barn');
  o('bag','Sleeping bag','bag-a',900,['camping'],140,'Big River',{note:'Too warm above 15 °C',opts:[O('Summer sleeping bag','bag-b',[['Tent Barn',[[6,89]],12]])]});
  o('mat','Foam mat','foam-mat',620,['camping'],45,'Tent Barn');o('pillow','Camp pillow','pillow',300,['camping'],29.95,'Summit Co');
  o('bottle','Drink bottle, 1 L','bottle',210,['camping'],49.95,'Summit Co');o('multi','Multi-tool','multi-tool',1400,['tools'],89,'Bench & Bolt');
  o('aid','First aid kit','first-aid',500,['camping'],65,'Big River');o('power','Power bank','power-bank',340,['electronics'],55,'Bench & Bolt');
  o('beanie','Beanie','beanie',700,['clothing'],null,'');o('trowel','Trowel',null,700,['camping'],null,'');
  o('lantern','Lantern','lantern',450,['camping'],35,'Big River');o('tarp','Tarp','tarp',450,['camping'],42,'Big River');o('cooler','Cooler bag','cooler',800,['camping'],75,'Tent Barn');
  o('hammer','Claw hammer','hammer',1500,['tools'],28,'Bench & Bolt');o('tape','Tape measure','tape',1500,['tools'],null,'');o('pliers','Pliers','pliers',1100,['tools'],32,'Bench & Bolt');o('blade','Utility knife','utility-knife',600,['tools'],14,'Bench & Bolt');o('gloves','Work gloves','gloves',200,['tools'],12,'Bench & Bolt');
  o('thermos','Thermos','thermos',260,['camping'],39,'Summit Co');o('bread','Bread knife','bread-knife',130,['kitchen'],69,'Knife & Board');o('board','Chopping boards','board',130,['kitchen'],48,'Knife & Board');
  const K=(id,name,c,ks)=>({id,name,c,has:ks.split(' ').map(k=>T.find(t=>t.k===k).id)});
  const kits=[K('k1','Backpacking','mint','pack tent bag mat pillow jacket bottle filter multi aid power beanie trowel'),K('k2','Car camping','sun','tent bag pillow chair oven cooler lantern tarp canopy jacket aid multi'),K('k3','Home workshop','sky','hammer tape pliers blade gloves solder socket')];
  T.forEach(t=>{delete t.k;t.opts.forEach(x=>x.id='o'+ ++n)});
  return{things:T,kits,n,checked:12,found:'',moved:[],shared:0}};
let S=seed();
const uid=p=>p+ ++S.n;
const thing=id=>S.things.find(t=>t.id===id),kitOf=id=>S.kits.find(k=>k.id===id);
const inKits=t=>S.kits.filter(k=>k.has.includes(t.id));
const COLS=['mint','sun','sky','coral','lilac','lime'];

/* ---------- what the prices say ---------- */
const last=s=>s.h.at(-1),tot=s=>s.h.length?last(s)[1]+s.ship:Infinity;
const bestShop=o=>o.shops.filter(s=>s.h.length).sort((a,b)=>tot(a)-tot(b))[0]||null;
const live=t=>t.opts.filter(o=>!o.out);
const cost=o=>{const s=bestShop(o);return s?tot(s):null};
const costs=t=>live(t).map(cost).filter(c=>c!=null).sort((a,b)=>a-b);
const fell=o=>{const s=bestShop(o);return s?s.h[0][1]-last(s)[1]:0};           // since you saved it, at the cheapest shop
const tfell=t=>{const o=live(t);return o.length===1?fell(o[0]):0};
const age=o=>{const s=bestShop(o);return s?last(s)[0]:null};
const wanted=t=>!t.own||t.opts.length>0;
const kitSum=k=>{const a=k.has.map(thing),need=a.filter(t=>!t.own);let sum=0,un=0;need.forEach(t=>{const c=costs(t);c.length?sum+=c[0]:un++});return{n:a.length,own:a.length-need.length,need,sum,un}};
const toGo=k=>{const s=kitSum(k);if(!s.n)return'Nothing in it yet';if(!s.need.length)return'Complete';return[s.sum&&`About ${about(s.sum)} to finish`,s.un&&(s.sum?`${s.un}\u00a0not\u00a0priced`:`${pl(s.un,'thing')} to price`)].filter(Boolean).join(', ')};

/* ---------- photos ---------- */
const src=i=>`img/${i}.webp`,im=i=>`<img src="${src(i)}" alt="" draggable="false">`;
// the ground is the first kit's colour; any other kits show as swatches in the corner
const ground=t=>{const k=inKits(t)[0];return k?`--g:var(--${k.c})`:''};
const swat=t=>{const k=inKits(t).slice(1);return k.length?`<u>${k.map(k=>`<i style="--c:var(--${k.c})"></i>`).join('')}</u>`:''};
const shot=t=>t.own?.opt?.img||live(t)[0]?.img||null;
const photo=(t,cls='',on='')=>{const a=live(t),g=`style="${ground(t)}"`;
  if(!t.own&&a.length>1){const p=a.filter(o=>o.img).slice(0,3);return`<span class="ph many${p.length<3?' two':''} ${cls}" ${g}>${p.map(o=>`<span>${im(o.img)}</span>`).join('')}<em><b>${a.length}</b>options</em>${swat(t)}</span>`}
  const s=t.own?t.own.opt?.img:a[0]?.img;
  return s?`<span class="ph ${cls}" ${g}>${im(s)}${on}${swat(t)}</span>`:`<span class="ph word ${cls}" ${g}>${esc(t.name)}${swat(t)}</span>`};
const piece=t=>{const s=shot(t);return t.own?s?`<span class="pc">${im(s)}</span>`:`<span class="pc nm">${esc(t.name[0]||'')}</span>`:s?`<span class="pc miss">${im(s)}</span>`:'<span class="pc no"></span>'};

/* ---------- layers: Android's back closes the top one ---------- */
const layers=[];let held=false;
const guard=()=>{if(held)return;try{history.pushState({guard:1},'');held=true}catch{}};
const push=c=>{layers.push(c);guard()},pop=()=>layers.pop()?.(),drop=c=>{const i=layers.lastIndexOf(c);if(i>=0)layers.splice(i,1)};
addEventListener('popstate',()=>{const h=held;held=false;if(!h)return;if(layers.length){pop();if(layers.length)guard()}else try{history.back()}catch{}});
addEventListener('keydown',e=>{if(e.key==='Escape'&&layers.length)pop()});
const vt=(fn,from,to)=>{if(!document.startViewTransition||calm.matches){fn();return}
  if(from)from.style.viewTransitionName='shot';
  const t=document.startViewTransition(()=>{if(from)from.style.viewTransitionName='';fn();const e=to?.();if(e)e.style.viewTransitionName='shot'});
  t.ready.catch(()=>{});t.finished.catch(()=>{}).then(()=>{const e=to?.();if(e)e.style.viewTransitionName=''})};

/* ---------- sheet and toast ---------- */
let shOn=false;
const closeSheet=()=>{shOn=false;document.activeElement?.blur?.();app.classList.remove('sh-on');$('sheet').style.transform='';$('sheet').style.transition=''};
const sheet=(title,sub,body)=>{$('grab').innerHTML=`<h2>${title}</h2>${sub?`<p>${sub}</p>`:''}`;$('sbody').innerHTML=body;$('sbody').scrollTop=0;$('sheet').setAttribute('aria-label',title);if(!shOn){shOn=true;$('toast').classList.remove('on');push(closeSheet);requestAnimationFrame(()=>app.classList.add('sh-on'))}};
const hide=()=>{if(shOn){drop(closeSheet);closeSheet()}};
$('scrim').onclick=hide;
{let y0,t0;const g=$('grab'),s=$('sheet');
 g.onpointerdown=e=>{y0=e.clientY;t0=e.timeStamp;g.setPointerCapture(e.pointerId);s.style.transition='none'};
 g.onpointermove=e=>{if(y0==null)return;const d=e.clientY-y0;s.style.transform=`translateY(${d>0?d:d/6}px)`};
 g.onpointerup=g.onpointercancel=e=>{if(y0==null)return;const d=e.clientY-y0,v=d/(e.timeStamp-t0+1);y0=null;s.style.transition='';if(d>s.offsetHeight*.35||(v>.5&&d>20))hide();else s.style.transform=''}}
let tt;
const toast=(msg,act,fn)=>{const t=$('toast');t.innerHTML=`<span>${esc(msg)}</span>${act?`<button>${act}</button>`:''}`;t.classList.add('on');if(act)t.querySelector('button').onclick=()=>{t.classList.remove('on');fn()};clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),act?6000:2800)};
// nothing asks "are you sure?": every change can be taken back instead
const snap=()=>{const c=JSON.stringify(S);return()=>{S=JSON.parse(c);hap(10);if(at&&!thing(at))close($('thing'));if(kat&&!kitOf(kat))close($('kit'));draw()}};

/* ---------- wishlist ---------- */
let tab='wish',filt='',at=null,kat=null,kseg='all',checking=0;
const filters=()=>{const w=S.things.filter(wanted),tags=[...new Set(w.flatMap(t=>t.tags))].sort();
  return`<button class="chip" data-f="" aria-pressed="${!filt}">All</button>`+S.kits.map(k=>`<button class="chip k" style="--c:var(--${k.c})" data-f="${k.id}" aria-pressed="${filt===k.id}"><i></i>${esc(k.name)}</button>`).join('')+tags.map(g=>`<button class="chip" data-f="#${esc(g)}" aria-pressed="${filt==='#'+g}">${esc(g)}</button>`).join('')};
const fits=t=>!filt||(filt==='!'?S.moved.includes(t.id):filt[0]==='#'?t.tags.includes(filt.slice(1)):kitOf(filt)?.has.includes(t.id));
const line2=t=>{const a=live(t),c=costs(t);if(!a.length)return'<small>Nothing picked yet</small>';if(!c.length)return'<small>No price yet</small>';
  if(a.length>1)return`${$$(c[0])} <small>to ${$$(c.at(-1))}</small>`;const d=age(a[0]);return`${$$(c[0])}${d>90?` <small>${ago(d)}</small>`:''}`};
const tile=t=>{const d=tfell(t),a=live(t);return`<button class="it${t.pop?' pop':''}" data-t="${t.id}">${photo({...t,own:null},t.wait?'wait':'',d>0?`<span class="dn">${ic('down')}${$$(d)}</span>`:'')}<h3>${nb(t.own&&a.length===1?a[0].name:t.name)}</h3><span class="pr">${line2(t)}</span></button>`};
const headline=()=>{const c=S.things.filter(wanted).map(t=>({t,d:tfell(t)})).filter(x=>x.d>0).sort((a,b)=>b.d-a.d);if(!c.length)return'';const x=c[0];return`<button class="find" data-t="${x.t.id}">${esc(x.t.name)} is <b>${$$(x.d)} cheaper</b> than when you saved it.</button>`};
const wish=()=>{const a=S.things.filter(t=>wanted(t)&&fits(t)).sort((x,y)=>added(x)-added(y));
  $('wish').innerHTML=`<div class="top"><h1>Wishlist</h1><button class="ib" data-a="search" aria-label="Search everything">${ic('find')}</button></div>${headline()}
  <div class="chk"><span id="chkt">${checking?'':S.checked?`Prices checked ${ago(S.checked)}`:S.moved.length?`<button data-f="!" aria-pressed="${filt==='!'}">${S.found}</button>`:S.found}</span><button class="sbtn" data-a="check">Check now</button></div>
  <div class="row-x" id="wf">${filters()}</div>${a.length?`<div class="grid">${a.map(tile).join('')}</div>`:`<p class="none">Nothing on your wishlist here.</p>`}
  <p class="foot">Mock-up with invented shops and prices.</p>`;S.things.forEach(t=>delete t.pop)};
const added=t=>t.own&&t.opts.length?Math.min(...t.opts.map(o=>o.shops[0]?.h[0]?.[0]??0)):t.at;

// a pretend price check: what your relay would do, one shop at a time
const CH={'Student microscope':-40,'Hiking pack':0,'Socket set':-9,'Enamelled casserole':15};
const check=()=>{if(checking)return;const jobs=S.things.filter(wanted).flatMap(t=>live(t).flatMap(o=>o.shops.map(s=>({t,o,s}))));if(!jobs.length)return;checking=1;S.moved=[];if(filt==='!'){filt='';wish()}const gone=new Set(['Pop-up canopy, 3 m']);let i=0,dn=0,up=0,bad=0;const b=document.querySelector('[data-a=check]');if(b)b.hidden=true;
  const go=()=>{if(!checking)return;const j=jobs[i++];if(j){const e=$('chkt');if(e)e.textContent=`Checking ${j.s.n}, ${i} of ${jobs.length}`;
      if(gone.has(j.t.name))bad++;else if(last(j.s)?.[0]>0){const d=S.checked?CH[j.t.name]||0:0;j.s.h.push([0,last(j.s)[1]+d]);d<0?dn++:d>0&&up++;if(d)S.moved.push(j.t.id)}
      setTimeout(go,calm.matches?20:110);return}
    checking=0;S.checked=0;S.found=[dn&&`${dn} dropped`,up&&`${up} went up`,bad&&`${pl(bad,'shop')} couldn’t be read`].filter(Boolean).join(', ')||'No prices changed';hap([12,40,12]);draw()};go()};

/* ---------- kits ---------- */
const kits=()=>{$('kits').innerHTML=`<div class="top"><h1>Kits</h1><button class="ib" data-a="search" aria-label="Search everything">${ic('find')}</button></div>`+S.kits.map(k=>{const s=kitSum(k),a=k.has.map(thing);return`<button class="kit" style="--c:var(--${k.c})" data-k="${k.id}"><span class="hd"><h2>${esc(k.name)}</h2><b>${s.own} of ${s.n}</b></span><span class="bd">${a.slice(0,18).map(piece).join('')}</span><span>${toGo(k)}</span></button>`}).join('')+`<button class="newk" data-a="newkit">${ic('plus')}New kit</button>`};
const kitv=()=>{const k=kitOf(kat);if(!k)return;const s=kitSum(k),a=k.has.map(thing).filter(t=>kseg==='all'||!t.own),e=$('kit');e.style.setProperty('--c',`var(--${k.c})`);
  e.innerHTML=`<div class="bar"><button class="ib" data-a="back" aria-label="Back">${ic('back')}</button><button class="ib" data-a="kitmore" aria-label="Kit options">${ic('more')}</button></div>
  <textarea class="ti" id="kname" rows="1" maxlength="60" aria-label="Kit name">${esc(k.name)}</textarea>
  <p class="say">${s.n?s.need.length?`You own ${s.own} of ${s.n}. ${toGo(k)}.`:`You own all ${s.n}. Complete.`:'Add what goes in it, whether or not you own it yet.'}</p>
  ${s.need.length&&s.own?`<div class="seg"><button data-s="all" aria-pressed="${kseg==='all'}">Everything</button><button data-s="need" aria-pressed="${kseg!=='all'}">Still to get, ${s.need.length}</button></div>`:''}
  <div class="board">${a.map(t=>{const c=costs(t);return`<button data-t="${t.id}">${piece(t)}${nb(t.name)}${t.own?'':`<small>${live(t).length>1?`${live(t).length} options, `:''}${c.length?`${live(t).length>1?'from\u00a0':''}${about(c[0])}`:live(t).length?'no price':'not picked'}</small>`}</button>`}).join('')}<button data-a="kitadd"><span class="pc no add">${ic('plus')}</span>Add</button></div>`};

/* ---------- a thing: a product, a decision, a placeholder, or something you own ---------- */
const kitChips=t=>`<div class="wrap" id="tk">${S.kits.map(k=>`<button class="chip k" style="--c:var(--${k.c})" data-kt="${k.id}" aria-pressed="${k.has.includes(t.id)}"><i></i>${esc(k.name)}</button>`).join('')}</div>`;
const chart=(o,w=376)=>{const all=o.shops.flatMap(s=>s.h.map(h=>h[1]+s.ship)),s=bestShop(o);if(!s||s.h.length<2)return'';const h=s.h,T=Math.max(1,h[0][0]),lo=Math.min(...all)*.94,hi=Math.max(...all)*1.02,x=d=>(1-d/T)*(w-10)+5,y=v=>70-(v-lo)/(hi-lo)*58;
  let p='';h.forEach(([d,v],i)=>{const X=x(d),Y=y(v+s.ship);p+=i?`H${X}V${Y}`:`M${X} ${Y}`});p+=`H${w-5}`;const e=h.at(-1);
  return`<svg class="cht" viewBox="0 0 ${w} 96" role="img" aria-label="Price since you saved it"><path d="${p}V76H5Z" fill="var(--sf)"/><path d="${p}" fill="none" stroke="var(--ink)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${w-5}" cy="${y(e[1]+s.ship)}" r="6" fill="var(--down)" stroke="var(--bg)" stroke-width="2.5"/><text x="5" y="93">${ago(h[0][0])}</text><text x="${w-5}" y="93" text-anchor="end">now</text></svg>`};
const verdict=o=>{const s=bestShop(o);if(!s)return'No price yet.';const d=fell(o),a=age(o),low=last(s)[1]<=Math.min(...s.h.map(h=>h[1]));
  if(d>0)return`<b>${$$(d)} less</b> than when you saved it${low?', and the lowest you’ve recorded':''}.`;if(d<0)return`${$$(-d)} more than when you saved it.`;return a>90?`That price is from ${ago(a)}, so check it before deciding.`:s.h.length>1?'Same price as when you saved it.':`Saved ${ago(a)}.`};
const shops=o=>o.shops.length?o.shops.slice().sort((a,b)=>tot(a)-tot(b)).map(s=>`<div class="sh"><span><b>${esc(s.n)}</b><small>${s.h.length?`${s.ship?`${$$(last(s)[1])} plus ${$$(s.ship)} shipping`:'No shipping recorded'}, ${ago(last(s)[0])}`:'No price yet'}</small></span>${s.h.length?`<strong>${$$(tot(s))}</strong>`:''}</div>`).join(''):'<p class="mut">No shops yet.</p>';
const compare=t=>{const a=[...live(t),...t.opts.filter(o=>o.out)],c=costs(t),lo=c[0];
  return`<div class="cmp">${a.map(o=>{const p=cost(o),s=bestShop(o),d=fell(o);return`<div class="opt${o.out?' out':''}" data-o="${o.id}">${o.img?`<span class="ph" style="${ground(t)}">${im(o.img)}</span>`:`<span class="ph word" style="${ground(t)};font-size:18px">${esc(o.name)}</span>`}<h3>${esc(o.name)}</h3><div class="p">${p==null?'No price':$$(p)}<small${p===lo&&c.length>1?' class="lo"':''}>${p==null||o.out?'&nbsp;':p===lo?c.length>1?'Cheapest':'&nbsp;':`${$$(Math.round((p-lo)*100)/100)} more`}</small></div>
  <div class="w">${s?`<b>${esc(s.n)}</b>${d>0?`<i>Down ${$$(d)}</i> since saved`:o.shops.length>1?`Cheapest of ${o.shops.length} shops`:s.ship?`Includes ${$$(s.ship)} shipping`:'No shipping added'}`:o.shops[0]?`<b>${esc(o.shops[0].n)}</b>No price yet`:'No shop yet'}</div><textarea class="note" data-on="${o.id}" rows="2" placeholder="Your note" aria-label="Note on ${esc(o.name)}">${esc(o.note)}</textarea>
  <div class="act">${o.out?`<button class="go alt" data-out="${o.id}">Bring back</button><span class="txt"></span>`:`<button class="go" data-buy="${o.id}">Bought this</button><button class="txt" data-out="${o.id}">Rule out</button>`}</div></div>`}).join('')}<div class="opt new"><button data-a="addopt">${ic('plus')}Another option</button></div></div>`};
const thingv=()=>{const t=thing(at);if(!t)return;const e=$('thing'),a=live(t),many=t.opts.length>1,c=costs(t),keep=e.querySelector('.cmp')?.scrollLeft||0,top=e.querySelector('.sc')?.scrollTop||0;
  const hero=t.own||!many;let h=`<div class="sc"><div class="hero" style="${ground(t)}${!hero?';padding-bottom:0':''}"><div class="bar"><button class="ib" data-a="back" aria-label="Back">${ic('back')}</button><button class="ib" data-a="more" aria-label="More">${ic('more')}</button></div>${hero?photo(t):''}</div><div class="bd2"><textarea class="ti" id="tname" rows="1" maxlength="200" aria-label="Name">${esc(t.name)}</textarea>`;
  if(t.own){const w=t.own;h+=`<p class="say">${w.d<1?'Bought today':w.paid==null&&!w.shop?'You own this':`Bought ${ago(w.d)}`}${w.paid!=null?` for ${$$(w.paid)}`:''}${w.shop?` from ${esc(w.shop)}`:''}.</p>`;if(t.opts.length)h+=`<div class="sec"><h2>Looking at ${a.length===1?'a replacement':`${a.length} replacements`}</h2></div>${compare(t)}`}
  else if(many)h+=`<p class="say">${a.length===1?'One option left.':c.length?`${a.length} options, ${$$(c[0])} to ${$$(c.at(-1))} delivered.`:`${a.length} options.`}</p>${compare(t)}`;
  else if(a.length){const o=a[0];h+=`<p class="say">${verdict(o)}</p>${cost(o)!=null?`<div class="bigp">${$$(cost(o))}<small>delivered, ${esc(bestShop(o).n)}</small></div>`:''}${chart(o)}<div class="sec"><h2>Shops</h2><button class="sbtn" data-a="addshop">Add shop</button></div>${shops(o)}`}
  else h+='<p class="say">A placeholder. It holds a spot in your kits until you pick something.</p>';
  h+=`<div class="sec"><h2>Kits</h2></div>${kitChips(t)}<div class="sec"><h2>Notes</h2></div><textarea class="note" id="tnote" rows="1" placeholder="Size, colour, why you want it" aria-label="Notes">${esc(t.note)}</textarea></div></div>`;
  h+=t.own?t.opts.length?'':`<div class="dock"><button class="go alt" data-a="replace">Look for a replacement</button></div>`:many?'':a.length?`<div class="dock"><button class="go alt" data-a="another">Compare another</button><button class="go" data-buy="${a[0].id}">Bought it</button></div>`:`<div class="dock"><button class="go alt" data-a="have">I have one</button><button class="go" data-a="addopt">Add an option</button></div>`;
  e.innerHTML=h;const m=e.querySelector('.cmp');if(m)m.scrollLeft=keep;e.firstElementChild.scrollTop=top};
/* ---------- owned ---------- */
const into=new Set();
const mini=t=>{const i=shot(t);return i?`<span class="ph" style="${ground(t)}">${im(i)}</span>`:`<span class="ph word" style="${ground(t)}">${esc(t.name[0]||'')}</span>`};
const row=(t,end='')=>`${mini(t)}<span><b>${esc(t.name)}</b><small>${t.own&&t.opts.length?`Looking at ${pl(t.opts.length,'replacement')}`:inKits(t).map(k=>esc(k.name)).join(', ')||(t.own?'Not in a kit':'Wishlist')}</small></span>${end}`;
const owned=()=>{const a=S.things.filter(t=>t.own).sort((x,y)=>x.own.d-y.own.d||y.seq-x.seq||0),f=a.filter(t=>!inKits(t).length).length;
  $('osay').textContent=`${pl(a.length,'thing')}${f?`. ${f} ${f===1?'isn’t':'aren’t'} in a kit.`:', all in kits.'}`;
  $('ochips').classList.toggle('on',into.size>0);$('ochips').innerHTML='<span>Put in</span>'+S.kits.map(k=>`<button class="chip k" style="--c:var(--${k.c})" data-in="${k.id}" aria-pressed="${into.has(k.id)}"><i></i>${esc(k.name)}</button>`).join('');
  $('olist').innerHTML=a.map(t=>`<button class="own${t.pop?' pop':''}" data-t="${t.id}">${row(t,t.own.paid!=null?`<span class="mut">${$$(t.own.paid)}</span>`:'')}</button>`).join('');S.things.forEach(t=>delete t.pop)};

$('ochips').onmousedown=e=>e.preventDefault();   // keep the keyboard up while choosing a kit

/* ---------- drawing and moving about ---------- */
const draw=()=>{({wish,kits,own:owned})[tab]();if(kat)kitv();if(at)thingv()};
const TABS=[['wish','Wishlist'],['kits','Kits'],['own','Owned']];
$('tabs').innerHTML=TABS.map(([k,n])=>`<button data-tab="${k}">${ic(k)}${n}</button>`).join('')+`<button id="plus" data-a="save" aria-label="Save something">${ic('plus')}</button>`;
document.querySelector('#own [data-a=search]').innerHTML=ic('find');$('fast').querySelector('button').innerHTML=ic('plus');
const setTab=k=>{tab=k;TABS.forEach(([t])=>{$(t).hidden=t!==k;const b=$('tabs').querySelector(`[data-tab=${t}]`);t===k?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});draw()};
const shut={thing:()=>{at=null;$('thing').hidden=true;$('thing').innerHTML='';draw()},kit:()=>{kat=null;$('kit').hidden=true;draw()},win:()=>{$('win').hidden=true;draw()}};
const closers={thing:()=>vt(shut.thing),kit:()=>vt(shut.kit),win:()=>vt(shut.win)};
const close=e=>{if(e.hidden)return;drop(closers[e.id]);shut[e.id]()};
const open=(id,from)=>{const was=at;vt(()=>{at=id;$('thing').innerHTML='';$('thing').hidden=false;thingv()},from?.querySelector('.ph:not(.many):not(.word),.pc:not(.no):not(.nm):not(.miss)'),()=>$('thing').querySelector('.hero .ph:not(.word)'));if(!was)push(closers.thing)};
const openKit=id=>{kat=id;kseg='all';vt(()=>{$('kit').hidden=false;kitv();$('kit').scrollTop=0});push(closers.kit)};

/* ---------- saving ---------- */
const isLink=v=>/^(https?:\/\/|www\.)\S+$/i.test(v)||/^[\w-]+(\.[\w-]+)+\/\S*$/.test(v);
const fromLink=v=>{try{const u=new URL(/^https?:/i.test(v)?v:'https://'+v),slug=decodeURIComponent(u.pathname.split('/').filter(Boolean).at(-1)||'').replace(/\.\w+$/,'').replace(/[-_+]+/g,' ').trim();return{shop:u.hostname.replace(/^www\./,''),name:slug?slug[0].toUpperCase()+slug.slice(1):u.hostname}}catch{return null}};
const optFrom=v=>{const l=isLink(v)&&fromLink(v);return l?{...O(l.name,null,[[l.shop,[]]]),id:uid('o')}:{...O(v,null,[]),id:uid('o')}};
let sk=new Set();
const saveSheet=(kits=[])=>{sk=new Set(kits);sheet('Save something','',`<form id="sf"><input class="fd" id="sfin" autocomplete="off" enterkeyhint="done" placeholder="Paste a link, or type what you need" aria-label="Link or name"><p class="hint" id="sfh">A link saves that product. A name like “Water filter” saves a placeholder.</p><div class="wrap" id="sfk"></div><div class="acts"><button class="go">Save</button></div></form><button class="mi" data-a="share" style="margin-top:14px">${ic('link')}<span>Pretend to share a link from a shop</span></button>`);skd();setTimeout(()=>$('sfin')?.focus({preventScroll:true}),320)};
const skd=()=>{const e=$('sfk');if(e)e.innerHTML=S.kits.map(k=>`<button type="button" class="chip k" style="--c:var(--${k.c})" data-sk="${k.id}" aria-pressed="${sk.has(k.id)}"><i></i>${esc(k.name)}</button>`).join('')};
const add=(t,ks=[])=>{const n={id:uid('t'),name:'',at:0,seq:S.n,tags:[],note:'',opts:[],own:null,pop:1,...t};S.things.unshift(n);ks.forEach(k=>kitOf(k)?.has.push(n.id));return n};
const landed=()=>{filt='';if(kat)close($('kit'));if(at)close($('thing'));setTab('wish');$('wish').scrollTo({top:0})};
const save=v=>{v=v.trim();if(!v)return;const u=snap(),l=isLink(v)&&fromLink(v);const n=l?add({name:l.name,opts:[optFrom(v)]},[...sk]):add({name:v},[...sk]);hide();landed();hap(12);toast(l?`Saved from ${l.shop}`:`Saved ${n.name}`,'Undo',u)};
// what sharing would feel like with the relay on: saved at once, details arrive a moment later
const SH=[['Striped hammock','hammock',79,'Big River',14],['Cabin suitcase','carry-on',149,'Alpine Post',0],['Compact umbrella','umbrella',34,'Summit Co',0]];
const share=()=>{const s=SH[S.shared%SH.length],had=S.things.find(t=>t.name===s[0]);hide();landed();if(had){toast(`${s[0]} is already saved`,'Open',()=>open(had.id));return}
  const u=snap(),o={...O(s[0],null,[[s[3],[],s[4]]]),id:uid('o')},n=add({name:s[0],opts:[o],wait:1});S.shared++;draw();hap(12);toast(`Saved from ${s[3]}`,'Undo',u);
  setTimeout(()=>{const t=thing(n.id);if(!t)return;delete t.wait;t.opts[0].img=s[1];t.opts[0].shops[0].h=[[0,s[2]]];t.pop=1;draw();hap(8)},1500)};

/* ---------- buying ---------- */
let bid=null;
const buySheet=id=>{bid=id;const o=thing(at).opts.find(o=>o.id===id);sheet('What did you pay?',esc(o.name),o.shops.filter(s=>s.h.length).sort((a,b)=>tot(a)-tot(b)).map((s,i)=>`<button class="mi" data-paid="${o.shops.indexOf(s)}"><span>${esc(s.n)}</span><strong>${$$(tot(s))}</strong></button>`).join('')+`<form id="pf" style="display:flex;gap:8px;padding:10px 0 4px"><input class="fd" id="pfin" inputmode="decimal" autocomplete="off" placeholder="A different price" aria-label="A different price"><button class="go" style="flex:0 0 92px;height:58px">Save</button></form><button class="txt" data-paid="x">Skip the price</button>`)};
const buy=(paid,shop)=>{const t=thing(at),o=t.opts.find(o=>o.id===bid),rest=t.opts.filter(x=>x!==o),had=!!t.own,u=snap(),ks=inKits(t);
  t.own={opt:o,paid,shop,d:0};t.opts=[];t.seq=++S.n;if(!t.tags)t.tags=[];hide();hap([14,50,26]);
  if(!ks.length){close($('thing'));if(kat)close($('kit'));vt(()=>setTab('own'));t.pop=1;owned();toast(`${t.name} is yours`,'Undo',u);return}
  const k=ks.find(k=>k.id===kat)||ks[0],s=kitSum(k),e=$('win'),a=k.has.map(thing),i=a.indexOf(t),from=Math.max(0,Math.min(a.length-12,i-5)),b=a.slice(from,from+12);
  e.style.setProperty('--c',`var(--${k.c})`);
  e.innerHTML=`<div class="in" style="display:contents"><h1 style="--i:0">${!s.need.length?`${esc(k.name)} is complete`:`${nb(t.name)}, sorted`}</h1><div class="board" style="--i:1">${b.map(x=>x===t?piece(x).replace('class="pc','class="pc land'):piece(x)).join('')}</div>${ks.map((x,j)=>{const q=kitSum(x);return`<p class="ln" style="--i:${j+3}"><b>${esc(x.name)}</b> ${q.own} of ${q.n}. ${toGo(x)}.</p>`}).join('')}${rest.length?`<p class="ln" style="--i:6">${pl(rest.length,'other option')} cleared from your wishlist.</p>`:had?'<p class="ln" style="--i:6">Replaces the one you had.</p>':''}</div><div style="margin-top:auto;padding-top:18px"><button class="go" data-a="windone">Done</button><button class="txt" data-a="winundo">Undo</button></div>`;
  undoWin=u;vt(()=>{close($('thing'));e.hidden=false;e.scrollTop=0});push(closers.win);setTimeout(()=>hap([10,30,18]),900)};
let undoWin=null;

/* ---------- lists to pick from ---------- */
let pickK=null;
const order=(q,f)=>S.things.filter(f).filter(t=>q.toLowerCase().split(/\s+/).every(w=>[t.name,t.note,...t.tags,...t.opts.map(o=>o.name),...t.opts.flatMap(o=>o.shops.map(s=>s.n)),...inKits(t).map(k=>k.name)].join(' ').toLowerCase().includes(w))).sort((a,b)=>a.name.localeCompare(b.name));
const pickList=()=>{const q=$('pq').value.trim(),k=kitOf(pickK),a=order(q,()=>true),same=q&&S.things.some(t=>t.name.toLowerCase()===q.toLowerCase());
  $('pl').innerHTML=(q&&!same?`<div class="acts" style="padding:0 0 10px"><button class="go alt" data-new="own">I have ${esc(q)}</button><button class="go alt" data-new="need">I need ${esc(q)}</button></div>`:'')+a.map(t=>`<button class="own" data-pk="${t.id}" aria-pressed="${k.has.includes(t.id)}">${row(t)}<span class="ck">${ic('check')}</span></button>`).join('')};
const picker=id=>{pickK=id;sheet(`Add to ${esc(kitOf(id).name)}`,'',`<input class="fd" id="pq" type="search" autocomplete="off" placeholder="Find something, or name something new" aria-label="Find or add"><div id="pl" class="tall" style="padding-top:12px"></div>`);pickList()};
const searchList=()=>{const q=$('sq').value.trim(),a=q?order(q,()=>true):[];$('sl').innerHTML=q?a.length?a.map(t=>`<button class="own" data-t="${t.id}">${row(t,t.own?'<span class="mut">Owned</span>':'')}</button>`).join(''):'<p class="none">Nothing matches.</p>':'<p class="none">Names, shops, notes, tags and kits, across everything you want and own.</p>'};
const search=()=>{sheet('Search','',`<input class="fd" id="sq" type="search" autocomplete="off" aria-label="Search" placeholder="Try “tent barn” or “kitchen”"><div id="sl" class="tall" style="padding-top:8px"></div>`);searchList();setTimeout(()=>$('sq')?.focus({preventScroll:true}),320)};

/* ---------- actions ---------- */
const A={
  back:()=>pop(),save:()=>saveSheet(kat?[kat]:[]),search,check,share,windone:()=>pop(),
  winundo:()=>{pop();undoWin?.()},reset:()=>{S=seed();into.clear();filt='';setTab('wish');$('wish').scrollTop=0;toast('Back to the sample')},
  newkit:()=>sheet('New kit','',`<form id="nk"><input class="fd" id="nkin" autocomplete="off" maxlength="60" placeholder="Name, such as Kayak day trip" aria-label="Kit name"><div class="acts"><button class="go">Create</button></div></form>`)||setTimeout(()=>$('nkin')?.focus({preventScroll:true}),320),
  kitadd:()=>picker(kat),
  kitmore:()=>{const k=kitOf(kat);sheet(esc(k.name),'',`<div class="wrap" style="padding:4px 0 14px">${COLS.map(c=>`<button class="ib" data-col="${c}" aria-label="${c}" aria-pressed="${k.c===c}" style="background:var(--${c});color:var(--on)">${k.c===c?ic('check'):''}</button>`).join('')}</div><button class="mi" data-a="kitdel">${ic('trash')}<span>Remove this kit</span></button><p class="hint">What’s in it stays in Owned and Wishlist.</p>`)},
  kitdel:()=>{const k=kitOf(kat),u=snap();S.kits=S.kits.filter(x=>x!==k);into.delete(k.id);hide();close($('kit'));draw();toast(`Removed ${k.name}`,'Undo',u)},
  more:()=>{const t=thing(at),tags=[...new Set(S.things.flatMap(t=>t.tags))].sort();sheet(esc(t.name),'',`<div class="wrap" style="padding:2px 0 14px">${tags.map(g=>`<button class="chip" data-tg="${esc(g)}" aria-pressed="${t.tags.includes(g)}">${esc(g)}</button>`).join('')}</div><form id="tf"><input class="fd" id="tfin" autocomplete="off" maxlength="32" placeholder="New tag" aria-label="New tag"></form>${t.own?'':`<button class="mi" data-a="have" style="margin-top:8px">${ic('check')}<span>I already have this</span></button>`}<button class="mi" data-a="del">${ic('trash')}<span>Remove</span></button>`)},
  have:()=>{const t=thing(at),u=snap();t.own={opt:live(t).length===1?live(t)[0]:null,paid:null,shop:'',d:0};t.opts=[];hide();hap(12);draw();toast(`${t.name} is in Owned`,'Undo',u)},
  del:()=>{const t=thing(at),u=snap();S.things=S.things.filter(x=>x!==t);S.kits.forEach(k=>k.has=k.has.filter(i=>i!==t.id));hide();close($('thing'));draw();toast(`Removed ${t.name}`,'Undo',u)},
  addopt:()=>optSheet('Add an option',''),replace:()=>optSheet('Look for a replacement','You keep the one you have until you buy.'),
  another:()=>{const t=thing(at);sheet('What are you choosing?','Give the choice a name, then add the other option.',`<form id="cf"><input class="fd" id="cfn" autocomplete="off" value="${esc(t.name.split(',')[0])}" aria-label="Name for the choice"><input class="fd" id="cfo" autocomplete="off" placeholder="Paste a link, or type a name" aria-label="The other option"><div class="acts"><button class="go">Compare</button></div></form>`)},
  addshop:()=>sheet('Add a shop','',`<form id="shf"><input class="fd" id="shn" autocomplete="off" placeholder="Paste a link, or type the shop’s name" aria-label="Shop"><input class="fd" id="shp" inputmode="decimal" autocomplete="off" placeholder="Price" aria-label="Price"><div class="acts"><button class="go">Save</button></div></form>`)
};
const optSheet=(a,b)=>{sheet(a,b,`<form id="of"><input class="fd" id="ofn" autocomplete="off" placeholder="Paste a link, or type a name" aria-label="Link or name"><input class="fd" id="ofp" inputmode="decimal" autocomplete="off" placeholder="Price, if you know it" aria-label="Price"><div class="acts"><button class="go">Add</button></div></form>`);setTimeout(()=>$('ofn')?.focus({preventScroll:true}),320)};
const num=v=>{const n=parseFloat(String(v).replace(/[^\d.]/g,''));return n>0?n:null};
const F={
  sf:()=>save($('sfin').value),
  fast:()=>{const v=$('fastin').value.trim();if(!v)return;const u=snap();add({name:v,own:{opt:null,paid:null,shop:'',d:0}},[...into]);$('fastin').value='';hap(10);owned();$('own').scrollTop=0;$('fastin').focus({preventScroll:true});toast(`Added ${v}`,'Undo',u)},
  pf:()=>{const n=num($('pfin').value);if(n==null){$('pfin').focus();return}buy(n,'')},
  nk:()=>{const v=$('nkin').value.trim();if(!v)return;const k={id:uid('k'),name:v,c:COLS.find(c=>!S.kits.some(k=>k.c===c))||COLS[S.kits.length%6],has:[]};S.kits.push(k);hide();draw();openKit(k.id);hap(12);setTimeout(()=>picker(k.id),480)},
  tf:()=>{const v=$('tfin').value.trim().toLowerCase(),t=thing(at);if(!v)return;if(!t.tags.includes(v))t.tags.push(v);A.more();draw()},
  of:()=>{const v=$('ofn').value.trim();if(!v){$('ofn').focus();return}const t=thing(at),u=snap(),o=optFrom(v),p=num($('ofp').value);if(p!=null){o.shops[0]??={n:'Shop not set',h:[],ship:0};o.shops[0].h=[[0,p]]}t.opts.push(o);hide();hap(12);draw();toast(`Added ${o.name}`,'Undo',u)},
  cf:()=>{const n=$('cfn').value.trim(),v=$('cfo').value.trim();if(!n||!v){$(n?'cfo':'cfn').focus();return}const t=thing(at),u=snap();t.name=n;t.opts.push(optFrom(v));hide();hap(12);draw();toast(`Choosing between ${t.opts.length}`,'Undo',u)},
  shf:()=>{const v=$('shn').value.trim(),p=num($('shp').value);if(!v||p==null){$(v?'shp':'shn').focus();return}const u=snap(),l=isLink(v)&&fromLink(v);live(thing(at))[0].shops.push({n:l?l.shop:v,h:[[0,p]],ship:0});hide();hap(12);draw();toast('Shop added','Undo',u)}
};
app.addEventListener('submit',e=>{e.preventDefault();F[e.target.id]?.()});
app.addEventListener('input',e=>{const i=e.target.id,v=e.target.value,t=at&&thing(at);
  if(i==='pq')pickList();else if(i==='sq')searchList();
  else if(i==='sfin'){const l=isLink(v.trim())&&fromLink(v.trim());$('sfh').textContent=l?`Saves a product from ${l.shop}.`:v.trim()?'Saves a placeholder. Add options when you start looking.':'A link saves that product. A name like “Water filter” saves a placeholder.'}
  else if(i==='tname'&&v.trim()){t.name=v.replace(/\n/g,' ').trim();if(t.opts.length===1&&!t.own)t.opts[0].name=t.name}
  else if(i==='tnote')t.note=v;else if(i==='kname'&&v.trim())kitOf(kat).name=v.replace(/\n/g,' ').trim();
  else if(e.target.dataset.on)t.opts.find(o=>o.id===e.target.dataset.on).note=v});
app.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.ti')){e.preventDefault();e.target.blur()}});
app.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.closest('#toast'))return;const d=b.dataset,t=at&&thing(at);
  if(d.tab){if(d.tab===tab){$(tab).scrollTo({top:0,behavior:'smooth'});return}hap(5);setTab(d.tab);if(!calm.matches)$(tab).animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});return}
  if(d.a)return A[d.a]();
  if('f'in d){filt=filt===d.f?'':d.f;hap(5);const x=$('wf').scrollLeft;wish();$('wf').scrollLeft=x;return}
  if(d.pk){const k=kitOf(pickK),i=k.has.indexOf(d.pk);i<0?k.has.push(d.pk):k.has.splice(i,1);hap(8);b.setAttribute('aria-pressed',i<0);draw();return}
  if(d.new){const n=add({name:$('pq').value.trim(),own:d.new==='own'?{opt:null,paid:null,shop:'',d:0}:null},[pickK]);hap(12);$('pq').value='';pickList();draw();$('pq').focus({preventScroll:true});return}
  if(d.t){hap(5);if(b.closest('#sheet'))hide();open(d.t,b.closest('#sheet')?null:b);return}
  if(d.k){hap(5);openKit(d.k);return}
  if(d.s){kseg=d.s;hap(5);kitv();return}
  if(d.kt){const k=kitOf(d.kt),i=k.has.indexOf(t.id);i<0?k.has.push(t.id):k.has.splice(i,1);hap(8);draw();return}
  if(d.in){into.has(d.in)?into.delete(d.in):into.add(d.in);hap(6);const x=$('ochips').scrollLeft;owned();$('ochips').scrollLeft=x;return}
  if(d.sk){sk.has(d.sk)?sk.delete(d.sk):sk.add(d.sk);hap(6);skd();return}
  if(d.tg){const i=t.tags.indexOf(d.tg);i<0?t.tags.push(d.tg):t.tags.splice(i,1);hap(6);b.setAttribute('aria-pressed',i<0);draw();return}
  if(d.col){kitOf(kat).c=d.col;hap(6);draw();A.kitmore();return}
  if(d.out){const o=t.opts.find(o=>o.id===d.out);o.out=!o.out;hap(10);vt(draw);return}
  if(d.buy)return buySheet(d.buy);
  if(d.paid){const o=t.opts.find(o=>o.id===bid),s=o.shops[+d.paid];return s?buy(tot(s),s.n):buy(null,'')}
});
const start=d=>{if(d?.S?.things)S=d.S;setTab(TABS.some(([k])=>k===d?.tab)?d.tab:'wish')};
const hot=window.claude?.hot;hot?.snapshot?.(()=>({S,tab}));
hot?.ready?hot.ready(start):start(hot?.data);
}
