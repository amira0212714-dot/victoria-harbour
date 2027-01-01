// Run from v7.3/game: node ../tests/map-int08.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {mapGroundBounds,mapGroundFootprint,constrainMapView,createMapVisibility,mapDeckPolygons,createMapSeaGeometry,mapDepthRange} from '../game/light/map-view.mjs';
const {THREE:T}=Function(fs.readFileSync('assets/engine.js','utf8')+';return HKLIB')();
const src=fs.readFileSync(new URL('../game/light/game.js',import.meta.url),'utf8');
const realBounds=Function('return '+src.match(/const bounds=(\{minX:-1850,maxX:1930,minZ:-2190,maxZ:1550\})/)[1])();
const water=JSON.parse(src.match(/const waterRect=(\[-2100,-2200,4200,3750\])/)[1]);
const bounds=mapGroundBounds(realBounds,water);
const poly=k=>JSON.parse(src.match(new RegExp('const '+k+'=\\(\\(\\)=>\\{\\s*const d=(\\{.*?\\}), segs=','s'))[1]).poly;
const kow={d:{poly:poly('k3')}},isl={d:{poly:poly('i4')}};
const dx=1399-1009,dz=-793+817,l=Math.hypot(dx,dz);
isl.boom={x:1009,z:-817,a:1399,b:-793,u:dx/l,v:dz/l,w:4.8};
const banks=[{pier:{deck:[-47.2,0,22.4,38]}},{pier:{deck:[-573.2,-708,22.4,38]}}];
const hkSites5={byId:{47:{x:429,z:-859,w:50,d:17}}};

const cam=new T.PerspectiveCamera(42,1,1,14000);
function footprint(camera,b){
 for(const i of [-1,1])for(const j of [-1,1]){
  const v=new T.Vector3(i,j,.5).unproject(camera).sub(camera.position);
  assert.ok(v.y<0,'corner above horizon');
  v.multiplyScalar(-camera.position.y/v.y).add(camera.position);
  assert.ok(v.x>=b.minX-.001&&v.x<=b.maxX+.001&&v.z>=b.minZ-.001&&v.z<=b.maxZ+.001,JSON.stringify({v,b}));
 }
}
let cases=0;
for(const aspect of [.45,.5625,1,1.333,16/9,21/9,3.55,6])for(const pitch of [25,34,56,80,88])for(let yaw=0;yaw<Math.PI*2;yaw+=Math.PI/8)
for(const [x,z] of [[-33,54],[-562,-720],[-1850,-2190],[1930,1550],[-1850,1550],[1930,-2190]]){
 const st={x,z,d:1e5,yaw,pitch},limits=constrainMapView(st,bounds,aspect);
 assert.ok(st.d<=limits.max+1e-7&&st.d>=limits.min-1e-7);
 const c=st.d*Math.cos(st.pitch*Math.PI/180);
 cam.aspect=aspect;cam.updateProjectionMatrix();cam.position.set(st.x+Math.sin(st.yaw)*c,st.d*Math.sin(st.pitch*Math.PI/180),st.z+Math.cos(st.yaw)*c);cam.lookAt(st.x,0,st.z);cam.updateMatrixWorld(true);
 footprint(cam,bounds);cases++;
 // Each edge of the playable domain remains accessible by a bounded zoom-in.
 assert.equal(constrainMapView({...st,d:0},bounds,aspect).min,Math.min(300,limits.max));
}
console.log('Real Three camera corner rays inside authored map/water bounds at all zoom limits:',cases);
const scene=new T.Scene(),ground=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial());ground.userData.hkC={mask:1};ground.layers.mask=0;scene.add(ground);
const hidden=new T.Group();hidden.visible=false;scene.add(hidden);
const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());mesh.userData.hkC={mask:1};mesh.layers.mask=0;hidden.add(mesh);
const retired=mesh.clone();retired.layers.mask=0; // intentionally detached
const special=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());special.layers.mask=2;scene.add(special);
const lease=createMapVisibility(scene);lease.enter();assert.equal(lease.size,2);assert.equal(ground.layers.mask,1);assert.equal(mesh.layers.mask,1);assert.equal(hidden.visible,false);assert.equal(retired.layers.mask,0);assert.equal(special.layers.mask,2);
lease.enter();assert.equal(lease.size,2);lease.leave();assert.equal(ground.layers.mask,0);assert.equal(mesh.layers.mask,0);assert.equal(hidden.visible,false);assert.equal(lease.size,0);
console.log('Small 5m ground tile visible in aerial scope; retired/hidden/special nodes not activated; all masks restored');
// Exercise the actual M route and its wheel/pointer handlers with real cameras,
// a recording renderer, a deliberately minimal DOM, and frozen authored world.
class E{
 constructor(){this.style={};this.dataset={};this.listeners={};this.nodes=new Map();this.classList={contains:()=>false,add(){},remove(){}};this.offsetWidth=80;this.offsetHeight=20;}
 querySelector(k){if(!this.nodes.has(k))this.nodes.set(k,new E());return this.nodes.get(k);}
 appendChild(){ } addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
 showModal(){}close(){}getContext(){return {fillRect(){},createLinearGradient(){return {addColorStop(){}}}};}
 setAttribute(){}closest(){return null}focus(){}
 fire(k,a={}){for(const f of this.listeners[k]||[])f({target:this,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){},...a});}
}
let dlg;const window=new E(),document={head:new E(),body:new E(),createElement:t=>{const e=new E();if(t==='dialog')dlg=e;return e;},getElementById:()=>new E(),querySelector:()=>null,addEventListener:()=>{}};
window.__hkReady=true;let draws=0,latest,streams=0;
const renderer={toneMappingExposure:1,shadowMap:{autoUpdate:true,needsUpdate:true},getPixelRatio:()=>1,setPixelRatio(){},setRenderTarget(){},render(world,eye){assert.equal(world,scene);assert.equal(ground.layers.mask,1);assert.equal(ground.visible,true);assert.equal(this.shadowMap.autoUpdate,false);latest=eye.clone();draws++;}};
const camera=new T.PerspectiveCamera(65,16/9,.1,5000);camera.position.set(-33,2.4,60);camera.lookAt(-36,4,19);camera.updateMatrixWorld();
scene.fog=new T.FogExp2(0,.002);
const sea=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial());scene.add(sea);sea.renderOrder=9000;const geo=sea.geometry,material=sea.material;
const resident={mapView:()=>{streams++}};
const playerState={pos:new T.Vector3(-33,.75,54)};
const globals={THREE:T,mapGroundBounds,constrainMapView,createMapVisibility,mapDeckPolygons,createMapSeaGeometry,mapDepthRange,k3:kow,i4:isl,hkSites5,hkMap:{config:{bounds:realBounds,districts:[],labels:[]},waterRect:water,banks},hkLandmarks:[],scene,
 document,window,renderer,camera,innerWidth:1920,innerHeight:1080,playerState,globalUniforms:{uDaylight:{value:1}},waterMesh:sea,
 hkArcades:{update(){}},districts6:resident,quarter6:resident,tower6:resident,streets6:resident,syncModalPauseState(){},hkGTA:{paused:false},pendingRebindAction:false,
 clearHKGpsNavigation(){},setHKGpsDestination(){},toggleGTAPauseMenu(){},teleportToMapPoint(){}};
