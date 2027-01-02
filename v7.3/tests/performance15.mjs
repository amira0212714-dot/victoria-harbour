// Deterministic orchestration and math test, not measured device performance.
// Use the project's actual Three camera and shader-independent render counters.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {T} from './engine.mjs';
import {createPerformance15,summarize15,scenario15} from '../game/light/performance15.mjs';
const close=(a,b)=>Math.abs(a-b)<1e-8;
let cpu=0,updates=[],reports=[],allow=true,meta={preset:'high',pixels:[1280,720]};
const camera=new T.PerspectiveCamera(60,16/9,.1,12000);camera.position.set(-33,3,54);camera.lookAt(50,2,-200);camera.updateMatrixWorld(true);
const q=camera.quaternion.clone(),p=camera.position.clone(),proj=camera.projectionMatrix.clone();
const renderer={domElement:{width:1280,height:720},info:{autoReset:false,render:{calls:0,triangles:0}}};
const bench=createPerformance15({camera,renderer,meta:()=>({...meta}),safeShift:(x,y,z)=>allow&&x>=p.x-1,changed:x=>updates.push(x),finished:r=>reports.push(r),now:()=>cpu});
assert.equal(bench.begin(),true);assert.equal(bench.begin(),false);
const frame=(ms,n,ok=true)=>{
 cpu=ms+4;renderer.info.render.calls=100+n%3;renderer.info.render.triangles=30000+n;
 if(bench.before(ms,ms+1)){
  const stage=scenario15(ms);
  if(stage?.id==='stationary')assert.ok(camera.quaternion.angleTo(q)<1e-7);
  if(stage?.shift)assert.ok(camera.position.distanceTo(p)<=1.500001);
  cpu+=3;bench.after(ok);
 }
 assert.ok(camera.quaternion.angleTo(q)<1e-6);assert.ok(camera.position.distanceTo(p)<1e-8);assert.ok(camera.projectionMatrix.equals(proj));assert.equal(renderer.info.autoReset,false);
};
let times=0,i=0;
while(times<26025){frame(times,i);if(i===25){renderer.domElement.width=960}if(times>22200)allow=false;times+=(i++===70?150:16);}
assert.equal(bench.active,false);const r=bench.report;
assert.equal(r.complete,true);assert.equal(r.stages.length,3);assert.equal(r.uniqueViewHeadings,8);
assert.ok(r.stages.every(x=>x.frames>2));assert.equal(r.resolutionChanges,1);
assert.equal(r.all.p50Ms,16);assert.equal(r.all.framesOver33ms,1);assert.equal(r.all.maxDrawCalls,102);assert.equal(r.all.cpuFrameMs,6);
assert.ok(r.maxCameraShiftM>0&&r.maxCameraShiftM<=1.5);assert.ok(r.obstacleLimitedFrames>0);
assert.equal(reports.length,1);
assert.deepEqual(summarize15([{ms:10,calls:4},{ms:20,calls:8},{ms:60,calls:20}]),{frames:3,durationMs:90,avgFps:33.33,p50Ms:20,p95Ms:60,p99Ms:60,onePctLowFps:16.67,meanDrawCalls:10.67,maxDrawCalls:20,meanTriangles:null,cpuFrameMs:null,framesOver33ms:1,framesOver16ms:2});
assert.equal(summarize15([]).avgFps,null);
for(const failure of ['context-lost','hidden-tab','player-input','render-error']){
 assert.ok(bench.begin());cpu=30000;assert.ok(bench.before(30000,29999));bench.after(true);
 assert.ok(bench.before(38000,37999));assert.ok(camera.quaternion.angleTo(q)>.01);
 if(failure==='render-error')bench.after(false);else bench.abort(failure);
 assert.equal(bench.active,false);assert.equal(bench.report.complete,false);assert.equal(bench.report.reason,failure);
 assert.ok(camera.quaternion.angleTo(q)<1e-6);assert.ok(camera.position.distanceTo(p)<1e-8);assert.ok(camera.projectionMatrix.equals(proj));
}
const game=fs.readFileSync('light/game.js','utf8');
for(const fragment of ['performance15.mjs','perf15.before(now,tFrame0)','perf15.after(true)','perf15.after(false)','requestAnimationFrame(tick)','if(window.__hkBenchmarkActive15)return false','safeShift:(x,y,z)=>hkKowFree'])assert.ok(game.includes(fragment),fragment);
assert.ok(game.indexOf('perf15.before(now,tFrame0)')<game.lastIndexOf('updateHKMirror(mirrorThisFrame)'));
assert.ok(game.indexOf('perf15.after(true)')>game.lastIndexOf('composer.render();'));
for(const path of ['index.html','light/index.html'])assert.equal((fs.readFileSync(path,'utf8').match(/data-perf-benchmark15(?=>)/g)||[]).length,1,path);
console.log(JSON.stringify({passed:true,syntheticFixtureOnly:true,phases:r.stages.map(x=>x.id),sampleCount:r.all.frames,headings:r.uniqueViewHeadings,restore:'camera pose/projection + renderer state + four interruption paths',collision:'bounded and limited',resolutionChanges:r.resolutionChanges,actualGpu:false}));
