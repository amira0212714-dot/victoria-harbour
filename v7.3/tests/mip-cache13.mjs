// Run from v7.3/game: node ../tests/mip-cache13.mjs. Actual KTX2 source,
// production Three KTX2Loader worker and shipped Basis WASM via Node worker_threads.
// CacheStorage is in memory; this measures CPU + fixture copies, not GPU or browser disk.
import fs from 'node:fs';import os from 'node:os';import {join} from 'node:path';import {Worker} from 'node:worker_threads';
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {T} from './engine.mjs';
import {loadMip13,finishMipWrites13,mipStats13} from '../game/v6/mips13.js';
import {fetchSet} from '../game/v6/quarter.js';
globalThis.HKLIB={THREE:T};
const {KTX2Loader:K}=await import('../game/p1/lib/ktx.js');
const digest=d=>createHash('sha256').update(d).digest('hex');
const source=fn=>fs.readFileSync(fn);
const code=source('v6/mips13.js').toString();
assert.ok(code.includes(['p1/lib/ktx.js','p1/lib/basis_transcoder.js','p1/lib/basis_transcoder.wasm','assets/engine.js'].map(x=>digest(source(x)).slice(0,16)).join('-')));
const manifest=JSON.parse(source('vh-media.js').toString().match(/const files=(\{[^;]+?\}),|const files=(\{[^;]+?\});/).slice(1).find(Boolean));
const store=new Map();let failDisk=false,failWrite=false,failUrl='',network=0,transcodes=0,peak=0,workers=[];
globalThis.location={origin:'https://game.example'};
globalThis.caches={open:async()=>({match:async k=>{if(failDisk)throw Error('disabled');return store.get(k)?.clone()},put:async(k,v)=>{if(failWrite)throw Error('quota');store.set(k,v.clone());}})};
globalThis.__vhTextureContentId13=u=>manifest[u.slice(u.indexOf('/v6/'))]||null;
globalThis.fetch=async u=>{network++;const p=u.slice(u.indexOf('/v6/')+1);if(failUrl&&p.includes(failUrl))return new Response(null,{status:404});const b=source(p);assert.equal(digest(b),manifest['/'+p]);return new Response(b);};
const cfg={astcSupported:false,etc1Supported:false,etc2Supported:true,dxtSupported:true,bptcSupported:true,pvrtcSupported:false};
const fn=K.BasisWorker.toString(),workerBody=[
 'const {parentPort}=require("node:worker_threads");const self={addEventListener:(s,f)=>parentPort.on("message",m=>f({data:m})),postMessage:(msg,x)=>parentPort.postMessage(msg,x)};',
 'const _EngineFormat='+JSON.stringify(K.EngineFormat)+',_TranscoderFormat='+JSON.stringify(K.TranscoderFormat)+',_BasisFormat='+JSON.stringify(K.BasisFormat)+';',
 source('p1/lib/basis_transcoder.js').toString(),fn.slice(fn.indexOf('{')+1,fn.lastIndexOf('}'))].join('\n');
function getLoader(config){
 const k=new K();k.workerConfig=config;const w=new Worker(workerBody,{eval:true});workers.push(w);
 const jobs=new Map();let seq=0;
 w.on('message',m=>{if(!jobs.has(m.id))throw Error('unknown reply');const {yes,no}=jobs.get(m.id);jobs.delete(m.id);m.type==='error'?no(Error(m.error)):yes({data:m})});
 const binary=source('p1/lib/basis_transcoder.wasm');
 w.postMessage({type:'init',config,transcoderBinary:binary});
 k.init=async()=>{};k.workerPool.postMessage=(msg,x)=>new Promise((yes,no)=>{const id=++seq;transcodes++;jobs.set(id,{yes,no});peak=Math.max(peak,jobs.size);w.postMessage({...msg,id},x)});
 return k;
}
const path='https://game.example/v6/tex/metal_plate_02-base.ktx2';
const compare=(a,b)=>{for(const f of ['format','type','premultiplyAlpha','minFilter','magFilter','generateMipmaps','colorSpace'])assert.equal(a[f],b[f],f);
 for(const f of ['width','height'])assert.equal(a.image[f],b.image[f]);assert.equal(a.mipmaps.length,b.mipmaps.length);assert.notEqual(a,b);
 for(let i=0;i<a.mipmaps.length;i++){const a1=a.mipmaps[i],b1=b.mipmaps[i];assert.equal(a1.width,b1.width);assert.equal(a1.height,b1.height);assert.equal(digest(a1.data),digest(b1.data));}};
