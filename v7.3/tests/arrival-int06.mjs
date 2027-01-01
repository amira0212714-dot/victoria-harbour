import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {T as THREE,GLTFLoader} from './engine.mjs';
import {prepare as prepareBanks} from '../game/light/banks.js';
import {prepare as prepareCentral} from '../game/light/central.js';
import {install as installQuarter} from '../game/v6/quarter.js';
import {installCentral} from '../game/v6/centralTower.js';
import {installStreets} from '../game/v6/streets.js';
import {installDistricts} from '../game/v6/districts.js';
// Exercise the actual source functions and actual on-disk glTF/meshopt data.
// Node cannot decode GPU compressed textures nor exercise WebGL, so the
// texture handles below are test doubles after checking every KTX2 header.
globalThis.window=globalThis;globalThis.self=globalThis;
globalThis.ProgressEvent=class ProgressEvent{constructor(type,v){this.type=type;Object.assign(this,v)}};
const src=fs.readFileSync('light/game.js','utf8');
const entries={clock:{x:30,z:49},west:{x:-613,z:996},boc:{x:-496.5,z:-1269.5},central:{x:-678,z:-794}};
entries.ferry=Function('return '+src.match(/ferry:({x:-33,z:54[^}]+})/)[1])();
const arrival=Function('p1Params','p2Entries',src.slice(src.indexOf('function hkArrival(){'),src.indexOf('    const hkOpening='))+';return hkArrival()');
assert.deepEqual(arrival(new URLSearchParams(),entries),entries.ferry);
assert.deepEqual(arrival(new URLSearchParams('district=west'),entries),entries.west);
assert.deepEqual(arrival(new URLSearchParams('view=bocTower'),entries),entries.boc);
const choose=Function('p2Entries',src.slice(src.indexOf('function chooseFerrySpawn74('),src.indexOf('    const hkArrivalStatus74='))+';return chooseFerrySpawn74')(entries);
const geo=JSON.parse(src.match(/const k3=\(\(\)=>\{\s*const d=(\{.*?\}), segs=/s)[1]); // map7 actual polygon and roads
const inside=(x,z)=>geo.poly.reduce((inside,[a,b],i)=>{const [c,d]=geo.poly[(i+1)%geo.poly.length];return ((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))?!inside:inside},false);
const distance=(x,z,edges)=>Math.min(...edges.map((a,i)=>{const b=edges[(i+1)%edges.length],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/l));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)}));
const at=choose((x,z)=>inside(x,z)&&distance(x,z,geo.poly)>.85);
assert.equal(at.x,-33);assert.equal(at.z,54);
const ferry={x:-36,z:19,w:22.4,d:38};
assert.ok(at.z>ferry.z+ferry.d/2+1);
assert.equal(choose((x,z)=>inside(x,z)&&Math.hypot(x+33,z-54)>.25).x,-32.5);
assert.throws(()=>choose(()=>false),/找不到安全行人出生點/);
console.log('Arrival polygon, fallback free search and explicit view/district checks:',at,'land margin',distance(at.x,at.z,geo.poly));
const readLog=new Map();
let failClock=false;
const originFetch=globalThis.fetch;
globalThis.fetch=async function(url,opts){
 const u=new URL(url);
 if(u.protocol!=='file:')return originFetch(url,opts);
 const path=fileURLToPath(u);
 if(failClock&&path.endsWith('/geo/kcr-0.glb'))return new Response(null,{status:404});
 try{
  const b=await fsp.readFile(path);readLog.set(path,b.length);return new Response(b);
 }catch(e){return new Response(null,{status:404})}
};
const gpu={capabilities:{getMaxAnisotropy:()=>8},initTexture(t){assert.ok(t.image)}};
const tex=()=>new THREE.DataTexture(new Uint8Array([128,128,255,255]),1,1);
let kCount=0;
const ktx={async _createTexture(b){
  const v=new DataView(b);const a=new Uint8Array(b,0,12);
  assert.deepEqual([...a],[0xab,0x4b,0x54,0x58,0x20,0x32,0x30,0xbb,0x0d,0x0a,0x1a,0x0a]);
  assert.ok(v.getUint32(20,true)>0 && v.getUint32(24,true)>0);
  kCount++;return tex();
 },async loadAsync(u){const r=await fetch(u);if(!r.ok)throw Error('missing KTX '+u);return this._createTexture(await r.arrayBuffer())}};
