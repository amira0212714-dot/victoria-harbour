// Test the exact shipped loader with a controlled IDB and script-delivery interface.
// Real Chromium IndexedDB persistence is separately verified with cache-preview.html.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
const dbData=new Map(),network=new Map();let opens=0,requests=0,writeError=false,openBlocked=false;
const digest=b=>createHash('sha256').update(b).digest('hex');
const makeRow=(bytes,gzip=false)=>{
 const row={path:'fixture-'+digest(bytes).slice(0,8),sha256:digest(bytes),size:bytes.length,...(gzip?{carEncoding:'gzip'}:{})};
 network.set(row.sha256,(gzip?gzipSync(bytes):bytes).toString('base64'));return row;
};
globalThis.document={createElement(){return {remove(){}}},head:{appendChild(tag){
 requests++;
 queueMicrotask(()=>{let h=/([a-f0-9]{64})\.js/.exec(tag.src)?.[1],payload=network.get(h);
 if(payload===undefined)tag.onerror();else {globalThis.__vhCarData(h,payload);tag.onload();}});
}}};
const db={
 objectStoreNames:{contains:()=>true},close(){},
 transaction(_,mode){
  let tx={error:null,abort(){tx.onabort?.();}};
  tx.objectStore=()=>({
   get(k){let req={};queueMicrotask(()=>{req.result=dbData.has(k)?structuredClone(dbData.get(k)):undefined;req.onsuccess?.();tx.oncomplete?.();});return req;},
   put(v,k){let req={};queueMicrotask(()=>{if(writeError){req.error={name:'QuotaExceededError'};req.onerror?.();tx.error=req.error;tx.onabort?.();}else{dbData.set(k,structuredClone(v));req.onsuccess?.();tx.oncomplete?.();}});return req;},
   delete(k){let req={};queueMicrotask(()=>{dbData.delete(k);req.onsuccess?.();tx.oncomplete?.();});return req;}
  });return tx;
 }
};
Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){opens++;let req={result:db};queueMicrotask(()=>{if(openBlocked)req.onblocked?.();else req.onsuccess?.();});return req;}}});
let n=0;const modulePage=()=>import(new URL('../game/vh-car-media.js?session='+(++n),import.meta.url));
test('on-demand persistent content-addressed cache and no idle activity',async()=>{
 const A=makeRow(Buffer.from('original model bytes')),B=makeRow(Buffer.from('original compressed geometry bytes'.repeat(100)),true);
 let p=await modulePage();assert.equal(opens,0);assert.equal(requests,0);
 // Source handoff downloads do not open the game DB.
 await p.readCarMedia(A);assert.equal(opens,0);assert.equal(requests,1);
 let b=await p.readCachedCarMedia(A);assert.equal(digest(b),A.sha256);
 await Promise.all([p.readCachedCarMedia(B),p.readCachedCarMedia(B)]);
 assert.equal(opens,1);assert.equal(requests,3);assert.equal(dbData.size,2);
 assert.equal(globalThis.__vhCarCacheStats.saved,2);
 p=await modulePage();assert.equal(opens,1);assert.equal(requests,3);
 await p.readCachedCarMedia(A);await p.readCachedCarMedia(B);assert.equal(requests,3);
 assert.equal(globalThis.__vhCarCacheStats.hits,2);assert.equal(globalThis.__vhCarCacheStats.downloadBytes,0);
 // A revised payload misses independently, identical bytes across a different path hit.
 const A2=makeRow(Buffer.from('revised model bytes'));await p.readCachedCarMedia({...A,path:'same hash new path'});
 assert.equal(requests,3);await p.readCachedCarMedia(A2);assert.equal(requests,4);
 // Corrupt but same-length payload cannot be used.
 dbData.set(A.sha256,{size:A.size,data:new Uint8Array(A.size).buffer});
 await p.readCachedCarMedia(A);assert.equal(requests,5);assert.equal(globalThis.__vhCarCacheStats.corrupt,1);
 assert.equal(digest(new Uint8Array(dbData.get(A.sha256).data)),A.sha256);
 // Quota failure is not fatal; later cache hits keep working.
 writeError=true;const C=makeRow(Buffer.from('quota fixture'));await p.readCachedCarMedia(C);assert.equal(requests,6);
 assert(!dbData.has(C.sha256));await p.readCachedCarMedia(B);assert.equal(requests,6);
 writeError=false;
 // In blocked/private storage environments use original verified network.
 openBlocked=true;p=await modulePage();await p.readCachedCarMedia(A);assert.equal(requests,7);
 assert.equal(globalThis.__vhCarCacheStats.hits,0);assert.equal(globalThis.__vhCarCacheStats.unavailable>=1,true);openBlocked=false;
 // A network failure does not create cache entries and can be retried later.
 p=await modulePage();const D=makeRow(Buffer.from('retry fixture'));const encoded=network.get(D.sha256);network.delete(D.sha256);
 await assert.rejects(p.readCachedCarMedia(D));assert(!dbData.has(D.sha256));
 network.set(D.sha256,encoded);await p.readCachedCarMedia(D);assert(dbData.has(D.sha256));
 console.log('PASS cold, fresh-page zero downloads, identical/revised hashes, corruption, quota, blocked storage, retry, source-download isolation.');
});
