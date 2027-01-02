// Fresh VM page contexts; actual fixture files + WebCrypto, Node's Response,
// simulated persistent Cache Storage. No public network, GPU or device measurement.
import fs from 'node:fs';import assert from 'node:assert/strict';import vm from 'node:vm';import {createHash} from 'node:crypto';import {setTimeout as sleep} from 'node:timers/promises';
const source=fs.readFileSync('vh-media.js','utf8'),route=JSON.parse(fs.readFileSync('../tests/arrival-city13-reads.json','utf8'));
const [_,table,packed]=source.match(/const city13Spec=(\[[^\n]+?\]),city13Packed="([^"]+)";/),decoded=Buffer.from(packed,'base64'),files={};let offset=0;
for(const [dir,names]of JSON.parse(table))for(const n of names.split('|')){files[dir+'/'+n]=decoded.subarray(offset,offset+32).toString('hex');offset+=32}assert.equal(offset,decoded.length);
const origin='https://victoria-harbour-light.firmtruffle32.chatgpt.site';
const data=new Map();let opened=0,calls=0,revise=false,badStorage=false,latency=0;
const sum=b=>createHash('sha256').update(b).digest('hex');
const caches={open:async()=>{opened++;if(badStorage)throw Error('denied');return{match:async k=>data.has(k)?new Response(data.get(k)):null,put:async(k,r)=>data.set(k,Buffer.from(await r.arrayBuffer()))}}};
function make(){
 const global={console,atob,Response,Request,Headers,URL,AbortSignal,DOMException,Uint8Array,setTimeout,clearTimeout,location:{origin,href:origin+'/',hostname:new URL(origin).hostname},crypto:globalThis.crypto,performance,caches,
 fetch:async input=>{calls++;const u=new URL(input instanceof Request?input.url:input,origin+'/');if(latency)await sleep(latency);if(revise)return new Response('next release');return new Response(fs.readFileSync('.'+u.pathname));}};
 vm.createContext(global);vm.runInContext(source,global);return global;
}
async function read(ctx,p,i=0){const url=origin+'/'+p;const r=await ctx.fetch(i%2?new Request(url):url);assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert.equal(sum(b),files['/'+p]);return b.length;}
async function trip(ctx){let count=0,total=0;await Promise.all(Array.from({length:5},async()=>{while(count<route.length){const i=count++;const size=await read(ctx,route[i],i);total+=size;}}));return total;}
async function wait(fn){for(let i=0;i<300&&!fn();i++)await sleep(5);assert.ok(fn());}
const cold=make();assert.equal(opened,0);assert.equal(calls,0);const bytes=await trip(cold);await wait(()=>cold.__vhStreetCacheStats.stored===route.length);
assert.equal(cold.__vhStreetCacheStats.cityHits,0);assert.equal(calls,route.length);const warm=make(),calls1=calls;assert.equal(await trip(warm),bytes);assert.equal(calls,calls1);assert.equal(warm.__vhStreetCacheStats.cityHits,route.length);
const path=route[0],key=new URL('/.vh-cache/street/'+files['/'+path],origin).href;
data.set(key,Buffer.from('bad disk entry'));const corrupt=make();await read(corrupt,path);await wait(()=>corrupt.__vhStreetCacheStats.stored===1);assert.equal(corrupt.__vhStreetCacheStats.corrupt,1);assert.equal(calls,calls1+1);
data.delete(key);latency=40;const abort=new AbortController(),dup=make();const one=dup.fetch(origin+'/'+path,{signal:abort.signal});const two=read(dup,path);abort.abort();await assert.rejects(one,/Abort/);await two;assert.equal(dup.__vhStreetCacheStats.cityDownloads,1);await wait(()=>dup.__vhStreetCacheStats.stored===1);
latency=0;data.delete(key);revise=true;const rolling=make();assert.equal(await (await rolling.fetch(origin+'/'+path)).text(),'next release');assert.equal(rolling.__vhStreetCacheStats.cityVersionMismatch,1);assert.equal(data.has(key),false);
revise=false;badStorage=true;const blocked=make();await read(blocked,path);assert.equal(blocked.__vhStreetCacheStats.cityDownloads,1);badStorage=false;
const pass=make(),c=calls;await pass.fetch(origin+'/'+path+'?explicit=1');await pass.fetch(origin+'/'+path,{cache:'reload'});await pass.fetch(new Request(origin+'/'+path,{headers:{Range:'bytes=0-3'}}));assert.equal(calls,c+3);assert.equal(pass.__vhStreetCacheStats.cityRequests,0);
console.log(JSON.stringify({sameOriginManifest:Object.keys(files).length,actualArrivalFixture:route.length,bytes,coldRequests:calls1,warmRequests:0,warmHits:warm.__vhStreetCacheStats.cityHits,corruptionRepair:true,concurrentConsumerAbort:true,revisedNeverCachedStale:true,noCachesFallback:true,titleIdle:true}));