class TextureLoader{async loadAsync(){return tex()}}
const T={...THREE,TextureLoader};
const globals={uDaylight:{value:.8},uSunsetGlow:{value:.1},uCloudCover:{value:.2},uTime:{value:0}};
const hkIsl={local:z=>z+420};
const scene=new T.Scene();
const props={scene,renderer:gpu,ground:.75,hkIsl,globals,maps:{worn:tex(),wornR:tex(),clock:tex()},sharedK:async()=>ktx};
console.log('Preparing authoritative bank meshes...');
const [banks,central]=await Promise.all([prepareBanks(T,false),prepareCentral(T,false)]);
const bank=banks.mount(props),ct=central.mount(props);
const clock=bank.buildings.find(b=>b.label==='尖沙咀鐘樓'&&b.x===43&&b.z===68);
const centerEye=new T.Vector3(at.x,2.4,at.z);
await bank.preload(centerEye);
assert.ok(clock);
function slab(x,z){
 const g=new T.PlaneGeometry(1400,1400,1,1);g.rotateX(-Math.PI/2);g.translate(x,.715,z);
 const o=new T.Mesh(g,new T.MeshStandardMaterial());scene.add(o);return o;
}
const ground0=slab(-506.9,-877.6),ground2=slab(43,68);
window.__harbourGroundSlabs=[ground0,null,ground2];
const legacy=new T.Group();legacy.add(new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshStandardMaterial()));scene.add(legacy);
window.__clockTowerUplight=new T.PointLight();legacy.add(window.__clockTowerUplight);
const common={T,GLTFLoader,scene,renderer:gpu,city:bank,mobile:false,globals,wet:m=>m,probes:null};
// Inject a missing genuine mesh: nothing may commit partially.
failClock=true;
const unsuccessful=installQuarter({...common,deck:ground2,legacy,ripples:tex()});
await unsuccessful.preload(centerEye);
assert.equal(window.__vh06.phase,'fallback');assert.equal(legacy.parent,scene);assert.ok(!clock.replaced6);
failClock=false;
const quarter=installQuarter({...common,deck:ground2,legacy,ripples:tex()});
assert.ok(quarter);
const tower=installCentral({...common,deck:ground0,central:ct});
assert.ok(tower);
await Promise.all([quarter.preload(centerEye),tower.update(centerEye)]);
assert.equal(window.__vh06.phase,'ready');assert.equal(legacy.parent,null);assert.equal(window.__clockTowerUplight.parent.name,'TST-C3 / Former KCR Clock Tower');
assert.equal(clock.replaced6,true);assert.equal(clock.body,null);
assert.equal(window.__boc06.phase,'skyline');
const oldBench=new T.Group();oldBench.add(new T.Mesh(new T.BoxGeometry(2,1,1),new T.MeshStandardMaterial()));scene.add(oldBench);
const oldShore=new T.Mesh(new T.BoxGeometry(2,1,1),new T.MeshStandardMaterial());scene.add(oldShore);
const streets=installStreets({...common,legacy:[{o:oldBench,id:'bench',x:11,z:50,yaw:0}],shore:[oldShore]});
await streets.preload(centerEye);
assert.equal(window.__street6.tst.phase,'ready');assert.equal(oldBench.parent,null);assert.equal(oldShore.parent,null);
assert.ok(bank.terraces.every(b=>b.replaced6));
console.log('Clock, terraces and procedural city objects retired:',window.__vh06,window.__street6.tst,window.__boc06);
const raised0=slab(-506.9,-877.6),raised2=slab(43,68);
const plan=JSON.parse(fs.readFileSync('v6/district/plan.json','utf8'));
const oldRows=plan.filter(c=>c.blocks.length).map(c=>{const [b]=c.blocks;const o=new T.Group();o.add(new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial()));scene.add(o);return {x:b.x,z:b.z,parts:[o]}});
const district=installDistricts({...common,central:ct,slabs:window.__harbourGroundSlabs,sidewalks74:[raised2,raised0],legacy:oldRows});
await district.preload(centerEye,true);
const pre=window.__district6.preflight74;
console.log('District asset preflight:',pre,window.__harbour7.preload74,window.__harbour7.errors);
assert.equal(pre.pending,0);assert.deepEqual(pre.missing,[]);assert.deepEqual(pre.missingSkyline,[]);assert.equal(pre.retired,pre.cells);assert.equal(pre.decks,2);assert.equal(pre.raised,2);
assert.ok(oldRows.every(r=>r.parts.every(o=>o.parent===null)));
assert.ok(window.__harbour7.preload74.complete);assert.deepEqual(window.__harbour7.errors,{});
const st=await bank.preload(centerEye);
assert.deepEqual(st.missing,[]);
const ph=await bank.preloadPhotos74(centerEye);
assert.equal(ph.wanted,ph.resident);
assert.ok([...bank.active].every(t=>t.mix.value===1));
console.log('Bank street meshes and finished photo fade:',st,ph);
const valid=bank.buildings.filter(b=>b.replaced6),removed=valid.every(b=>!b.body&&!b.lower&&!b.shop&&!b.entrance);
assert.ok(removed);
bank.update(new T.Vector3(43,2.4,68),true);bank.update(new T.Vector3(0,2.4,35),true);
assert.ok(valid.every(b=>!b.body&&!b.lower&&!b.shop&&!b.entrance));
console.log('Old building nodes permanently retired',valid.length,'and never recreated when moving cameras. KTX2 test handles',kCount,'files',readLog.size);