if(process.argv.includes('--arrival-set')){
 const dir=fs.mkdtempSync(join(os.tmpdir(),'vh-mips13-'));
 const names='Artwork Binding HarbourWater Lacquer Metal009 Metal027 Metal032 Page Patisserie Porcelain Quayside SurfaceImperfections003 Timepiece brown_leather brown_mud_02 chinese_hackberry_bark concrete_floor_worn_02 concrete_pavement_02 forest_leaves_02 granite_tile granite_tile_04 hkFar-Metal009 hkFar-SurfaceImperfections003 hkFar-granite_tile hkFar-granite_tile_04 marble_01 metal_grate_rusty metal_plate_02 red_bricks_04 seaside_rock square_tiled_wall teak_veneer white_plaster_02'.split(' ');
 globalThis.caches={open:async()=>({match:async key=>{
  const base=join(dir,digest(key));try{return new Response(await fs.promises.readFile(base),{headers:{'vh-mip-sha256':await fs.promises.readFile(base+'.sha','utf8')}})}catch{return undefined}
 },put:async(key,r)=>{const base=join(dir,digest(key));await fs.promises.writeFile(base,Buffer.from(await r.arrayBuffer()));await fs.promises.writeFile(base+'.sha',r.headers.get('vh-mip-sha256'));}})};
 function evidence(rows){
  const out=[];for(const [n,map]of rows)for(const kind of ['base','normal','orm']){
   const t=map[kind];out.push([n,kind,t.format,t.colorSpace,t.mipmaps.map(m=>[m.width,m.height,digest(m.data)])]);t.dispose();
  }
  return out;
 }
 try{
  const k=getLoader(cfg),t0=performance.now();
  let first=await fetchSet(T,{capabilities:{getMaxAnisotropy:()=>16}},false,k,names);
  const t1=performance.now();await finishMipWrites13();const t2=performance.now(),proof=evidence(first);first=null;globalThis.gc?.();
  const c=transcodes,f=network,t3=performance.now();let next=await fetchSet(T,{capabilities:{getMaxAnisotropy:()=>16}},false,getLoader(cfg),names);
  const t4=performance.now();assert.deepEqual(evidence(next),proof);assert.equal(c,99);assert.equal(transcodes,c);assert.equal(f,99);assert.equal(network,f);
  console.log(JSON.stringify({maps:f,materials:names.length,mips:proof.reduce((n,p)=>n+p[4].length,0),coldWallMs:+(t1-t0).toFixed(1),remainingWriteMs:+(t2-t1).toFixed(1),warmWallMs:+(t4-t3).toFixed(1),warmTranscodes:0,warmSourceFetches:0,cacheBytes:mipStats13().hitBytes,workers:'one actual Basis WASM worker, cache file I/O on local temp volume, no GPU upload'}));
 }finally{await Promise.all(workers.map(w=>w.terminate()));fs.rmSync(dir,{recursive:true,force:true});}
}else try{
 const k=getLoader(cfg);const t=performance.now(),cold=await loadMip13(T,k,path),coldMs=performance.now()-t;
 assert.equal(transcodes,1);await finishMipWrites13();assert.equal(store.size,1);
 const w=performance.now();const warm=await loadMip13(T,getLoader(cfg),path),warmMs=performance.now()-w;
 compare(cold,warm);assert.equal(network,1);assert.equal(transcodes,1);
 const key=[...store.keys()][0],original=store.get(key).clone(),buf=new Uint8Array(await original.clone().arrayBuffer());buf[buf.length-1]^=1;
 store.set(key,new Response(buf,{headers:original.headers}));const repaired=await loadMip13(T,k,path);compare(cold,repaired);
 assert.equal(transcodes,2);assert.equal(mipStats13().invalid,1);await finishMipWrites13();
 const alt=getLoader({...cfg,bptcSupported:false,etc2Supported:false});
 const dxt=await loadMip13(T,alt,path);assert.notEqual(dxt.format,cold.format);assert.equal(transcodes,3);await finishMipWrites13();
 const changed=globalThis.__vhTextureContentId13;
 globalThis.__vhTextureContentId13=()=>null;await loadMip13(T,k,path);assert.equal(transcodes,4);globalThis.__vhTextureContentId13=changed;
 const gpu={capabilities:{getMaxAnisotropy:()=>8}};
 const sets=await Promise.all([fetchSet(T,gpu,false,k,['metal_plate_02','red_bricks_04']),fetchSet(T,gpu,false,k,['metal_plate_02'])]);
 assert.equal(sets[0].get('metal_plate_02'),sets[1].get('metal_plate_02'));await finishMipWrites13();
 assert.equal(sets[0].get('metal_plate_02').normal.colorSpace,T.NoColorSpace);assert.equal(sets[0].get('metal_plate_02').base.colorSpace,T.SRGBColorSpace);
 const count=network,warmSet=await fetchSet(T,{...gpu},false,k,['metal_plate_02','red_bricks_04']);assert.equal(network,count);compare(sets[0].get('metal_plate_02').normal,warmSet.get('metal_plate_02').normal);
 failUrl='white_plaster_02-normal';await assert.rejects(fetchSet(T,gpu,false,k,['white_plaster_02']),/404/);failUrl='';await fetchSet(T,gpu,false,k,['white_plaster_02']);await finishMipWrites13();
 failDisk=true;const x=await loadMip13(T,k,path);compare(cold,x);await finishMipWrites13();failDisk=false;
 failWrite=true;await loadMip13(T,k,path.replace('metal_plate_02','teak_veneer'));await finishMipWrites13();assert.ok(mipStats13().writeErrors);
 console.log(JSON.stringify({coldMs:+coldMs.toFixed(2),warmMs:+warmMs.toFixed(2),levels:cold.mipmaps.length,bytes:cold.mipmaps.reduce((a,m)=>a+m.data.byteLength,0),format:cold.format,peak,stats:mipStats13()}));
}finally{await Promise.all(workers.map(w=>w.terminate()));}
