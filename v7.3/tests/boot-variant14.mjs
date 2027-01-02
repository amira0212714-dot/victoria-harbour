// Actual production compile dedup helper + production vertex reindexing on
// actual Three r162 scene classes. No GPU timing extrapolation.
import fs from 'node:fs';import assert from 'node:assert/strict';import {T as THREE} from './engine.mjs';
const code=fs.readFileSync('light/game.js','utf8');
const peerCode=code.slice(code.indexOf(' const compilePeers14=world=>'),code.indexOf(' async function compile14('));
const gpu={};const peers=Function('THREE','gpu',peerCode+';return compilePeers14')(THREE,gpu);
const world=new THREE.Scene(),m=new THREE.MeshStandardMaterial(),g=new THREE.BoxGeometry(),plain=new THREE.Mesh(g,m);
const peerSig=o=>JSON.stringify([(Array.isArray(o.material)?o.material:[o.material]).map(v=>v.id),!!o.isBatchedMesh,!!o.isInstancedMesh,!!o.isSkinnedMesh,!!o.isPoints,
 o.isInstancedMesh&&o.instanceColor!==null,o.isInstancedMesh&&o.morphTexture!==null,!!o.geometry.attributes.tangent,o.geometry.attributes.color?.itemSize||0,!!o.geometry.attributes.uv,
 o.geometry.morphAttributes.position?.length??-1,o.geometry.morphAttributes.normal?.length??-1,o.geometry.morphAttributes.color?.length??-1]);
for(let i=0;i<20000;i++)world.add(new THREE.Mesh(g,m));
const other=m.clone();const pair=[m,other];world.add(new THREE.Mesh(g,pair),new THREE.Mesh(g,pair.slice()));
const colored=g.clone();colored.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*4),4));
const tangent=g.clone();tangent.setAttribute('tangent',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*4),4));
const morph=g.clone();morph.morphAttributes.position=[g.attributes.position.clone()];
const inst=new THREE.InstancedMesh(g,m,3),inst2=new THREE.InstancedMesh(g,m,3);inst2.setColorAt(0,new THREE.Color());
world.add(plain,new THREE.Mesh(colored,m),new THREE.Mesh(tangent,m),new THREE.Mesh(morph,m),inst,inst2,new THREE.SkinnedMesh(g,m),new THREE.Points(g,m));
const noUv=g.clone();noUv.deleteAttribute('uv');world.add(new THREE.Points(noUv,m));
const custom=other.clone();custom.onBuild=()=>{};const customPeer=new THREE.Mesh(g,custom);world.add(customPeer,customPeer.clone());
const seenBefore=new Set(),seenAfter=new Set();let count=0,customCount=0;
world.traverse(o=>{if(o.material)seenBefore.add(peerSig(o));});
const start=performance.now();peers(world).traverse(o=>{count++;seenAfter.add(peerSig(o));if(o.material===custom)customCount++;});const elapsed=performance.now()-start;
assert.deepEqual(seenBefore,seenAfter);assert.equal(customCount,2);assert(count<20);assert.equal(gpu.compilePeers[0].scanned,20013);
const vertCode=code.slice(code.indexOf('    const hkVertexSlots='),code.indexOf('      // Cull exactly the same band'));
const [memo,exact]=Function(vertCode+';return [hkSameVertex,hkSameVertexExact14]')();
for(const mesh of [new THREE.BoxGeometry(1,1,1,8,8,8),new THREE.SphereGeometry(1,63,32),new THREE.CylinderGeometry(1,1,3,64,5)]){
 for(const full of [false,true]){
  const expected=exact(mesh,full),v=memo(mesh,full);assert.deepEqual(v,expected);assert.equal(v,memo(mesh,full));
 }
 mesh.attributes.position.setXYZ(0,3,2,4);mesh.attributes.position.needsUpdate=true;
 assert.deepEqual(memo(mesh,false),exact(mesh,false));assert.deepEqual(memo(mesh,true),exact(mesh,true));
 mesh.setAttribute('foo',mesh.attributes.position.clone());assert.equal(memo(mesh,true),null);
}
console.log({scan:gpu.compilePeers[0],uniqueParams:seenBefore.size,customObjects:customCount,repeatedNodeTraversalMs:Math.round(elapsed*100)/100,vertexWeatheringVersionRecheck:true});
// Final frame admission waits for a real GPU fence. Never mark ready on
// context loss, failed fence, or a driver that never reports completion.
const fenceCode=code.slice(code.indexOf('async function settleFirstPlayable14('),code.indexOf('function tick(now)'));
for(const mode of ['ok','lost','failed','timeout']){
 let ms=0,polls=0,enter=0,deleted=0,flushed=0,err=null,lost=false;
 const gl={SYNC_GPU_COMMANDS_COMPLETE:1,WAIT_FAILED:2,TIMEOUT_EXPIRED:3,CONDITION_SATISFIED:4,
  isContextLost:()=>lost,fenceSync:()=>({}),deleteSync:()=>{deleted++},flush:()=>{flushed++},
  clientWaitSync(){polls++;if(mode==='failed')return 2;if(mode==='lost'){lost=true;return 3;}return mode==='timeout'||polls<3?3:4}};
 const window={},arrival12={stages:[],stamps:{}},hkGTA={restoreCount74:0};
 const deps={renderer:{getContext:()=>gl},hkGTA,window,arrival12,performance:{now:()=>ms},
  showBootFailure74:e=>{err=e},setTimeout:f=>f(),requestAnimationFrame:f=>{ms+=1000;f(ms)}};
 const gate=Function(...Object.keys(deps),fenceCode+';return settleFirstPlayable14')(...Object.values(deps));
 await gate(()=>{enter++});
 assert.equal(enter,mode==='ok'?1:0);assert.equal(flushed,1);assert.equal(window.__hkPreloading,mode!=='ok');
 assert.equal(deleted,mode==='lost'?0:1);assert.equal(!!err,mode!=='ok');
 if(mode==='ok')assert.equal(polls,3);if(mode==='timeout')assert.match(err.message,/60 秒/);
}
console.log('PASS final first-playable GPU fence, context-loss, failed and timed-out driver gates.');