// Exercise map-only resident LODs against actual 36 districts and the authored
// substitutes. No source request, no resource disposal, and no player LOD status
// changes while moving an independent map camera between both shores.
const mapRoots=[district.root,scene.getObjectByName('TST-C3 / Former KCR Clock Tower'),scene.getObjectByName('HK-C3 / Central'),...scene.children.filter(o=>o.name.startsWith('V6 /')&&o!==district.root)].filter(Boolean);
const beforeMap=new Map();for(const root of mapRoots)root.traverse(o=>beforeMap.set(o,{visible:o.visible,cast:o.castShadow,parent:o.parent}));
const cells=district.plan.filter(c=>c.active),levels=cells.map(c=>c.levels.slice()),status=cells.map(c=>({...c.status})),fetchCalls=[];
const guarded=globalThis.fetch;globalThis.fetch=(url,opts)=>{fetchCalls.push(String(url));return guarded(url,opts);};
for(const eye of [new T.Vector3(-33,1550,54),new T.Vector3(-562,340,-720),new T.Vector3(1650,2400,-939)]){
 for(const model of [district,quarter,tower,streets])model.mapView(eye);
 assert.ok(cells.every(c=>c.levels.some(l=>l?.model.visible)));
 cells.forEach((c,i)=>{assert.deepEqual(c.levels,levels[i]);assert.equal(c.status.target,status[i].target);assert.equal(c.status.ready,status[i].ready);});
 assert.equal(legacy.parent,null);assert.equal(oldBench.parent,null);assert.ok(oldRows.every(r=>r.parts.every(o=>!o.parent)));
}
for(const model of [district,quarter,tower,streets])model.mapView(null);
globalThis.fetch=guarded;assert.equal(fetchCalls.length,0);
for(const [o,state]of beforeMap){assert.equal(o.parent,state.parent);assert.equal(o.visible,state.visible,o.name);assert.equal(o.castShadow,state.cast,o.name);}
console.log('Actual resident map LOD transitions preserve',cells.length,'cells,',beforeMap.size,'nodes, and all player/superseded scene state; 0 new asset requests.');

// Run the actual warmup orchestration with a recording renderer and Three
// cameras. These are program assertions, not real WebGL measurements.
const warmCode=src.slice(src.indexOf('async function preload(report){'),src.indexOf('const capLights=(()=>'));
function warmFixture(state,failAt){
 const camera=new T.PerspectiveCamera(65,1,.1,5000);camera.position.set(-33,2.4,60);camera.lookAt(-36,4,19);
 const cam=new T.PerspectiveCamera(42,1,1,14000),world=new T.Scene();
 const original=camera.quaternion.clone();
 const renderer={toneMapping:T.NoToneMapping,shadowMap:{autoUpdate:true,needsUpdate:true},extensions:{has:()=>false},
  getContext:()=>({isContextLost:()=>false}),getRenderTarget:()=>null,getScissorTest:()=>false,getScissor:v=>v,
  setRenderTarget(){},setScissor(){},setScissorTest(){},compile(){},initTexture(){},
  render(world,eye){
   assert.ok(window.__hkPreloading);state.draws++;
   if(state.draws===failAt)throw Error('simulated render failure');
   if(eye===camera)state.orientations.push(eye.quaternion.toArray())
  }
 };
 const deps={THREE:T,hkArrivalStatus74:state,renderer,camera,cam,scene:world,
  requestAnimationFrame:fn=>setTimeout(fn,0),hkGTA:{_glLost:false},hkModernBoot74:true,isSoftwareOrBasicGpu:false,
  capLights:()=>{},pose:()=>{},swapWater:()=>{},restoreWater:()=>{},fitSigns:()=>{},styleMinimap:()=>{},
  hkScanGround:()=>{},hkLitter:()=>{},hkCull:()=>{},syncStorefronts7:()=>{},prepareCityShaders:()=>{},
  graphicsConfig:{pipelineMode:'direct'},hkRuntime:{preload74:'assets-ready'},hkPack31:{ready:Promise.resolve(),errors:[],textures:[]},
  hkRefl:{tx:{}},grain28:null,preloadTextures74:()=>[],innerWidth:960,innerHeight:540};
 window.hkWardrobeReady=Promise.resolve(true);
 const run=Function(...Object.keys(deps),'let warm=0;'+warmCode+';return preload')(...Object.values(deps));
 return {camera,original,run:()=>run((p,m)=>state.reports.push([p,m]))};
}
const initial={phase:'assets',warmViews:0,draws:0,orientations:[],reports:[]};
const ok=warmFixture(initial,-1);
await ok.run();assert.equal(initial.phase,'ready');assert.equal(initial.warmViews,8);assert.equal(initial.draws,11);
assert.equal(window.__hkPreloading,false);assert.ok(ok.camera.quaternion.angleTo(ok.original)<1e-6);
const headings=new Set(initial.orientations.slice(-8).map(q=>q.map(t=>t.toFixed(6)).join(',')));
assert.equal(headings.size,8);
const bad={phase:'assets',warmViews:0,draws:0,orientations:[],reports:[]},failure=warmFixture(bad,5);
await assert.rejects(failure.run(),/simulated render failure/);
assert.notEqual(bad.phase,'ready');assert.equal(window.__hkPreloading,true);assert.equal(bad.warmViews,1);
assert.ok(failure.camera.quaternion.angleTo(failure.original)<1e-6);
console.log('Warm orchestration: 8 distinct camera headings, 11 requested draws; simulated draw failure kept Ready closed and restored camera');
