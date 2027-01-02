// Local HTTP wrappers, genuine repository assets, WebCrypto SHA-256 and fresh document contexts.
// Default runner: Node VM with a persistent Cache Storage double. Optional --chromium uses
// real Chromium + Cache Storage where installed. No WebGL/GPU or public traffic.
// Usage: node street-cache12.integration.mjs [path/to/vh-media.js] [--chromium]
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const entry=process.argv.slice(2).find(a=>!a.startsWith('--'))||fileURLToPath(new URL('../game/vh-media.js',import.meta.url));
const useBrowser=process.argv.includes('--chromium');
const code=readFileSync(entry,'utf8');
const files=JSON.parse(code.match(/const files=(\{[^\n]+?\}),base=/)[1]);
const paths=[Object.keys(files).find(x=>x.endsWith('.glb')),Object.keys(files).find(x=>x.endsWith('.ktx2'))];
const payload=seed=>Buffer.from(Array.from({length:256*1024+seed},(_,i)=>(i*17+seed)&255));
const bodies=[...paths.map(p=>readFileSync(join(dirname(entry),p))),payload(23),payload(34)];
const sha=buf=>createHash('sha256').update(buf).digest('hex');
const ids=bodies.map(sha),calls={};
assert.deepEqual(ids.slice(0,2),paths.map(p=>files[p]),'two real assets match production wrapper hashes');
let origin,finish,worker,deadline;
const stages=['title','cold','warm','revised','corrupt','blocked','quota','badDelivery','retry','passThrough'];
const done=new Promise(resolve=>finish=resolve);
const cacheName='vh-verified-street-media-v1';
const serve=createServer(async(req,res)=>{
 const url=new URL(req.url,origin),p=url.pathname;
 res.setHeader('Cache-Control','no-store');
 if(p==='/'){
  res.setHeader('Content-Type','text/html');res.end(`<body><script>(async()=>{
   try{
    const result={},cases=${JSON.stringify(stages)};
    for(const stage of cases){
     result[stage]=await new Promise((resolve,reject)=>{const f=document.createElement('iframe'),t=setTimeout(()=>reject(Error('timeout '+stage)),12000);
      const cb=e=>{if(e.source!==f.contentWindow)return;removeEventListener('message',cb);f.remove();clearTimeout(t);e.data.error?reject(Error(e.data.error)):resolve(e.data);};
      addEventListener('message',cb);f.src='/frame?s='+stage;document.body.append(f);
     });
    }
    await fetch('/done',{method:'POST',body:JSON.stringify(result)});
   }catch(e){await fetch('/done',{method:'POST',body:JSON.stringify({error:e.message})});}
  })()</script>`);return;
 }
 const stage=url.searchParams.get('s');
 if(p==='/frame'){
  res.setHeader('Content-Type','text/html');
  const init=`
   const stage=${JSON.stringify(stage)},paths=${JSON.stringify(paths)},ids=${JSON.stringify(ids)};
   let opened=0;const realStore=caches;const open=realStore.open.bind(realStore);
   Object.defineProperty(window,'caches',{value:{async open(name){opened++;if(stage==='blocked')throw Error('private browsing');const db=await open(name);
    if(stage==='quota'){return {match:async()=>undefined,put:async()=>{throw new DOMException('full','QuotaExceededError')}}}return db;}}});
   const sleep=ms=>new Promise(r=>setTimeout(r,ms));
   const wait=async fn=>{for(let i=0;i<150;i++){if(fn())return;await sleep(10);}throw Error('timed out saving '+stage);};
   const hash=async r=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))].map(i=>i.toString(16).padStart(2,'0')).join('');
  `;
  const work=`try{
   const s=window.__vhStreetCacheStats, out={};
   if(stage==='title'){await sleep(120);out.opened=opened;}
   else if(stage==='cold'){const rr=await Promise.all([fetch(paths[0]),fetch(paths[0]),fetch(paths[1])]);out.hashes=await Promise.all(rr.map(hash));await wait(()=>s.stored===2);}
   else if(stage==='warm'||stage==='revised'){out.hashes=await Promise.all(paths.map(async p=>hash(await fetch(p))));if(stage==='revised')await wait(()=>s.stored===1);}
   else if(stage==='corrupt'){const db=await open('${cacheName}');await db.put('/.vh-cache/street/'+ids[2],new Response('bad bytes'));out.hash=await hash(await fetch(paths[0]));await wait(()=>s.stored===1);}
   else if(stage==='blocked'){out.hash=await hash(await fetch(paths[0]));}
   else if(stage==='quota'){out.hash=await hash(await fetch(paths[0]));await wait(()=>s.writeErrors===1);}
   else if(stage==='badDelivery'){try{await fetch(paths[0]);}catch(e){out.errorSeen=String(e).includes('checksum');}out.opened=opened;}
   else if(stage==='retry'){out.hash=await hash(await fetch(paths[0]));await wait(()=>s.stored===1);}
   else if(stage==='passThrough'){out.text=await (await fetch('/unmapped')).text();out.opened=opened;}
   parent.postMessage({...out,stats:{...s}},location.origin);
  }catch(e){parent.postMessage({error:stage+': '+e},location.origin);}`;
  res.end('<script>'+init+'</script><script src="/code?s='+stage+'"></script><script>(async()=>{'+work+'})()</script>');return;
 }
 if(p==='/code'){
  res.setHeader('Content-Type','application/javascript');
  const row=stage==='badDelivery'||stage==='retry'?3:['revised','corrupt'].includes(stage)?2:0;
  res.end(code.replace(/const files=\{[^\n]+?\},base="[^"]+"/,'const files='+JSON.stringify({[paths[0]]:ids[row],[paths[1]]:ids[1]})+',base="'+origin+'/wrapper/'+stage+'/"').replace('location.hostname!=="victoria-harbour-light.firmtruffle32.chatgpt.site"','location.hostname!=="127.0.0.1"'));return;
 }
 if(p.startsWith('/wrapper/')){
  const [, ,name,idJs]=p.split('/'),id=idJs.slice(0,-3),i=ids.indexOf(id);
  calls[name]=(calls[name]||0)+1;assert.ok(i>=0);res.setHeader('Content-Type','application/javascript');
  const b=name==='badDelivery'?Buffer.from('bad media bytes'):bodies[i];
  res.end('__vhData6('+JSON.stringify(id)+','+JSON.stringify(b.toString('base64'))+')');return;
 }
 if(p==='/done'){
  let m='';for await(const part of req)m+=part;res.end('OK');finish(JSON.parse(m));return;
 }
 if(p==='/unmapped'){res.end('passthrough');return;}
 res.statusCode=404;res.end();
});
// Execute the exact same HTML/HTTP fixture without a browser binary. Only the DOM
// script injector and origin-scoped Cache Storage are doubles, NOT SHA or transport.
async function runNode(){
 const cacheData=new Map(),result={};
 for(const stage of stages){
  const frame=await (await fetch(origin+'/frame?s='+stage)).text();
  const target=p=>new URL(p,origin).href;
  const ctx={document:{createElement:()=>({remove(){}}),head:{appendChild(tag){
   fetch(tag.src).then(r=>r.text()).then(js=>{vm.runInContext(js,ctx);tag.onload();}).catch(()=>tag.onerror());
  }}},caches:{async open(){return {async match(k){const b=cacheData.get(target(k));return b===undefined?undefined:new Response(b);},async put(k,r){cacheData.set(target(k),new Uint8Array(await r.arrayBuffer()));}};}},
  fetch:(p,o)=>fetch(target(p),o),location:new URL(origin+'/frame'),console,setTimeout,clearTimeout,performance,
  crypto:globalThis.crypto,Response,Uint8Array,URL,DOMException,atob};
  ctx.window=ctx;
  const scripts=[...frame.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)],page=vm.createContext(ctx);
  let resolve,reject;const answer=new Promise((a,b)=>{resolve=a;reject=b;});ctx.parent={postMessage:o=>o.error?reject(Error(o.error)):resolve(o)};
  for(const match of scripts){const src=match[1]?await (await fetch(target(match[1]))).text():match[2];vm.runInContext(src,page);}
  result[stage]=await answer;
 }
 return result;
}
const profile=mkdtempSync(join(tmpdir(),'vh-street-cache-test-'));
try{
 await new Promise(r=>serve.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+serve.address().port;
 if(useBrowser){worker=spawn(process.env.CHROMIUM||'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--no-first-run','--user-data-dir='+profile,origin+'/'],{stdio:'ignore'});
 worker.on('error',e=>finish({error:String(e)}));worker.on('exit',c=>finish({error:'Chromium exited '+c}));}else{runNode().then(finish,e=>finish({error:String(e)}));}
 deadline=setTimeout(()=>finish({error:'Browser timeout'}),30000);
 const r=await done;assert.ok(!r.error,r.error);
 assert.equal(r.title.opened,0);assert.equal(r.title.stats.requests,0);
 assert.deepEqual(Array.from(r.cold.hashes),[ids[0],ids[0],ids[1]]);assert.equal(r.cold.stats.joined,1);assert.equal(r.cold.stats.stored,2);
 assert.deepEqual(Array.from(r.warm.hashes),[ids[0],ids[1]]);assert.equal(r.warm.stats.hits,2);assert.equal(r.warm.stats.downloadedRawBytes,0);
 assert.deepEqual(Array.from(r.revised.hashes),[ids[2],ids[1]]);assert.equal(r.revised.stats.hits,1);
 assert.equal(r.corrupt.hash,ids[2]);assert.equal(r.corrupt.stats.corrupt,1);
 assert.equal(r.blocked.hash,ids[0]);assert.equal(r.blocked.stats.readErrors,1);
 assert.equal(r.quota.hash,ids[0]);assert.equal(r.quota.stats.writeErrors,1);
 assert.equal(r.badDelivery.errorSeen,true);assert.equal(r.badDelivery.stats.stored,0);assert.equal(r.retry.hash,ids[3]);
 assert.equal(r.passThrough.text,'passthrough');assert.equal(r.passThrough.opened,0);
 assert.deepEqual(calls,{cold:2,revised:1,corrupt:1,blocked:1,quota:1,badDelivery:1,retry:1});
 console.log(JSON.stringify({runner:useBrowser?'Chromium & native Cache Storage':'Node VM & persistent Cache Storage double, real HTTP and WebCrypto',paths,verified:Object.keys(r),observedWrapperRequests:{title:0,warm:0,...calls},coldRawBytes:r.cold.stats.downloadedRawBytes,warmRawBytes:r.warm.stats.downloadedRawBytes,warmCacheBytes:r.warm.stats.hitBytes},null,2));
}finally{
 clearTimeout(deadline);if(worker&&!worker.killed){const stopped=new Promise(ok=>worker.once('exit',ok));worker.kill();await Promise.race([stopped,new Promise(ok=>setTimeout(ok,800))]);}
 serve.closeAllConnections();serve.close();try{rmSync(profile,{recursive:true,force:true,maxRetries:2});}catch{}
}
