// Runs the shipped registration, menu listeners, F/touch boarding, save and exit functions;
// fixture-controlled GLTF resolution, planar collision-free world and UI, not a GPU or handset test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ROAD_FLEET,ROAD_BY_KIND,createRoadFleet} from '../../light/road-fleet.mjs';
import {makeRoadCar,resetRoadCar} from './su7-road.mjs';
const game=readFileSync(new URL('../../light/game.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
const slice=(a,b,start=0)=>{const i=game.indexOf(a,start),j=game.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return game.slice(i,j);};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),noop=()=>{},next=()=>new Promise(r=>setImmediate(r));
class V {constructor(x=0,y=0,z=0){this.set(x,y,z)}set(x,y,z){Object.assign(this,{x,y,z});return this}copy(p){return this.set(p.x,p.y,p.z)}distanceTo(p){return Math.hypot(this.x-p.x,this.y-p.y,this.z-p.z)}}
class Box {constructor(){this.hidden=true;this.handlers={};this.style={};this.small={};this.classList={add:noop,remove:noop}} addEventListener(k,fn){this.handlers[k]=fn}setAttribute(k,v){this[k]=v}querySelector(){return this.small}fire(k){return this.handlers[k]?.({preventDefault:noop,stopPropagation:noop})}}
const pool=()=>{const calls=[],wait=new Map();return {calls,load(def){calls.push(def.kind);return new Promise((resolve,reject)=>wait.set(def.kind,{resolve,reject}));},
  finish(id,bad=false){const q=wait.get(id);assert.ok(q);const ok={position:new V(),rotation:{},visible:true,userData:{modelId:id,halfL:2.4,halfW:1.03,su7DriverLeft:true,sedanDoorFR:{}}};bad?q.reject(Error('test asset offline')):q.resolve(ok);}};};
const [su7,amg,gt,gt3,mission,phantom]=ROAD_FLEET;
const originalFleet=[su7,amg,gt].map(v=>v.kind);
function world(saved=null){
 const els=new Map(),loads=pool(),toasts=[],ticks=[];const document={getElementById(id){if(!els.has(id))els.set(id,new Box);return els.get(id);}};
 const hkGTA={cars:[],drivingCar:null,paused:true,dividendCooldowns:{},arcadeEnergy:[0,0]},playerState={mode:'outdoor',pos:new V(),radius:.38,ferryLocalPos:new V()};
 const camera={pitch:.2},added=[],window={};let cuts=0;
 const globs={ROAD_FLEET,ROAD_BY_KIND,createRoadFleet,makeRoadCar,resetRoadCar,createFleetModel:def=>loads.load(def),
 document,window,hkGTA,playerState,tpsCamera:camera,clamp,THREE:{Vector3:V},hkSetY:noop,hkRoadY:()=>.75,hkSafeCar:(car,x,z,yaw)=>({x,z,yaw}),
 hkTrafficGroup:{add:m=>added.push(m)},hkTube:{},hkMetroRide:()=>false,hkRememberOutdoor:noop,resolveWorldCollisions:noop,
 playerRig:{root:{}},cancelSimEventsByTag:noop,scheduleSimEvent:(d,f)=>ticks.push(f),animateHKVehicleParts:noop,
 toggleGTAPauseMenu:next=>{hkGTA.paused=next;},toggleFirstPersonView:()=>cuts++,showToast:s=>toasts.push(s),hkMap:{config:{collisionSplit:-175}},
 initialSaved:saved,hkKow:{restoreFar:2000},hkIsl:{restoreFar:-2000},WEATHER_PRESETS:{},GROUND_Y:.75,hkLastSafe:{},setInterval:()=>1,clearInterval:noop,
 console:{warn:noop},hkTubeBtn:null};
 const register=slice('    // One live car per stable id','    // =====',game.indexOf('    // One live car per stable id'));
 const bindings=slice("    document.getElementById('touchCarBtn')?.addEventListener", "    document.querySelectorAll('[data-hk-time]')");
 const key=slice("      if (e.code === 'KeyF' && !e.repeat)","      if (e.code === 'KeyR'",game.indexOf("    // 6) 完整鍵盤監聽"));
 const body="let cancelPendingFleetMenu=null,__activeTransitionLock=false,kinematicWalkTask=null,hkReady=false,hkResumeVehicleBoot=null,hkPendingResume=initialSaved;"+
   slice('    function resetSu7Integration','    function stepSu7Integration')+
   slice('    function hkBoardPath','    let __crossHarbourInProgress')+
   slice('    function hkProgressSnapshot','    function saveHKGameProgress()')+register+bindings+
   "return {roadFleet,su7FleetReady,hkResumeProgress,hkProgressSnapshot,toggleEnterExitHKVehicle,key:e=>{"+key+"}};";
 const api=Function(...Object.keys(globs),body)(...Object.values(globs));
 return {api,loads,els,toasts,ticks,hkGTA,playerState,added,document,cuts:()=>cuts,
   async boot(){await next();loads.finish(su7.kind);await api.su7FleetReady;api.hkResumeProgress();},
   menu(def){hkGTA.paused=true;const panel=document.getElementById('v32-garage');panel.hidden=false;return els.get(def.button).fire('click');}};
}
test('Shipped menu lazy loads only SU7 on boot, rejects stale clicks, keeps parked originals and source attribution',async()=>{
 assert.equal(html,readFileSync(new URL('../../light/index.html',import.meta.url),'utf8'));
 for(const def of ROAD_FLEET){assert.equal(html.split('id="'+def.button+'"').length,2);assert.ok(html.includes(def.short));}
 assert.ok(html.includes('Ddiaz Design')&&html.includes('CC BY-NC-SA 4.0'));
 const g=world();await g.boot();assert.deepEqual(g.loads.calls,[su7.kind]);
 await g.menu(su7);const prev=g.hkGTA.drivingCar;assert.equal(prev.kind,su7.kind);
 const p=g.menu(amg);await next();const q=g.menu(gt);await next();g.loads.finish(gt.kind);await q;
 assert.equal(g.hkGTA.drivingCar.kind,gt.kind);const active=g.hkGTA.drivingCar;
 g.loads.finish(amg.kind);await p;assert.equal(g.hkGTA.drivingCar,active);
 assert.equal(prev.axis,'parked');assert.ok(prev.mesh.visible);assert.deepEqual(new Set(g.hkGTA.cars.map(v=>v.kind)),new Set(originalFleet));
 await g.menu(gt);assert.equal(g.cuts(),1);await g.menu(amg);assert.equal(g.hkGTA.drivingCar.kind,amg.kind);
 assert.equal(g.added.length,3);assert.ok(g.added.every(m=>m.visible));
 const snap=g.api.hkProgressSnapshot();assert.equal(snap.cars.length,3);assert.deepEqual(snap.cars.filter(c=>c.driving).map(c=>c.kind),[amg.kind]);
});
test('Failed model download does not eject current car; retry works without refreshing, F and touch operate same real parked model',async()=>{
 const g=world();await g.boot();await g.menu(su7);
 const p=g.menu(amg);await next();g.loads.finish(amg.kind,true);await p;
 assert.equal(g.hkGTA.drivingCar.kind,su7.kind);assert.equal(g.els.get(amg.button).disabled,false);assert.match(g.els.get(amg.button).small.textContent,/重試/);
 const pending=g.menu(amg);await next();g.loads.finish(amg.kind);await pending;let car=g.hkGTA.drivingCar;
 assert.equal(car.kind,amg.kind);g.api.key({code:'KeyF',repeat:false});assert.equal(g.ticks.length,1);g.ticks.shift()();
 assert.equal(g.playerState.mode,'outdoor');assert.ok(g.playerState.pos.distanceTo(car.mesh.position)>1.6);
 g.els.get('touchCarBtn').fire('touchstart');assert.equal(g.hkGTA.drivingCar,car);
 g.els.get('touchCarBtn').fire('touchstart');g.ticks.shift()();g.api.key({code:'KeyF',repeat:false});
 assert.equal(g.hkGTA.drivingCar,car);assert.equal(g.added.length,2);assert.equal(g.loads.calls.filter(i=>i===amg.kind).length,2);
});
test('Kind-keyed saves survive inverse insertion order, postponed/failed downloads and explicit in-car resume',async()=>{
 const row=(def,x,driving=false)=>({kind:def.kind,index:0,x,z:71,yaw:.39,driving,durability:x,lights:false,flat:true});
 const orig={cars:[row(gt,64,true),row(amg,73),row(su7,82)]};
 const g=world(orig);await g.boot();await next();assert.deepEqual(g.loads.calls,[su7.kind,gt.kind]);
 const su=g.api.roadFleet.cars.get(su7.kind);assert.equal(su.mesh.position.x,82);
 g.loads.finish(gt.kind,true);await next();
 let snap=g.api.hkProgressSnapshot();assert.deepEqual(new Set(snap.cars.map(c=>c.kind)),new Set(originalFleet));
 assert.equal(snap.cars.find(c=>c.kind===gt.kind).driving,true);
 let p=g.menu(amg);await next();g.loads.finish(amg.kind);await p;
 assert.equal(g.hkGTA.drivingCar.mesh.position.x,73);assert.equal(g.hkGTA.drivingCar.durability,73);assert.equal(g.hkGTA.drivingCar.lightsOn,false);assert.equal(g.hkGTA.drivingCar._tiresBlown,true);
 snap=g.api.hkProgressSnapshot();assert.deepEqual(snap.cars.filter(c=>c.driving).map(c=>c.kind),[amg.kind]);
 p=g.menu(gt);await next();g.loads.finish(gt.kind);await p;assert.equal(g.hkGTA.drivingCar.mesh.position.x,64);
 const g2=world(orig);await g2.boot();await next();g2.loads.finish(gt.kind);await next();
 assert.equal(g2.hkGTA.drivingCar.kind,gt.kind);assert.equal(g2.hkGTA.drivingCar.durability,64);assert.ok(!g2.loads.calls.includes(amg.kind));
});


test('All six authored vehicles are independently lazy, retain pose and stable kind across a mixed order, with no stale teleport',async()=>{
 assert.equal(ROAD_FLEET.length,6);assert.equal(ROAD_BY_KIND.size,6);
 assert.equal(new Set(ROAD_FLEET.map(v=>v.asset)).size,6);
 assert.equal(new Set(ROAD_FLEET.map(v=>v.button)).size,6);
 assert.equal(new Set(ROAD_FLEET.map(v=>v.color)).size,6);
 assert.ok(game.includes("import('./gt3-presentation.mjs').then(module=>module.prepareGT3Model)"));
 assert.ok(game.includes("import('./missionx-presentation.mjs').then(module=>module.prepareMissionXModel)"));
 assert.ok(game.includes("import('./phantom-presentation.mjs').then(module=>module.preparePhantomModel)"));
 assert.ok(game.includes('def.strictParking?loadLocalCar(GLTFLoader,THREE,def.asset)'));
 // Root menu capture must NOT close the panel before the async target listener.
 assert.ok(game.includes("if(b.matches('#quickNavPaySprayBtn,#finaleBtn'))"));
 const g=world();await g.boot();assert.deepEqual(g.loads.calls,[su7.kind]);
 await g.menu(su7);
 const pendingGT3=g.menu(gt3);await next();const pendingMission=g.menu(mission);await next();
 assert.equal(g.els.get(gt3.button).disabled,true);assert.equal(g.hkGTA.paused,true);
 g.loads.finish(mission.kind);await pendingMission;assert.equal(g.hkGTA.drivingCar.kind,mission.kind);
 g.loads.finish(gt3.kind);await pendingGT3;assert.equal(g.hkGTA.drivingCar.kind,mission.kind);
 const order=[phantom,gt,amg,gt3];
 for(const [i,def]of order.entries()){
   const loaded=g.api.roadFleet.cars.get(def.kind),p=g.menu(def);await next();
   if(!loaded)g.loads.finish(def.kind);
   await p;const active=g.hkGTA.drivingCar;assert.equal(active.kind,def.kind);
   active.mesh.position.x=100+i*9;active.mesh.position.z=130;
 }
 assert.equal(g.added.length,6);assert.deepEqual(new Set(g.hkGTA.cars.map(v=>v.kind)),new Set(ROAD_FLEET.map(v=>v.kind)));
 const snapshot=g.api.hkProgressSnapshot();assert.equal(snapshot.cars.length,6);
 assert.deepEqual(snapshot.cars.filter(v=>v.driving).map(v=>v.kind),[gt3.kind]);
 const g2=world({...snapshot,pos:null});await g2.boot();await next();
 assert.deepEqual(g2.loads.calls,[su7.kind,gt3.kind]);g2.loads.finish(gt3.kind);await next();
 assert.equal(g2.hkGTA.drivingCar.kind,gt3.kind);assert.equal(g2.hkGTA.drivingCar.mesh.position.x,127);
 assert.equal(g2.api.hkProgressSnapshot().cars.length,6);
 const pick=g2.menu(phantom);await next();g2.loads.finish(phantom.kind);await pick;
 assert.equal(g2.hkGTA.drivingCar.mesh.position.x,100);
 assert.ok(!g2.loads.calls.includes(mission.kind));
});
test('A large new asset failure or cancelled intent does not switch away from current car; retry without refresh',async()=>{
 const g=world();await g.boot();await g.menu(su7);
 const p=g.menu(phantom);await next();g.loads.finish(phantom.kind,true);await p;
 assert.equal(g.hkGTA.drivingCar.kind,su7.kind);assert.equal(g.els.get(phantom.button).disabled,false);
 assert.match(g.els.get(phantom.button).small.textContent,/重試/);
 const retry=g.menu(phantom);await next();
 g.api.roadFleet.begin();g.loads.finish(phantom.kind);await retry;
 assert.equal(g.hkGTA.drivingCar.kind,su7.kind);
 await g.menu(phantom);assert.equal(g.hkGTA.drivingCar.kind,phantom.kind);
 assert.equal(g.loads.calls.filter(v=>v===phantom.kind).length,2);
});

test('Real safe parking routine rejects overlapped parked cars/obstacles instead of spawning a new authored car inside them',()=>{
 const fn=slice('    function hkSafeCar','    function hkRememberOutdoor');
 const make=(blocked=false)=>{
  const parked={kind:su7.kind,mesh:{position:{x:0,z:0}},yaw:0,_su7Integration:{state:{profile:{gears:[1]}}},halfL:2.7,halfW:1.08};
  const hkGTA={cars:[parked]};
  const bank4=()=>({road:()=>true,near:(x,z)=>({x,z,s:{u:0,v:1}})});
  const hkKowFree=(x,z,r,h)=>!blocked&&Math.abs(x)<80&&Math.abs(z)<85;
  return Function('hkKowFree','bank4','hkGTA','clamp',fn+'return hkSafeCar;')(hkKowFree,bank4,hkGTA,clamp);
 };
 const c={kind:phantom.kind,halfL:2.991,halfW:1.08,_su7Integration:{state:{profile:{gears:[1]}}}};
 const f=make()(c,0,0,0,true,true);assert.ok(Math.hypot(f.x,f.z)>5,'large car must clear existing footprint');
 assert.throws(()=>make(true)(c,0,0,0,true,true),/No clear vehicle position/);
});
