// Run from v7.3/game: node ../tests/pbr-boot13.mjs [--full] [--baseline /path/to/INT12/game.js]
// Uses real production registry, Three colour conversion, kernel, gzip and disk bytes. The storage
// adapter here is a fresh temp directory: this is not an IndexedDB/Windows full-game measurement.
import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';
import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {T} from './engine.mjs';import {bake13,planes13} from '../game/light/pbr-kernel13.mjs';
import {KERNEL13,makeBaker13,recipeKey13} from '../game/light/pbr-worker13.mjs';
import {encode13,decode13} from '../game/light/pbr-storage13.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const src=await fs.readFile('light/game.js','utf8'),kernel=await fs.readFile('light/pbr-kernel13.mjs');
assert.equal(hash(kernel),KERNEL13);
const raw=src.slice(src.indexOf('    const ULTRA_PBR_STATES'),src.indexOf('    const UltraPBRGenerator'));
const [reg,states]=Function(raw+';return [ULTRA_PBR_REGISTRY,ULTRA_PBR_STATES]')();
const recipe=(id,s='clean',size=512)=>{
 const spec=reg.get(id),c=new T.Color(spec.baseHex);return {spec,st:states.find(v=>v.id===s),size,rgb:[c.r,c.g,c.b]};
};
const wanted=new Map();const add=(id,s,n)=>{const r=recipe(id,s,n);wanted.set(recipeKey13(r).slot,r)};
if(process.argv.includes('--full')){
 for(const m of src.matchAll(/acquireWorldPBR\('([^']+)',\s*'([^']+)',[^\n)]*/g))add(m[1],m[2],m[0].includes('HD_RUG_RES')?1024:512);
 for(const m of src.matchAll(/buildRoadwayWithMarkingsPBR\('([^']+)',\s*'([^']+)'/g))add(m[1],m[2],512);
 for(const [i,s] of [['venetian_plaster','clean'],['glazed_ceramic','clean'],['walnut','clean'],['anodized_aluminum','clean'],['brass','clean'],['low_iron_glass','clean'],['granite','clean'],['conc_precast_panel','slightly_used'],['limewash_wall','aged'],['bush_hammered_granite','slightly_used']])add(i,s,512);
}else for(const [i,s,n] of [['conc_precast_panel','slightly_used',512],['calacatta_marble','brand_new',512],['persian_medallion_rug','brand_new',1024],['bronze_tinted_glass','clean',512],['asphalt_patched_tar','worn',512],['conc_precast_panel','slightly_used',128]])add(i,s,n);
const all=[...wanted.values()];
let oldSource=null,oldFn=null,i=process.argv.indexOf('--baseline');
if(i>=0){
 oldSource=await fs.readFile(process.argv[i+1],'utf8');
 const a=oldSource.indexOf('      function hash2P('),b=oldSource.indexOf('      // 建立完整物理匹配',a);
 assert(a>=0&&b>a);
 oldFn=Function('THREE','ULTRA_PBR_STATES','enableSharpMipmaps','IS_MOBILE_HW','clamp','hkBootstrapTextureLimit','const textureCache=new Map();\n'+oldSource.slice(a,b)+'\nreturn synthesizeMaps')(T,states,t=>t,false,(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),Infinity);
}
const golden=new Map();let baselineMS=0;
if(oldFn){
 const t=performance.now();for(const r of all){
 const v=oldFn(r.spec,r.st.id,r.size,true,false);
 golden.set(recipeKey13(r).slot,['albedo','normal','rough','metal','height','aoPack'].map(k=>hash(v[k].u8)));
 }
 baselineMS=performance.now()-t;
}
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'vh-derived13-'));
function openDisk(){return {
 async get(k){try{const p=path.join(dir,hash(k));let [h,b]=await Promise.all([fs.readFile(p+'.json','utf8'),fs.readFile(p+'.gz')]);return {...JSON.parse(h),blob:new Blob([b])};}catch{return null;}},
 async put(r){const p=path.join(dir,hash(r.slot));let {blob,...h}=r;await Promise.all([fs.writeFile(p+'.json',JSON.stringify(h)),fs.writeFile(p+'.gz',new Uint8Array(await blob.arrayBuffer()))]);return true;}
}}
let summary;
try{
 const digests=new Map();const cold=makeBaker13(openDisk()),st=performance.now();
 let totalBytes=0,coldCompute=0;
 for(const r of all){const v=await cold.run(r);assert.equal(v.kind,'generated');
 const d=planes13(v.bytes,r.size).map(hash),key=recipeKey13(r).slot;if(oldFn)assert.deepEqual(d,golden.get(key),key);
 digests.set(key,d);totalBytes+=v.bytes.length;coldCompute+=v.bakeMs;
 }
 await cold.flush();const coldMS=performance.now()-st;
 const fileBytes=await Promise.all((await fs.readdir(dir)).filter(f=>f.endsWith('.gz')).map(f=>fs.stat(path.join(dir,f))));
 const warm=makeBaker13(openDisk(),()=>{throw Error('hot case unexpectedly regenerated')});const t=performance.now();let diskMS=0;
 for(const r of all){const v=await warm.run(r);assert.equal(v.kind,'disk');assert.deepEqual(planes13(v.bytes,r.size).map(hash),digests.get(recipeKey13(r).slot));diskMS+=v.readMs;}
 const warmMS=performance.now()-t;
 const r=all[0],key=recipeKey13(r).slot,db=openDisk(),entry=await db.get(key);
 assert.equal(await decode13({...entry,blob:entry.blob.slice(0,entry.blob.size/2)},r.size),null);
 const small=recipe('anodized_aluminum','clean',16),orig=await encode13(bake13(small));
 assert.equal(await decode13({bytes:16*16*24,blob:orig},8),null);
 // Same stable slot but changed material properties must miss and replace the old record.
 let tested=0;const variant=structuredClone(r);variant.rgb[0]*=.8;assert.notEqual(recipeKey13(variant).sig,recipeKey13(r).sig);
 const repaired=makeBaker13(db,x=>{tested++;return bake13(x)});
 assert.equal((await repaired.run(variant)).kind,'generated');assert.equal(tested,1);await repaired.flush();
 const fail=makeBaker13({get:async()=>{throw Error('denied')},put:async()=>{throw Error('quota')}});assert.equal((await fail.run(small)).kind,'repaired');await fail.flush();
 summary={recipes:all.length,equalPlanes:oldFn?all.length*6:'no baseline passed',baselineGenerationAndHashMs:Math.round(baselineMS),coldComputationMs:Math.round(coldCompute),coldWithCompressDiskWriteAndHashMs:Math.round(coldMS),warmReadInflateMs:Math.round(diskMS),warmWithHashMs:Math.round(warmMS),rawMiB:+(totalBytes/1048576).toFixed(2),diskMiB:+(fileBytes.reduce((s,f)=>s+f.size,0)/1048576).toFixed(2),corruption:'rejected',updatedRecipe:'rebaked',unavailableStorage:'fallback'};
 console.log(JSON.stringify(summary,null,2));
}finally{await fs.rm(dir,{recursive:true,force:true});}