const start=src.indexOf('const hkSkyMap=(()=>{'),end=src.indexOf('function tick(now) {',start);
const api=Function(...Object.keys(globals),src.slice(start,end)+';return {hkSkyMap,el:document.body.nodes,dialog:window.__hkMap};')(...Object.values(globals));
// document.createElement's fake dialog is exposed through its captured listeners.
assert.ok(api.hkSkyMap);
window.fire('keydown',{code:'KeyM',repeat:false,target:{tagName:'BODY'}});
assert.equal(api.hkSkyMap.st.on,true);assert.notEqual(sea.geometry,geo);assert.equal(sea.renderOrder,-100);assert.equal(sea.material.depthWrite,true);assert.equal(sea.material.depthTest,true);assert.equal(ground.layers.mask,1);
let now=100;for(let i=0;i<60;i++)api.hkSkyMap.frame(now+=50);
assert.equal(api.hkSkyMap.st.t,2.4);assert.equal(draws,60);footprint(latest,bounds);
const before=streams;for(let i=0;i<5;i++)api.hkSkyMap.frame(now+=50);assert.equal(streams,before,'unchanged view should not revisit authored LODs');
const target=new E();window.fire('pointerdown',{pointerId:1,clientX:100,clientY:100,button:0,target});
window.fire('pointermove',{pointerId:1,clientX:1e6,clientY:1e6,target});api.hkSkyMap.frame(now+=50);footprint(latest,bounds);
window.fire('pointerup',{pointerId:1,clientX:1e6,clientY:1e6,target});
for(let i=0;i<8;i++)dlg.fire('wheel',{deltaY:5000});api.hkSkyMap.frame(now+=50);footprint(latest,bounds);
dlg.fire('click',{target:{dataset:{a:'me'}}});assert.ok(Math.abs(api.hkSkyMap.st.x-playerState.pos.x)<.001);assert.ok(Math.abs(api.hkSkyMap.st.z-playerState.pos.z)<.001);
dlg.fire('click',{target:{dataset:{a:'tilt'},textContent:''}});for(let i=0;i<10;i++)dlg.fire('wheel',{deltaY:5000});for(let i=0;i<60;i++)api.hkSkyMap.frame(now+=50);footprint(latest,bounds);
window.__hkMap.toggle(false);assert.equal(api.hkSkyMap.st.on,false);assert.equal(ground.layers.mask,0);assert.equal(sea.geometry,geo);assert.equal(sea.material,material);assert.equal(sea.renderOrder,9000);assert.equal(renderer.shadowMap.autoUpdate,true);assert.equal(renderer.shadowMap.needsUpdate,true);assert.equal(scene.fog.density,.002);assert.equal(renderer.toneMappingExposure,1);
console.log('Actual M/drag/maximum zoom/tilt/exit listeners and frame path tested; world masks, sun flags, fog, exposure and water restored.');
