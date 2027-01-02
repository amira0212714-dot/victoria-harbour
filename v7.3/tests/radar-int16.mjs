// INT16: exact production plane + real Canvas2D stress test. No browser/GPU FPS claim.
// Optional --baseline=/tmp/radar-int15.mjs for CPU draw-submission comparison.
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {RADAR_W as W,RADAR_H as H,bakeAtlas,createRadar,fitRadar} from '../game/light/harbour-radar.mjs';
const require=createRequire(import.meta.url),{createCanvas}=require('@napi-rs/canvas');
const src=fs.readFileSync(new URL('../game/light/game.js',import.meta.url),'utf8');
const {THREE:T}=Function(fs.readFileSync(new URL('../game/assets/engine.js',import.meta.url),'utf8')+';return HKLIB')();
const start=src.indexOf('const k3barriers=[];'),end=src.indexOf('    window.__kowRoadRows=');assert(start>0&&end>start);
const chart=Function('THREE',src.slice(start,end)+`return {bounds:hkMap.config.bounds,shores:[k3.d.poly,i4.d.poly],roads:[...k3.d.roads,...i4.d.roads],parks:hkMap.config.mapParks,towers:[...k3.d.towers,...i4.d.towers.map(([x,z,w,d,h])=>[x,z-420,w,d,h])],decks:[...hkMap.banks.map(b=>b.pier.deck),[hkSites5.byId[47].x-hkSites5.byId[47].w/2,hkSites5.byId[47].z-hkSites5.byId[47].d/2,hkSites5.byId[47].w,hkSites5.byId[47].d]],sites:hkSites5.sites,boats:hkSites5.boats,stops:hkMap.config.metro,tram:hkMap.config.tramStops.map(x=>[x,hkIsl.roads.tramZ]),boom:i4.boom};`)(T);
const b=chart.bounds,atlas=bakeAtlas(createCanvas,chart);
assert.match(src,/if\(!showingTitle11&&window\.__hkReady\)renderGTAMinimap\(\);/);
assert.doesNotMatch(src,/frameParity % 3 === 1[^]*?renderGTAMinimap\(\);/);
const setup=(factory=createRadar,recording=false)=>{
 const make=(w,h)=>{if(!recording)return createCanvas(w,h);const canvas={width:w,height:h};const g=new Proxy({canvas,createLinearGradient:()=>({addColorStop(){}})},{get(t,k){return t[k]??(()=>{});}});canvas.getContext=()=>g;return canvas;};
 let blits=0,clears=0,transforms=0;
 const plane=make(1,1);plane.style={setProperty(k,v){this[k]=v;},set transform(t){this._t=t;transforms++;},get transform(){return this._t;}};
 const overlay=make(768,428).getContext('2d');
 const clear=overlay.clearRect.bind(overlay);overlay.clearRect=(...a)=>{clears++;return clear(...a);};
 const engine=factory(make,plane);
 return {plane,overlay,engine,garage:()=>{blits++;},counts:()=>({blits,clears,transforms})};
};
const bench=setup(createRadar,true),positions=[[-33,54],[254,212],[-496,-1270],[b.minX,b.minZ],[b.minX,b.maxZ],[b.maxX,b.minZ],[b.maxX,b.maxZ]];
let rays=0,guardChecks=0,frames=0,flat=0,maxPixels=0,maxError=0;
for(const [x,z]of positions)for(const drive of [false,true])for(const speed of drive?[0,18,45,70]:[0])for(let i=0;i<72;i++){
 const heading=i*Math.PI/36,cssWidth=[115,163.8,404.2][i%3],player={x,z};
 const out=bench.engine.frame(bench.overlay,atlas,b,{player,gps:null,drive,speed,heading,vehicleYaw:heading,cssWidth,markers:[],drawGarage:bench.garage});
 const {view:v,planePatch:t}=out,m=new T.Matrix4().fromArray(bench.plane.style.transform.slice(9,-1).split(',').map(Number));
 assert(t&&t.sx>0&&t.sz>0);
 maxPixels=Math.max(maxPixels,bench.plane.width*bench.plane.height);frames++;if(v.flat)flat++;
 for(const u of [0,bench.plane.width])for(const w of [0,bench.plane.height]){
  const p=new T.Vector4(u,w,0,1).applyMatrix4(m);assert(p.w>=.099999,JSON.stringify({p,player,drive,speed,heading,t}));guardChecks++;
 }
 for(const sy of [0,H*.25,H*.5,H*.75,H])for(const sx of [0,W*.25,W*.5,W*.75,W]){
  const f=v.flat?v.cy-sy:(v.cy-sy)/(.83-.00165*(v.cy-sy)),u=(sx-W*.5)*(1+(v.flat?0:.00165)*f);
  const wx=v.cx+(v.fx*f+v.rx*u)/v.scale,wz=v.cz+(v.fz*f+v.rz*u)/v.scale;
  assert(wx>=t.x0-1e-6&&wx<=t.x1+1e-6&&wz>=t.z0-1e-6&&wz<=t.z1+1e-6,`missing tile coverage ${wx},${wz} ${JSON.stringify(t)}`);
  const p=new T.Vector4((wx-t.x0)*t.sx,(wz-t.z0)*t.sz,0,1).applyMatrix4(m);
  const err=Math.max(Math.abs(p.x/p.w-sx*cssWidth/W),Math.abs(p.y/p.w-sy*cssWidth/W));maxError=Math.max(maxError,err);assert(err<1e-7);rays++;
 }
}
// Motion across normal street, accelerating turns, 360 degrees in place,
// and a real active GPS branch. No extra WebGL draw or server requests.
const nav={active:true,curWpIdx:0,waypoints:[{x:0,z:100},{x:100,z:100},{x:100,z:200},{x:190,z:200}]};
const samples=(scenario,n=720)=>Array.from({length:n},(_,i)=>{
 const t=i/60,drive=scenario!=='walk'&&scenario!=='turn',heading=scenario==='walk'?0:scenario==='turn'?t*Math.PI/6:Math.sin(t*.59)*1.3;
 return {player:{x:scenario==='turn'?-33:-33+t*(drive?18:2.1),z:54+Math.sin(t*.8)*(drive?22:0)},drive,speed:drive?20+Math.sin(t*.6)*10:0,heading,vehicleYaw:heading,gps:scenario==='gps'?nav:null,cssWidth:404,markers:[{type:'ferry',x:-70+t,z:-220,yaw:.1}],};
});
const baseArg=process.argv.find(x=>x.startsWith('--baseline='));
const oldFactory=baseArg?(await import(pathToFileURL(baseArg.slice(11)))).createRadar:null;
function run(factory,states,interval,recording=true){
 const test=setup(factory,recording),before=performance.now();
 for(let i=0;i<states.length;i++)if(i%interval===0)test.engine.frame(test.overlay,atlas,b,{...states[i],drawGarage:test.garage});
 return {ms:+(performance.now()-before).toFixed(2),updates:Math.ceil(states.length/interval),...test.counts()};
}
const scenarios={};
for(const scenario of ['walk','turn','drive','gps']){
 const states=samples(scenario);
 const result=run(createRadar,states,1);
 assert(result.updates===720&&result.blits<80,JSON.stringify({scenario,result}));
 assert(result.transforms>1);
 if(scenario==='walk')assert(result.clears<10,JSON.stringify(result));
 scenarios[scenario]={new:result,old:oldFactory?run(oldFactory,states,3):undefined};
}
// NAPI snapshots this 3138×3105 canvas on large repeated blits. Keep
// the real software-raster comparison short; the exhaustive moving test
// above records actual production drawing operations, not raster throughput.
const raster={};
for(const scenario of ['walk','gps']){
 const states=samples(scenario,12);
 raster[scenario]={new:run(createRadar,states,1,false),old:oldFactory?run(oldFactory,states,3,false):undefined};
}
const cache=setup(createRadar,true),stationary={player:{x:-33,z:54},drive:false,speed:0,heading:0,cssWidth:404,markers:[],drawGarage:cache.garage};
cache.engine.frame(cache.overlay,atlas,b,stationary);cache.engine.frame(cache.overlay,atlas,b,stationary);assert.deepEqual(cache.counts(),{blits:1,clears:1,transforms:1});
cache.engine.frame(cache.overlay,atlas,b,{...stationary,gps:nav});
cache.engine.frame(cache.overlay,atlas,b,stationary);
assert.equal(cache.counts().clears,3);
const nextAtlas={};
cache.engine.frame(cache.overlay,nextAtlas,b,stationary);assert.equal(cache.counts().blits,2);
let variantCalls=0;const variant=()=>variantCalls++;
cache.engine.frame(cache.overlay,nextAtlas,b,{...stationary,drawGarage:variant});assert.equal(variantCalls,1);
cache.engine.frame(cache.overlay,nextAtlas,b,{...stationary,drawGarage:variant});assert.equal(variantCalls,1);
cache.engine.frame(cache.overlay,nextAtlas,b,{...stationary,drawGarage:null});assert.equal(variantCalls,1);
cache.engine.frame(cache.overlay,nextAtlas,b,{...stationary,drawGarage:variant});assert.equal(variantCalls,2);
const moving=setup(createRadar,true);
const markerState={...stationary,drawGarage:moving.garage,markers:[{type:'ferry',x:-33,z:45,yaw:0}]};
for(let i=0;i<120;i++)moving.engine.frame(moving.overlay,atlas,b,{...markerState,markers:[{...markerState.markers[0],x:-33+i*.1,yaw:i*.01}]});
assert.equal(moving.counts().clears,120);assert.equal(moving.counts().blits,1);
moving.engine.frame(moving.overlay,atlas,b,{...markerState,markers:[]});assert.equal(moving.counts().clears,121);
moving.engine.frame(moving.overlay,atlas,b,{...markerState,markers:[]});assert.equal(moving.counts().clears,121);
console.log(JSON.stringify({frames,rays,guardChecks,flat,maxPixels,maxError,scenarios,raster,atlasInvalidation:cache.counts(),garageVariantCalls:variantCalls,visibleMarkerAnimation:moving.counts(),unit:'scenarios use recording Canvas2D; raster uses real NAPI Canvas2D CPU; excludes browser compositor/GPU/frame pacing'},null,2));
