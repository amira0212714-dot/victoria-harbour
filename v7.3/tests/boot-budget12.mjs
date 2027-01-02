// From v7.3/game: node ../tests/boot-budget12.mjs [optional path to older game.js].
// Runs the actual preload function twice (new, optionally old) with a recording GPU.
// Counts calls, checks ordering, and simulates one expensive upload. No FPS claims.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {T as THREE} from './engine.mjs';
async function measure(file,failFence=false,reset=false){
 const src=fs.readFileSync(file,'utf8');
 const warm=src.slice(src.indexOf('async function preload(report){'),src.indexOf('const capLights=(()=>'));
 let now=0,rafs=0,fences=0,waits=0,flushes=0,deletes=0,compiles=0,uploads=0,draws=[],yieldsAt=[];
 const gl={SYNC_GPU_COMMANDS_COMPLETE:1,TIMEOUT_EXPIRED:2,WAIT_FAILED:3,ALREADY_SIGNALED:4,
  isContextLost:()=>false,fenceSync(){return{id:++fences,waited:false}},flush(){flushes++},deleteSync(){deletes++},
  clientWaitSync(f){waits++;if(failFence)return gl.WAIT_FAILED;if(!f.waited){f.waited=true;return gl.TIMEOUT_EXPIRED;}return gl.ALREADY_SIGNALED;}};
 const camera=new THREE.PerspectiveCamera(),cam=camera.clone(),scene=new THREE.Scene();
 const renderer={toneMapping:0,shadowMap:{},getContext:()=>gl,getRenderTarget:()=>null,getScissorTest:()=>false,
  getScissor:v=>v,setScissorTest(){},setScissor(){},setRenderTarget(){},extensions:{has:()=>false},
  initTexture(){now+=uploads++===30?13:.04},render(s,c){now+=.09;draws.push([c===camera?'street':'map',...c.quaternion.toArray()])},compile(){compiles++}};
 const arr=Array.from({length:96},()=>({image:{width:8},version:1}));
 const window={}, state={phase:'assets',warmViews:0},hkGTA={restoreCount74:0};
 const base={THREE,camera,cam,scene,renderer,window,hkGTA,hkModernBoot74:true,isSoftwareOrBasicGpu:false,
  graphicsConfig:{pipelineMode:'direct'},hkRuntime:{warmup:'visible-only',preload74:'assets-ready'},hkArrivalStatus74:state,
  hkPack31:{ready:Promise.resolve(),errors:[],textures:arr.slice(0,32)},hkRefl:{tx:{}},grain28:null,
  hkScanGround(){},hkLitter(){},hkCull(){},syncStorefronts7(){},capLights(){},swapWater(){},restoreWater(){},pose(){},
  prepareCityShaders(){compiles++},fitSigns(){},styleMinimap(){},preloadTextures74(){arr[0].version++;return arr},
  innerWidth:900,innerHeight:500,performance:{now:()=>now},setTimeout:f=>f(),requestAnimationFrame:f=>{rafs++;yieldsAt.push(uploads);now+=16.6;f(now)}};
 window.hkWardrobeReady=Promise.resolve(true);
 const run=Function(...Object.keys(base),'let warm=0;'+warm+';return preload')(...Object.values(base));
 let error;try{await run((p)=>{if(p===72&&reset)hkGTA.restoreCount74++})}catch(e){error=e.message}
 assert.equal(deletes,flushes);
 return {rafs,fences,waits,uploads,compiles,draws,ready:state.phase==='ready',error,yieldsAt,metrics:window.__hkArrivalTimings12};
}
const newest=await measure('light/game.js');
assert(newest.ready);assert.equal(newest.fences,8);assert.equal(newest.waits,16);
assert.equal(newest.uploads,97);assert.equal(newest.compiles,2);assert.equal(newest.draws.length,11);
assert.equal(new Set(newest.draws.slice(-8).map(x=>x.join())).size,8);
assert.equal(newest.metrics.gpu.stableTextureRevisitsSkipped,31);assert.equal(newest.metrics.gpu.headingDraws,8);
assert(newest.yieldsAt.includes(31));assert(newest.metrics.stages.every(s=>Number.isFinite(s.ms)&&s.ms>=0));assert(!newest.metrics.stages.some(s=>s.start<0));
const bad=await measure('light/game.js',true);assert(!bad.ready);assert.match(bad.error,/GPU/);
const loss=await measure('light/game.js',false,true);assert(!loss.ready);assert.match(loss.error,/重置/);
const report=m=>({refreshWaits:m.rafs,fences:m.fences,uploads:m.uploads,compileCalls:m.compiles,draws:m.draws.length});
if(process.argv[2]){
 const old=await measure(process.argv[2]);assert(old.ready);assert.deepEqual(newest.draws,old.draws);
 assert(newest.rafs<old.rafs);assert(newest.uploads<old.uploads);assert(newest.fences<old.fences);
 console.log('Prior orchestration (recording driver)',report(old));
}
console.log('INT12 boot orchestration (recording driver)',report(newest),'GPU failure and mid-pass reset both block admission.');
