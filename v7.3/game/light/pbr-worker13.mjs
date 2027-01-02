import {bake13} from './pbr-kernel13.mjs';
import {openStore13,encode13,decode13} from './pbr-storage13.mjs';
// Signature incorporates actual kernel and deployment math, plus complete recipe at runtime.
// Test checks source SHA against this value to catch changed recipes before release.
export const KERNEL13='41e4374873087e3b5ace87d44e4677b122232b0a6a4f83156e1b5ef7083d4279';
export function recipeKey13({spec,st,size,rgb}){return {
 slot:JSON.stringify([spec.id,st.id,size]),
 sig:JSON.stringify([KERNEL13,"planar-gzip-v1",spec,st,size,rgb])
};}
export function makeBaker13(store=openStore13(),bake=bake13){
 let writers=new Set(),failures=0;
 const flush=async()=>{while(writers.size)await Promise.all(writers);};
 async function run(recipe){
  const {slot,sig}=recipeKey13(recipe),n=recipe.size;
  if(!Number.isInteger(n)||n<=0||n>1024)throw Error('invalid offline bake size');
  const db=await store;let ms=performance.now(),corrupt=false;
  if(db)try{const record=await db.get(slot);if(record?.sig===sig){
   const bytes=await decode13(record,n);if(bytes)return {bytes,kind:'disk',readMs:performance.now()-ms,bakeMs:0};corrupt=true;
  }}catch{corrupt=true;}
  const readMs=performance.now()-ms;ms=performance.now();const bytes=bake(recipe),bakeMs=performance.now()-ms;
  if(db&&failures<3){
   // Bound in-flight immutable snapshots. No copy of past maps retained on the main thread.
   if(writers.size>=2)await Promise.race(writers);
   // encode13 snapshots its input into an immutable Blob before transfer back to main.
   const w=encode13(bytes).then(blob=>blob&&db.put({slot,sig,blob,bytes:n*n*24,stamp:Date.now()})).catch(()=>{failures++;});
   writers.add(w);w.finally(()=>writers.delete(w));
  }
  return {bytes,kind:corrupt?'repaired':'generated',readMs,bakeMs};
 }
 return {run,flush};
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 const baker=makeBaker13();
 self.onmessage=async e=>{
  const {id,recipe}=e.data;try{
   if(!recipe){await baker.flush();self.postMessage({id,flushed:true});return}
   const value=await baker.run(recipe);self.postMessage({id,...value},[value.bytes.buffer]);
  }catch(err){self.postMessage({id,error:String(err?.message||err)});}
 };
}
