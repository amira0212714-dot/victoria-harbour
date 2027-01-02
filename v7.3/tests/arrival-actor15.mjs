// Actual 66-bone production rig, authored CC0 clips, and actual skinning
// evaluation in Three r162. Canvas image decode is stubbed; no GPU claim.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {T as THREE,GLTFLoader} from './engine.mjs';
const s=fs.readFileSync('light/game.js','utf8');
const piece=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));
const prog=piece('    const HKSkinnedCharacterSystem = (() => {','    function createStreetwearCharacter(');
const window={addEventListener(){}},camera=new THREE.PerspectiveCamera(50,1,.3,6000);
camera.position.set(-33,2.5,57);
const d={THREE,GLTFLoader,window,camera,Image:class {},portraitMode:false,
 SHARED_CHAR_SHADOW_SOFT_MAT:new THREE.MeshBasicMaterial(),SHARED_CHAR_SHADOW_CORE_MAT:new THREE.MeshBasicMaterial()};
const sys=Function(...Object.keys(d),prog+';return HKSkinnedCharacterSystem')(...Object.values(d));
const rig=sys.createCharacter({isPlayer:true,jacket:0x1a273b,hoodie:0x2c3a52,stripe:0xffa62b,tee:0xf4f7fb,pants:0x161a22,hasGlasses:true});
const playerState={pos:new THREE.Vector3(-33,.781,54),yaw:.09,speed:0,isSprinting:false,airBlend:0,animPhase:0,sitBlend:0,accelTilt:0,turnVel:0,crouchBlend:0,grounded:true,mode:'outdoor'};
const helper=piece('    function primeArrivalActor15(','    const npcList = []');
const env={playerRig:rig,playerState,THREE,hkSlopeEnd:-350,hkRoadY:()=>.781,clamp:THREE.MathUtils.clamp,window,animateCharacterRig:sys.animateRig};
const prime=Function(...Object.keys(env),helper+';return primeArrivalActor15')(...Object.values(env));
const metrics=()=>{
 rig.root.updateMatrixWorld(true);rig.skeleton.update();
 const b=new THREE.Box3(),q=new THREE.Vector3();
 for(const m of [rig.bodyMesh,rig.headMesh])for(let i=0;i<m.geometry.attributes.position.count;i++){
   m.getVertexPosition(i,q);q.applyMatrix4(m.matrixWorld).sub(rig.root.position);assert(q.toArray().every(Number.isFinite));b.expandByPoint(q);
 }
 const bone=i=>rig.bones[i].getWorldPosition(new THREE.Vector3()).sub(rig.root.position);
 return {width:b.max.x-b.min.x,height:b.max.y-b.min.y,sole:b.min.y,hands:[bone(8),bone(32)],pelvis:bone(1),head:bone(54),ankles:[bone(58),bone(63)]};
};
rig.root.position.copy(playerState.pos);rig.root.rotation.y=playerState.yaw+Math.PI;
const rest=metrics(),before=JSON.stringify(playerState);
prime(0);const idle=metrics();assert.equal(before,JSON.stringify(playerState));assert.equal(window.__hkEntrancePose15.bones,66);assert(window.__hkEntrancePose15.finite);
assert(rest.width>1.8&&idle.width<.8);assert(rest.hands.every(v=>v.y>1.4)&&idle.hands.every(v=>v.y>.7&&v.y<1.05));assert(Math.abs(idle.sole)<.01);
assert(idle.height>1.7&&idle.height<1.9);
sys.animateRig(rig,0,false,0,0,1/60,1/60,0,0,0,playerState);const next=metrics();
const displacement=Math.max(...[...idle.hands,...idle.ankles,idle.head,idle.pelvis].map((v,i)=>v.distanceTo([...next.hands,...next.ankles,next.head,next.pelvis][i])));
assert(displacement<.005);assert.equal(before,JSON.stringify(playerState));
// Explicitly restored vehicle visibility must not be forced to standing on the road.
playerState.pos.set(35,.81,-1200);playerState.yaw=1.2;playerState.mode='driving_car';playerState.sitBlend=1;rig.root.visible=false;
prime(0);assert(!rig.root.visible);assert.equal(rig.blendSit,1);assert(rig.root.position.equals(playerState.pos));assert.equal(rig.gait35.x,35);assert.equal(rig.gait35.z,-1200);assert(window.__hkEntrancePose15.finite);
// Representative visible NPCs must receive an authored idle without any
// changes to their authoritative positions, scheduler, yaw or gait phase.
const npcList=['male','female','elderly'].map((arch,i)=>{
 const rig=sys.createCharacter({archetype:arch,_variantSeed:i});
 const pos=new THREE.Vector3(-33+i*3,.781,54);
 return {rig,pos,yaw:i*.25,phase:i*.5,state:'walk',timer:4,walkSpeed:1.5};
});
const hidden=sys.createCharacter({archetype:'male'});hidden.root.visible=false;
npcList.push({rig:hidden,pos:new THREE.Vector3(),yaw:0,phase:0,timer:2});
const key=n=>JSON.stringify({pos:n.pos,yaw:n.yaw,phase:n.phase,state:n.state,timer:n.timer,walkSpeed:n.walkSpeed});
const keys=npcList.map(key),beforeBones=npcList.map(n=>n.rig.bones.map(b=>b.quaternion.clone()));
const depsCrowd={npcList,window,GROUND_Y:.75,hkRoadY:()=>.781,animateCharacterRig:sys.animateRig};
const primeCrowd=Function(...Object.keys(depsCrowd),piece('    function primeArrivalCrowd15(','    const npcList = []')+';return primeArrivalCrowd15')(...Object.values(depsCrowd));
primeCrowd(0);assert.equal(window.__hkEntrancePose15.crowdSampled,3);
for(let i=0;i<npcList.length;i++){
 const n=npcList[i];assert.equal(key(n),keys[i]);
 const changed=n.rig.bones.some((b,j)=>b.quaternion.angleTo(beforeBones[i][j])>.01);
 assert.equal(changed,i<3);
 if(i<3){
  const handL=n.rig.bones[8].getWorldPosition(new THREE.Vector3()),handR=n.rig.bones[32].getWorldPosition(new THREE.Vector3());
  assert(handL.distanceTo(handR)<1.1);assert(n.rig.root.position.equals(n.pos));assert(n.rig.root.visible);
 }
}
// Exercise the unchanged automatic show director with the actual new initial
// state, night/day; it must stay silent until the user explicitly enables it.
const stateCode=piece('    const state = {','    const hkNotices=[];');
const directorCode=piece('    let autoSingleTimer =','    // 11. [v46');
assert(!s.includes('scheduleTask(0.18, () => {')&&!s.includes('scheduleTask(0.72, () => {'));
const launches=[],mines=[],ui={classList:{toggle(){ }},setAttribute(){}},autoTag={};
const deps={globalUniforms:{uDaylight:{value:0},uTime:{value:0}},PYRO_SHOW_THEMES:[{tempo:1}],currentShowThemeIdx:0,
 rand:(a,b)=>(a+b)/2,randInt:(a,b)=>a,pick:a=>a[0],barges:Array.from({length:8},(_,i)=>({x:i*30,z:-250})),
 launchShellFromBarge:(...a)=>launches.push(a),fireHarbourMine:(...a)=>mines.push(a),scheduledEvents:[],autoSwitch:ui,autoTag,showToast(){}};
const director=Function(...Object.keys(deps),stateCode+directorCode+
 piece('    function setAutoMode(enabled, notify)','    // The normal HUD')+
 ';return {state,updateAutoShowDirector,setAutoMode}')(...Object.values(deps));
assert(!director.state.autoPlay);for(let i=0;i<1800;i++)director.updateAutoShowDirector(1/60,i/60);assert.equal(launches.length+mines.length,0);
director.setAutoMode(true,false);for(let i=0;i<120;i++)director.updateAutoShowDirector(1/60,30+i/60);assert(launches.length>0);
director.setAutoMode(false,false);const count=launches.length+mines.length;for(let i=0;i<180;i++)director.updateAutoShowDirector(1/60,32+i/60);assert.equal(launches.length+mines.length,count);
console.log({restSpanCm:Math.round(rest.width*100),idleSpanCm:Math.round(idle.width*100),idleShoeClearanceMm:+(idle.sole*1000).toFixed(2),
 largestFirstStepBoneChangeMm:+(displacement*1000).toFixed(3),silentStartupSeconds:30,explicitShowEmissions:count,vehicleHidden:true,visibleCrowdSampled:window.__hkEntrancePose15.crowdSampled});
