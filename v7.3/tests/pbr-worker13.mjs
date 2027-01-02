// Actual ES module Worker endpoint using Node worker_threads Web Worker bridge; native
// IndexedDB/browser CSP are not present here. Checks transferable buffer, queued flush,
// recipe validation and source-equivalent normal maps on non-square/tiny edge sizes.
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {Worker} from 'node:worker_threads';
import {once} from 'node:events';import {T} from './engine.mjs';
import {bake13,planes13} from '../game/light/pbr-kernel13.mjs';
const s=await fs.readFile('light/game.js','utf8');
const wh=new URL('../game/light/pbr-worker13.mjs',import.meta.url).href;
const w=new Worker(`const {parentPort}=require('node:worker_threads');global.WorkerGlobalScope=class {};global.self=new WorkerGlobalScope();self.postMessage=(m,t)=>parentPort.postMessage(m,t);import(${JSON.stringify(wh)}).then(()=>{parentPort.on('message',data=>self.onmessage({data}));parentPort.postMessage({ready:true});});`,{eval:true});
async function send(x){const done=once(w,'message');w.postMessage(x);return (await done)[0];}
assert((await once(w,'message'))[0].ready);
const spec={id:'foo',pattern:'brushed_fine',catId:'metal',baseHex:'#aabbcc',baseRough:.4,baseMetal:1,ext:{}},st={id:'clean',wear:.04,dust:.02,scratch:.08,stain:.02,wet:0,ox:0,crack:0,roughAdd:0};
const r={spec,st,size:32,rgb:[.1,.3,.75]};const generated=await send({id:1,recipe:r});assert.equal(generated.kind,'generated');
assert.deepEqual(generated.bytes,bake13(r));assert.equal(planes13(generated.bytes,r.size).length,6);
assert.match((await send({id:2,recipe:{...r,size:0}})).error,/invalid/);
assert.equal((await send({id:3})).flushed,true);await w.terminate();
const fn=s.slice(s.indexOf('    function heightCanvasToNormalTexture('),s.indexOf('    function bake2048SkyscraperPBRTextures('));
let saved=null;
const document={createElement:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:i=>saved=i.data})})};
const normal=Function('document','THREE','enableSharpMipmaps',fn+';return heightCanvasToNormalTexture')(document,T,t=>t);
for(const [w,h] of [[1,1],[1,17],[23,1],[8,32],[71,59],[257,128]]){
 const src=Uint8ClampedArray.from({length:w*h*4},(_,i)=>i*74157%257),want=new Uint8ClampedArray(w*h*4);
 const get=(x,y)=>src[(((y+h)%h)*w+(x+w)%w)*4]/255;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const tl=get(x-1,y-1),t=get(x,y-1),tr=get(x+1,y-1),l=get(x-1,y),rr=get(x+1,y),bl=get(x-1,y+1),b=get(x,y+1),br=get(x+1,y+1);
  const dx=((tr+2*rr+br)-(tl+2*l+bl))*2.5,dy=((bl+2*b+br)-(tl+2*t+tr))*2.5,inv=1/Math.sqrt(dx*dx+dy*dy+1),i=(y*w+x)*4;
  want.set([Math.floor((-dx*inv*.5+.5)*255),Math.floor((-dy*inv*.5+.5)*255),Math.floor((inv*.5+.5)*255),255],i);
 }
 normal({width:w,height:h,getContext:()=>({getImageData:()=>({data:src})})});assert.deepEqual(saved,want);
}
console.log('PASS production Worker module transfer/flush/error; six wrapped Sobel pixel-oracle shapes including non-power-of-two rectangles.');
