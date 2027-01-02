// Deterministic DOM-lifecycle regression for the actual launch controller in
// index.html. No fake network progress, WebGL performance, or viewport claims.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const html=read('../game/index.html'),alt=read('../game/light/index.html'),js=read('../game/light/harbour-title.js'),css=read('../game/light/harbour-title.css');
assert.equal(html,alt);assert(!html.includes('url(assets/tex-189ffea1bc15c0.jpeg)'));assert(!/<script[^>]+src="(?:\/vh-media|assets\/engine|light\/game)\.js|rel="modulepreload"/.test(html));assert(html.includes('src="light/harbour-shore13.avif"'));
assert(!html.includes('harbour-evening12') && !html.includes('harbour-junk13') && !css.includes('harbour-evening12'));
assert.match(css,/#bootScreen.title11:not\(\[data-phase=title\]\)[^}]*display:none!important/);
assert(css.includes("outline:0!important;box-shadow:none!important;border:0;background:none"));
assert(!css.includes(':is(#arrival13,.status11){display:none}'),'an ID in :is() must not hide the status in active phases');
assert(css.includes('#bootScreen.title11:is([data-phase=waiting],[data-phase=failed]) #launchStatus11{display:block'));
assert(js.includes("await preview.firstPaint") && js.includes("preview?.reveal()") && js.includes("disposeMap()"));
const logoOf=(s,rx)=>s.match(rx)?.[1].match(/<path[^>]+d="([^"]+)/)?.[1];
assert.equal(logoOf(html,/<h1 aria-label="維港風雲">([\s\S]*?)<\/h1>/),logoOf(html,/<div class="brand32">([\s\S]*?)<\/div>/));
assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);assert.match(css,/orientation:portrait/);assert.match(css,/max-height:520px/);
assert(html.includes('src="light/harbour-title.js"'));assert(!css.includes('harbour-title-chart.svg'));
const ids=[...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1]);
for(const id of new Set(ids))assert.equal(html.split('id="'+id+'"').length,2,'controller binding '+id);
const g=read('../game/light/game.js');for(const k of ['hk.harbour.p3.graphics.quality.v1','hk.harbour.p3.resolution.v1','__hkQuality','__hkResolution'])assert(g.includes(k)&&js.includes(k));
class Node{
 constructor(id,tag){this.id=id;this.tagName=tag;this.nodeType=1;this.events={};this.dataset={};this.children=[];this.style={};this.value='';this.attrs={};this.hidden=false;this.inert=false;this.classes=new Set;this.classList={add:v=>this.classes.add(v),remove:v=>this.classes.delete(v),contains:v=>this.classes.has(v)}}
 get textContent(){return this._text||''}set textContent(v){this.children=[];this._text=v}
 addEventListener(k,fn){(this.events[k]??=[]).push(fn)}
 emit(k,p={}){for(const f of this.events[k]||[])f({currentTarget:this,target:this,stopImmediatePropagation(){},stopPropagation(){},preventDefault(){},...p})}
 setAttribute(k,v){this.attrs[k]=v;if(k==='inert')this.inert=true}
 getAttribute(k){return this.attrs[k]}
 hasAttribute(k){return k==='data-panel'?this.dataset.panel!=null:k in this.attrs}
 contains(n){for(;n;n=n.parent)if(this===n)return true;return false}
 closest(s){for(let n=this;n;n=n.parent)if(s==='[inert]'&&n.inert)return n;return null}
 append(...ns){for(const n of ns){n.parent=this;this.children.push(n)}}
 replaceChildren(...ns){this.children=[];this.append(...ns)}
 walk(){return [this,...this.children.flatMap(x=>x.walk())]}
 querySelectorAll(){return this.walk().filter(x=>['BUTTON','A','SELECT'].includes(x.tagName))}
 querySelector(s){return this.walk().find(x=>(s.includes('button')&&x.tagName==='BUTTON')||(s.includes('a')&&x.tagName==='A'))}
 getClientRects(){for(let n=this;n;n=n.parent)if(n.hidden)return [];return [{}]}
 select(){this.selected=true}setSelectionRange(a,b){this.selection=[a,b]}focus(){this.doc.activeElement=this}blur(){this.doc.activeElement=this.doc.body}
}
function run(query=''){
 const nodes={},w=new Node('window','WINDOW'),doc={},events=[],storage=new Map(),observers=[],timeouts=[];
 const make=(id,t)=>{const n=new Node(id,t);n.doc=doc;if(id)nodes[id]=n;return n},body=doc.body=make('','BODY');
 const add=(parent,id,t='DIV')=>{const n=make(id,t);parent.append(n);return n};
 const root=add(body,'bootScreen');body.dataset.vhLaunch='active';root.dataset.phase='title';
 const arriv=add(root,'arrival13');const nav=add(root,'launchActions11');for(const id of ['launchStart11','launchGraphicsBtn11','launchControlsBtn11'])add(nav,id,'BUTTON');
 const panel=add(root,'launchPanel11');panel.hidden=true;add(panel,'launchBack11','BUTTON');add(panel,'launchPanelCode11');
 const graphics=add(panel,'launchGraphics11'),controls=add(panel,'launchControls11');add(graphics,'launchQuality11','SELECT');add(graphics,'launchPixels11','SELECT');add(graphics,'launchSettingsNote11');
 const status=add(root,'launchStatus11');for(const id of ['launchStage11','bootFill','bootRing','bootSub','bootPct'])add(status,id);
 const pause=add(body,'escMenuModal'),graphicsPage=add(pause,'v32-display'),reportGroup=add(graphicsPage,'vhLoadReport13');
  for(const [id,tag] of [['vhLoadReportBtn13','BUTTON'],['vhLoadText13','TEXTAREA'],['vhCopyLoad13','BUTTON'],['vhLoadCopyStatus13','SPAN']])add(id==='vhLoadReportBtn13'?graphicsPage:reportGroup,id,tag);reportGroup.hidden=true;
 const hud=add(body,'fpsBadge'),preInert=add(body,'preInert'),vp=add(body,'viewport');preInert.inert=true;
 Object.assign(doc,{head:{appendChild(n){events.push(n);Promise.resolve().then(()=>n.onload())}},getElementById:k=>nodes[k],activeElement:body,createElement:t=>make('',t.toUpperCase()),createTextNode:t=>{const n=make('','#');n.textContent=t;return n}});
 class Obs{constructor(fn){this.fn=fn;observers.push(this);this.watches=[]}observe(n){this.watches.push(n)}disconnect(){this.done=true}}
 w.tick=100;w.performance={now:()=>w.tick,getEntriesByType:()=>[]};w.sessionStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
 const ctx={window:w,document:doc,location:{search:query,href:'https://vh.local/'+query,reload(){}},URL,URLSearchParams,Date,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},MutationObserver:Obs,clearTimeout:()=>{},setTimeout:(fn,t)=>timeouts.push([fn,t]),getComputedStyle:n=>({visibility:'visible'})};
 vm.runInNewContext(js,ctx,{importModuleDynamically:async url=>{
  assert.equal(url,'/light/arrival-overview13.mjs');return import('data:text/javascript,'+encodeURIComponent(`export function mountArrivalOverview(n){n.dataset.render='white';return {firstPaint:Promise.resolve(true),progress(p){n.dataset.percent=p},reveal(){n.dataset.render='reveal'},dispose(){n.dataset.render='disposed'}}}`))
 }});
 const report=(node,rec)=>{for(const o of observers)if(!o.done&&o.watches.includes(node))o.fn(rec)};
 return {w,doc,events,n:nodes,root,hud,preInert,vp,add,storage,report,timeouts};
}
{
 let {w,doc,n,root,hud,preInert,vp,add,storage,report,events,timeouts}=run('?v=current');assert(root.contains(doc.activeElement));assert.equal(w.__vhTitleEnterRequested,false);assert(hud.inert&&vp.inert);
 const late=add(doc.body,'late');report(doc.body,[{addedNodes:[late]}]);assert(late.inert);
 n.launchGraphicsBtn11.emit('click');assert.equal(root.dataset.panel,'graphics');assert(!n.launchPanel11.hidden);assert.equal(doc.activeElement,n.launchBack11);
 n.launchQuality11.value='medium';n.launchQuality11.emit('change');n.launchPixels11.value='1.25';n.launchPixels11.emit('change');assert.equal(storage.get('hk.harbour.p3.graphics.quality.v1'),'medium');
 n.launchBack11.emit('click');assert(n.launchPanel11.hidden);assert.equal(doc.activeElement,n.launchGraphicsBtn11);
 n.launchControlsBtn11.emit('click');assert(!n.launchControls11.hidden&&n.launchGraphics11.hidden);
 w.emit('keydown',{key:'Escape',code:'Escape',type:'keydown'});assert(n.launchPanel11.hidden);
 assert.equal(timeouts.length,0);assert.equal(events.length,0,'absolutely no fetch during title and settings');
 w.__vhTitleEntered();w.__vhTitleCameraVisible();w.__vhTitleSceneReady();w.__hkBootProgress(95,'out of phase');
 assert(!root.inert&&!root.dataset.ready&&!root.classList.contains('live11')&&!n.bootPct.textContent);
 w.__hkArrival74={source:'star-ferry'};n.launchStart11.emit('click');n.launchStart11.emit('click');assert(w.__vhTitleEnterRequested);assert.equal(root.dataset.phase,'waiting');
 assert.deepEqual(events.map(e=>e.src),['/vh-media.js','/assets/engine.js']);await new Promise(resolve=>setTimeout(resolve,0));assert.deepEqual(events.map(e=>e.src),['/vh-media.js','/assets/engine.js','/light/game.js']);assert.equal(events[2].type,'module');
 w.__hkBootProgress(55,'真實階段 A');w.__hkBootProgress(25);assert.equal(n.bootPct.textContent,'55%');w.__hkBootProgress(100,'暖機末格');assert.equal(n.bootPct.textContent,'99%');
 if(process.execArgv.includes('--experimental-vm-modules')){assert.equal(n.arrival13.dataset.render,'white');assert.equal(n.arrival13.dataset.percent,99)}
 const changes=[];w.__hkQuality={current:'high',set:(k,v)=>changes.push(['q',k,v])};w.__hkResolution={current:'auto',set:(k,v)=>changes.push(['r',k,v])};assert.equal(changes.length,0);
 w.__vhTitleCameraVisible();assert(root.classList.contains('live11'));w.__vhTitleSceneReady();assert.equal(root.dataset.ready,'yes');assert.deepEqual(changes,[['q','medium',false],['r','1.25',false]]);assert.equal(n.bootPct.textContent,'100%');
 assert.equal(n.launchStage11.textContent,'尖沙咀　／　天星碼頭');if(process.execArgv.includes('--experimental-vm-modules'))assert.equal(n.arrival13.dataset.render,'reveal');
 w.__vhTitleEntered();if(process.execArgv.includes('--experimental-vm-modules'))assert.equal(n.arrival13.dataset.render,'disposed');assert(root.inert&&root.classList.contains('hidden'));assert(!hud.inert&&!vp.inert&&!late.inert&&preInert.inert);assert(!doc.body.dataset.vhLaunch);
}
{
 const {w,n,root}=run('?resume=1');n.launchStart11.emit('click');assert.equal(root.dataset.phase,'waiting');assert.equal(w.__vhTitleRequestEnter(),false);w.__vhTitleEntered();assert(!root.inert,'cannot enter before true scene readiness');w.__hkBootProgress(42,'載入中');assert.equal(n.bootPct.textContent,'42%');
 w.emit('error',{target:w,message:'optional texture unavailable'});assert(!w.__hkBootFailed);
 w.__vhTitleSceneReady();assert.equal(n.launchStage11.textContent,'進入街景');w.__vhTitleEntered();assert(root.inert);
}
{
 const {w,root,n}=run();w.emit('error',{target:w,message:'Error creating WebGL context.'});assert(w.__hkBootFailed&&root.dataset.phase==='failed');assert(n.bootSub.querySelector('button'));assert.equal(w.__vhTitleRequestEnter(),false);
}
{
 const {w,root,n,doc,report}=run();w.__hkBootFailed=true;n.bootSub.append(doc.createElement('button'));report(n.bootSub,[{}]);assert.equal(root.dataset.phase,'failed');assert(n.bootSub.querySelector('button'));
}
for(const query of ['?view=kcr','?test=turn','?inspect=1','?before=1','?check=1']){const {w,root}=run(query);assert(w.__vhTitleEnterRequested);assert.equal(root.dataset.phase,'waiting');w.__vhTitleEntered();assert(root.inert)}
for(const query of ['?v=a','?tier=low','?district=central','?resume=1','?time=19'])assert.equal(run(query).w.__vhTitleEnterRequested,false,query);
{
 const {w,n,doc}=run();
 const key=k=>w.emit('keydown',{key:k,code:k,type:'keydown'});
 n.launchStart11.focus();key('ArrowRight');assert.equal(doc.activeElement,n.launchGraphicsBtn11);key('ArrowRight');assert.equal(doc.activeElement,n.launchControlsBtn11);key('ArrowRight');assert.equal(doc.activeElement,n.launchStart11);
 n.launchGraphicsBtn11.emit('click');n.launchQuality11.focus();key('Escape');assert.equal(doc.activeElement,n.launchGraphicsBtn11);
}
{
 const {w,doc,n,storage,events}=run();assert(n.vhLoadReport13.hidden&&n.escMenuModal.inert);
 w.tick=1000;w.__vhTitleRequestEnter();await new Promise(r=>setTimeout(r,0));w.tick=29000;
 w.__vhStreetCacheStats={cityRequests:5,cityHits:4,cityDownloads:1,cityHitBytes:3145728,cityDownloadedBytes:1048576};
 w.__vhMipStats13={hits:3,sourceLoads:2,hitBytes:2097152};w.__hkArrivalSummary13=()=>({diskRecipeHits:2,generatedRecipes:1,fallbackRecipes:0,materialReadMs:250,materialBakeMs:2000,slowest:[['城市',2000]]});
 w.__hkArrivalTimings12={moduleAt:1300,stamps:{assetsVerified:26000,rendererReady:28000,entered:31000},stages:[{name:'GPU 上傳',start:28000,ms:1000}],gpu:{textureInits:5}};w.__vhTitleCameraVisible();w.tick=31001;w.__vhTitleSceneReady();w.__vhTitleEntered();
 n.vhLoadReportBtn13.emit('click');assert(!n.vhLoadReport13.hidden);const s=n.vhLoadText13.value;assert(s.includes('按下開始 → 可操作：30.0 秒')&&s.includes('城市 2.00 秒')&&s.includes('下載 1.00 MiB')&&s.includes('同一分頁上一回：未量得')&&s.includes('INT-15')&&s.includes('渲染器設定完成：27.0 秒（+2.00 秒）')&&s.includes('GPU 上傳：1.00 秒')&&s.includes('textureInits=5'));assert.equal(storage.get('vh.harbour.int13.last-load-ms'),'30000');
 const before=events.length;n.vhCopyLoad13.emit('click');assert.equal(doc.activeElement,n.vhLoadText13);assert.deepEqual(n.vhLoadText13.selection,[0,s.length]);assert(n.vhLoadCopyStatus13.textContent.includes('已選取'));
 let copied;w.navigator={clipboard:{writeText:async s=>{copied=s}}};n.vhCopyLoad13.emit('click');await Promise.resolve();assert.equal(copied,s);assert.equal(events.length,before,'no network for report');
 n.vhLoadReportBtn13.emit('click');assert(n.vhLoadReport13.hidden&&n.vhLoadReportBtn13.getAttribute('aria-expanded')==='false');
}
console.log('PASS INT13 title UI: no engine, media, scene, resources or watchdog on idle/settings; dynamic Start order and duplicate click guard; two identical entrances & logo, cold/ready/early/late start, progress cap, preview query routing, both settings and panels, keyboard Escape/focus, dynamic inert restoration, two fatal paths, optional failure recovery, local load report and copy/selection fallback. Stubbed DOM; no GPU or FPS claim.');
