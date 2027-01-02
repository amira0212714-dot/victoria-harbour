// INT16: invoke production camera/capture/update code using real bundled Three
// matrix/vector/target classes and a counted render entry. No fake FPS claim.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {T} from './engine.mjs';
const src=fs.readFileSync('light/game.js','utf8');
const section=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return src.slice(i,j)};
const cameraCode=section('    const bayClip=','    // Equalize the two expensive passes');
const motionCode=section('    function createSeaMotion16(', '    function bayReset(){');
const stateCode=section('    function bayReset(){','    // A reflected sample is above the virtual eye.');
const ops=Function('THREE','camera','reflectionCam','initialRT','waterMat','waterMesh','hkMirror','graphicsConfig','adaptive74','hkSubmerged','hkGTA','globalUniforms','nextGenPostState','performance','window','renderer','document','sceneMsaaRT','controls',`
 const hkTube={car:false},ocean4=true;
 let reflectionRT=initialRT,prevMirror33=null,hkMirrorAge=100,lastBayMs16=-Infinity,bayFadeMs16=0;
 const hkFrameMeter={stage(){}};
 const mirrorClimate74={changed:()=>controls.climate,captured:()=>{controls.climate=false;}};
 const bayFeedback72={invalidate(){},plan:(e,due,stable,a,now)=>due};
 const hkCadence={enabled:true,plan(){}};
 const hkWaterInView=()=>controls.visible;
 let frameParity=0;
 ${cameraCode}
 ${motionCode}
 ${stateCode}
 function renderWaterMirrorTexture(){
   controls.draws++;hkMirrorCamera(camera,reflectionCam);
   hkMirror.bottom=.20;hkMirror.top=.83;
 }
 return {step(){frameParity=(frameParity+1)%12;const due=planHKMirror();updateHKMirror(due);return due;},
  reset:bayReset,get age(){return hkMirrorAge},get target(){return reflectionRT},history:mirrorHistory16};
`);
function harness(rate,preset='high',delay=0){
 let ms=1000;
 const camera=new T.PerspectiveCamera(60,16/9,.1,3000),reflectionCam=camera.clone();
 const rt=new T.WebGLRenderTarget(640,360);
 const u=Object.fromEntries(['uMirrorVP','oldVP33'].map(k=>[k,{value:new T.Matrix4()}]));
 for(const k of ['uReflectionMap','oldMap33','bayReady','history33','bottom33','oldBottom33','top33','oldTop33','pixel33'])u[k]={value:0};
 u.seaMotion16={value:new T.Vector3()};
 u.uReflectionMap.value=rt.texture;
 const hkMirror={dirty:true,wasVisible:false,frames:0,lastPos:new T.Vector3(),lastDir:new T.Vector3(),dir:new T.Vector3(),up:new T.Vector3(),frustum:new T.Frustum(),vp:new T.Matrix4()};
 const cfg={reflInterval:rate,preset,pipelineMode:'hdr'},adapt={mirrorDelay:delay},wet={params:{x:0}},game={weather:'clear',timeFlowMode:'normal'},globals={uDaylight:{value:1}},post={teleportResetFrames:0};
 const controls={visible:true,climate:true,draws:0};
 const run=ops(T,camera,reflectionCam,rt,{uniforms:u},{visible:true},hkMirror,cfg,adapt,wet,game,globals,post,{now:()=>ms},
             {__hkReady:true,__hkPreloading:false},{domElement:{height:1440,addEventListener(){}}},{addEventListener(){}},{height:1080},controls);
 return {camera,reflectionCam,u,hkMirror,cfg,adapt,wet,game,globals,post,controls,run,
          set(i,dt,x,yaw){ms+=dt;camera.position.set(x,3,-30);camera.rotation.set(-.1,yaw,0);camera.updateMatrixWorld();return run.step()}};
}
for(const [rate,preset,delay,stepMs] of [[2,'high',0,1000/60],[4,'medium',2,1000/30],[2,'ultra',0,1000/60],[2,'high',2,1000/15]]){
 const h=harness(rate,preset,delay);
 let frames=0,blends=0,oldGateWouldReject=0;
 for(let i=0;i<180;i++){
  const x=i*stepMs*.015,yaw=i*stepMs*.00020;
  let before=h.controls.draws,prevVP=h.u.uMirrorVP.value.clone();
  const oldGate=Math.abs(x-h.hkMirror.lastPos.x)<Math.sqrt(Math.min(.04,.0025*9));
  const due=h.set(i,stepMs,x,yaw);
  assert.equal(h.controls.draws-before,due?1:0);
  assert.equal(h.u.bayReady.value,1);
  // Compare the exact previous projected image with corresponding old map.
  if(due){
   frames++;
   assert(h.u.oldVP33.value.equals(prevVP));
   const vp=new T.Matrix4().multiplyMatrices(h.reflectionCam.projectionMatrix,h.reflectionCam.matrixWorldInverse);
   assert(h.u.uMirrorVP.value.equals(vp));
   assert.equal(h.u.uReflectionMap.value,h.run.target.texture);
   if(i>0&&!oldGate)oldGateWouldReject++;
   if(i>0&&h.u.history33.value>.89)blends++;
  }
  assert(h.u.history33.value>=0&&h.u.history33.value<=.90);
  if(i>10){
   assert(h.u.seaMotion16.value.x>.23);
   assert(h.u.seaMotion16.value.y>0);
  }
 }
 assert(frames>1);assert(blends>=frames-1);assert(oldGateWouldReject>0);
 assert.equal(h.u.pixel33.value,2/(1080*h.camera.projectionMatrix.elements[5]));
 // Main pipeline uses actual framebuffer height, not logical canvas height.
 h.cfg.pipelineMode='direct';h.set(180,stepMs,180*stepMs*.015,180*stepMs*.0002);
 assert.equal(h.u.pixel33.value,2/(1440*h.camera.projectionMatrix.elements[5]));
 // Abrupt cut/resize/re-entry/weather: never read old target content.
 let x=180*stepMs*.015;
 assert(h.set(181,stepMs,x+22,2.5));assert.equal(h.u.history33.value,0);
 h.hkMirror.dirty=true;assert(h.set(182,stepMs,x+22,2.5));assert.equal(h.u.history33.value,0);
 h.controls.visible=false;h.set(183,stepMs,x+22,2.5);assert.equal(h.u.bayReady.value,0);assert.equal(h.u.history33.value,0);
 h.controls.visible=true;assert(h.set(184,stepMs,x+22,2.5));assert.equal(h.u.history33.value,0);
 h.game.weather='rain';assert(h.set(185,stepMs,x+22,2.5));assert.equal(h.u.history33.value,0);
 h.run.reset();assert(h.set(186,stepMs,x+22,2.5));assert.equal(h.u.history33.value,0);
 h.wet.params.x=.8;h.set(187,stepMs,x+22,2.5);assert.equal(h.u.bayReady.value,0);
 h.wet.params.x=0;assert(h.set(188,stepMs,x+22,2.5));assert.equal(h.u.history33.value,0);
 h.set(189,400,x+22,2.5);assert.equal(h.u.history33.value,0);
 console.log({rate,preset,delay,fpsFixture:1000/stepMs,frames,capturesWithContinuousHistory:blends,oldMotionGateWouldReject:oldGateWouldReject});
}
// Clock monotonicity and stationary detail; no sudden history on invalid time.
const h=harness(4,'medium');
for(let i=0;i<8;i++)h.set(i,16.7,i*.18,i*.006);
const motion=h.u.seaMotion16.value.x;
for(let i=8;i<100;i++)h.set(i,16.7,7*.18,7*.006);
assert(h.u.seaMotion16.value.x<motion*.001);
for(const a of [0,24,48,72,96,120])assert(h.run.history(a,120)>=h.run.history(a+1,120));
assert.equal(h.run.history(120,120),0);assert.equal(h.run.history(-1,120),0);
assert.equal(h.run.history(1,0),0);assert.equal(h.run.history(Infinity,120),0);
if(process.argv.includes('--shader')){
 console.error('production capture scheduling, reset and motion tests passed');
 const sample=section('        vec4 sampleBay33(', '        ${shoreShader14');
 const blend=section('            if(history33>0.){','            refl=mix(refl,planar');
 const base=section('            vec4 now33=sampleBay33(', '            if(history33>0.){');
 const filter=section('          float temporalFoot16=','\n\n          vec2 wind=');
 console.log(JSON.stringify({sample,blend,base,filter}));
}
else console.log('Production capture scheduling, reset, reprojection matrix pairing and motion tests passed; draw callback fixture, not device FPS.');
