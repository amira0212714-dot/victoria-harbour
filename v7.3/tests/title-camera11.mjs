// From v7.3/game: node ../tests/title-camera11.mjs
// Execute the released admission controller, player-camera solver, and collider
// clipping function on r162. Canvas/context and world-light entry points here
// are spies: this suite tests ownership/geometry, NOT full-city GPU output.
import fs from 'node:fs';import assert from 'node:assert/strict';import {T as THREE} from './engine.mjs';
import {arrivalNear14} from '../game/light/map-view.mjs';
const src=fs.readFileSync('light/game.js','utf8');
const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,a);return src.slice(i,j)};
const engine=cut('const title11=(()=>','function tick(now)');
const solver=cut('function solvePlayerCamera11(dt,timeSec)','    // [v61-0 次世代頂部極簡方位羅盤條');
const clip=cut('function clipCameraRayAgainstBuildings(', 'return {x:px+dx*stop,y:py+dy*stop,z:pz+dz*stop,blocked:stop<1};')+'return {x:px+dx*stop,y:py+dy*stop,z:pz+dz*stop,blocked:stop<1};}';
const tsp=cut('const tpsCamera = {','    const hkZoomByMode=');
let checked=0;const range=(a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps,`expected ${a}≈${b}`);
const firstPos=new THREE.Vector3(-33,.781,54);
function setup({reduced=false,mobile=false,snapshotOK=true,box=false,params='',tps=true,driving=false,saved=false,requested=true,warmVisit=false}={}){
 const vals={},events=[],camera=new THREE.PerspectiveCamera(52,16/9,.8,6400),window={__hkReady:false,__vhTitleEnterRequested:requested,__hkArrivalTimings12:{stamps:{}},
  __vhTitleCameraVisible:()=>events.push('visible'),__vhTitleSceneReady:()=>events.push('ready'),
  __vhTitleEntered:()=>events.push('entered'),__notifyCameraTeleportCut:()=>events.push('cut')};
 const snapshot={width:1920,height:1080,parentNode:{appendChild:()=>events.push('copy-in')}};
 const document={hidden:false,getElementById:()=>({classList:{add:k=>events.push(k)}}),
  createElement:()=>({style:{},setAttribute(){},getContext:()=>snapshotOK?{drawImage:()=>events.push('drawImage')}:null,remove:()=>events.push('copy-out'),animate:()=>({cancel(){}})})};
 const eye=saved?new THREE.Vector3(93,3.2,588):firstPos.clone(),playerState={pos:eye,mode:driving?'driving_car':'outdoor',yaw:.09,sitBlend:0,crouchBlend:0,slideBlend:0,aimBlend:0,airBlend:0,speed:0,turnVel:0,animPhase:0,dodgeBlend:0};
 const hkGTA={drivingCar:driving?{kind:'su7',mesh:new THREE.Group(),yaw:.8,curSpd:0,steerAngle:0}:null};
 const boxes=box?[{minX:eye.x+6,maxX:eye.x+42,minY:0,maxY:150,minZ:eye.z,maxZ:eye.z+99}]:[];
 Object.assign(vals,{boot13:{pbr:{disk:warmVisit?89:0,generated:warmVisit?0:1,repaired:0}},THREE,window,document,playerState,hkGTA,matchMedia:()=>({matches:reduced}),p1Params:new URLSearchParams(params),renderer:{domElement:snapshot},
   hkMap:{config:{collisionSplit:-175},isLand:()=>saved},k3:{edge:()=>({dist:370})},i4:{edge:()=>({dist:380})},arrivalNear14,queryNearbyColliders:()=>boxes,GROUND_Y:.75,hkOpening:{x:eye.x,z:eye.z},clamp:THREE.MathUtils.clamp,
   camera,playerRig:{root:new THREE.Group(),neck:new THREE.Group()},hkTube:{car:false},hkModeKey:()=>driving?'car:su7':'outdoor',hkModeZoom:(k,d)=>d,hkZoomByMode:new Map(),
   cameraFeedbackCfg:{bobIntensity:1,fovIntensity:1},hkSwim:{active:()=>false},hkAvatarApplyVisibility(){},isDraggingLook:false,
   hkSeatEye:()=>({x:eye.x+.1,y:eye.y+1.08,z:eye.z+.35}), __simClockSec:0,
   primeArrivalActor15:()=>events.push('prime-actor'),primeArrivalCrowd15:()=>events.push('prime-crowd'),
   updateHKWorldSystems:(dt,t,lightOnly)=>{assert.equal(dt,0);assert.equal(t,0);assert.equal(lightOnly,true);events.push('seed-light')},
   hkTemporal:{reset:()=>events.push('taa-reset')},hkCadence:{reset(){}},hkCull(){},graphicsConfig:{preset:'high'},
   IS_MOBILE_HW:mobile,isSoftwareOrBasicGpu:false,globalUniforms:{uTime:{value:9}}});
 const factory=Function(...Object.keys(vals),'let hkCutPending=true,cameraMicroShake=0;'+tsp+'tpsCamera.yaw=playerState.yaw;tpsCamera.firstPerson='+(!tps)+';'+clip+solver+
  'solvePlayerCamera11(0,0);const expected={p:camera.position.clone(),q:camera.quaternion.clone(),n:camera.near,f:camera.fov};hkCutPending=true;'+engine+';return {c:title11,expected}');
 return {...factory(...Object.values(vals)),...vals,events,boxes};
}
let caseCt=0;
for(const mobile of [false,true])for(const reduced of [false,true])for(const hiddenPause of [false,true])for(const snapshotOK of [false,true])for(const mode of [0,1,2]){
 const f=setup({reduced,mobile,snapshotOK,box:mode===0,driving:mode===2,tps:mode!==2,saved:mode!==0,params:mode===2?'resume=1':'v=1234'}),{c,camera,events,window:w,expected}=f;
 assert(c);if(hiddenPause){f.document.hidden=true;assert.equal(c.due(0),false);f.document.hidden=false;}
 c.pose(100);const high=camera.position.clone();
 assert(high.y-expected.p.y>50);if(mode===0){assert(high.y-expected.p.y>=300);assert(expected.p.z-high.z>=350);assert(camera.near>8);}else assert(Math.abs(camera.near-.52)<1e-8);
 assert.equal(w.__hkReady,false);assert.equal(events.filter(x=>x==='seed-light').length,1);
 c.presented();range(camera.position.distanceTo(expected.p),0);range(1-Math.abs(camera.quaternion.dot(expected.q)),0);
 range(camera.near,expected.n);range(camera.fov,expected.f);assert.equal(w.__hkReady,false);assert.equal(c.visible,snapshotOK);
 if(snapshotOK){assert.deepEqual(events.filter(x=>['drawImage','copy-in','visible'].includes(x)),['drawImage','copy-in','visible']);assert(c.still)}
 // Simulate original warm sweep rotating the restored player camera (including an actual offscreen hold).
 const q=camera.quaternion.clone();for(let i=0;i<8;i++){camera.quaternion.copy(q);camera.rotateY(i*Math.PI/4);assert.equal(w.__hkReady,false);assert.equal(c.visible,snapshotOK)}
 camera.quaternion.copy(q);c.warmedDone();c.warmedDone();assert.equal(events.filter(x=>x==='ready').length,1);assert(!c.entered);assert.equal(w.__hkReady,false);
 let now=10000;c.pose(now);c.presented();if(snapshotOK)assert.equal(events.filter(x=>x==='copy-out').length,1);
 let before=Infinity;for(let i=0;i<400&&!c.entered;i++){now+=16.7;assert(c.due(now));c.pose(now);
  const d=camera.position.distanceTo(expected.p);assert(d<=before+1e-10);before=d;
  for(const b of f.boxes)assert(!(camera.position.x>b.minX-.399&&camera.position.x<b.maxX+.399&&camera.position.y<b.maxY+.399&&camera.position.z>b.minZ-.399&&camera.position.z<b.maxZ+.399));
  assert.equal(w.__hkReady,false);c.presented();checked++;
 }
 assert(c.entered);assert.equal(w.__hkArrivalTimings12.status,'playing');
 assert(w.__hkArrivalTimings12.stamps.entered>=w.__hkArrivalTimings12.stamps.approach);
 if(reduced)assert.equal(w.__vhEntrance11.flightDurationMs,0);
 else if(mode===0)assert.equal(w.__vhEntrance11.flightDurationMs,6200);assert.equal(w.__hkReady,true);assert.equal(w.__vhEntrance11.entryFrames,1);
 assert.equal(f.globalUniforms.uTime.value,9);range(camera.position.distanceTo(expected.p),0);range(1-Math.abs(camera.quaternion.dot(expected.q)),0);
 range(camera.near,expected.n);range(camera.fov,expected.f);
 assert.deepEqual(events.filter(x=>x==='entered'),['entered']);assert.equal(events.filter(x=>x==='visible').length,1);caseCt++;
}
// A verified first aerial frame is required for BOTH warm and cold arrivals.
// A 75s first-frame stall and a later 10s pause must not skip the rail.
for(const warmVisit of [false,true]){
 const f=setup({warmVisit}),c15=f.c;
 c15.prepareForWarm();assert(!f.window.__hkReady);assert.equal(c15.visible,false);
 range(f.camera.position.distanceTo(f.expected.p),0);
 c15.warmedDone();c15.pose(1200);assert(!c15.finishing);assert(!c15.entered);
 assert.equal(f.window.__vhEntrance11.flightDurationMs,6200);
 const high=f.camera.position.clone();assert(high.y>f.expected.p.y+50);assert.equal(c15.flightStart,null);
 c15.pose(76200);range(f.camera.position.distanceTo(high),0);assert.equal(c15.flightStart,null);
 c15.presented();assert(c15.visible);assert(!c15.entered);
 let now=76217;c15.pose(now);range(f.camera.position.distanceTo(high),0);
 now+=10000;c15.pose(now);assert(f.camera.position.distanceTo(high)<5);assert(!c15.finishing);
 for(let i=0;i<400&&!c15.entered;i++){now+=16.7;c15.pose(now);assert(!f.window.__hkReady);c15.presented();}
 assert(c15.entered);range(f.camera.position.distanceTo(f.expected.p),0);
 assert.equal(f.window.__vhEntrance11.preloadPasses,1);assert(!f.events.includes('copy-in'));
 assert.equal(f.events.filter(v=>v==='prime-actor').length,2);assert.equal(f.events.filter(v=>v==='prime-crowd').length,1);
}
assert.equal(setup({requested:false}).c,null);
for(const key of ['view','inspect','test','before','check'])assert.equal(setup({params:key+'=1'}).c,null);
const tick=cut('function tick(now)','// 14. 點擊海面');
for(const line of ['if(window.__hkBootFailed)return;','if(window.__hkPreloading){prevTime=now;hkCadence.reset();hkFrameMeter.gap();return;}','showingTitle11?0:advanceHKFrame(rawDt)',
 'if(!showingTitle11){\n      p1Street?.update','hkSkyMap.preload(window.__hkBootProgress).then(done,err=>{','if(showingTitle11){showBootFailure74(tickErr);return;}'])
 assert(tick.includes(line),line);
assert(tick.indexOf('if(window.__hkBootFailed)return;')<tick.indexOf('requestAnimationFrame(tick)'));
assert(tick.indexOf('composer.render()')<tick.indexOf('title11.presented()'));
assert(src.includes('if(!titleLightOnly){')&&src.includes('if(titleLightOnly)return;')&&src.includes('if(!check6&&!titleLightOnly)hkGTA.clockMin'));
assert(src.includes('if(!hkReady || !window.__hkReady || check6'));
console.log({cases:caseCt,checkedApproachFrames:checked,diagnosticBypasses:5,duplicateEntryCallbacks:0,unrequestedEntries:0});
