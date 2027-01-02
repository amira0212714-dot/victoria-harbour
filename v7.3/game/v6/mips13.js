// Persist only GPU-ready mip BYTES, never THREE objects or unversioned URLs.
// The source table belongs to the same release as vh-media.js. The toolchain ID
// covers the shipped KTX loader, Basis JS/WASM and THREE build; CI checks it.
const codec='d8aead56d9591c54-48a0ef319a28bf02-79ae97d781e10a56-16bae2fdbf699dff',version='vh-mips13-v1';
const enc=new TextEncoder(),dec=new TextDecoder(),limit=12*1024*1024;
const stats={hits:0,hitBytes:0,misses:0,invalid:0,readErrors:0,writeErrors:0,skippedForSpace:0,writes:0,queued:0,sourceLoads:0,decodeMs:0,readMs:0,joined:0};
let freeBudget=0;
let storage,writeChain=Promise.resolve(),writeDisabled=false,disabled=false;
export function finishMipWrites13(){return writeChain;}
function timed(p,ms){let tid;return Promise.race([p,new Promise((_,bad)=>{tid=setTimeout(()=>bad(Error('local mip storage timeout')),ms)})]).finally(()=>clearTimeout(tid));}
function store(){return storage??=timed(caches.open(version),1800).catch(e=>{disabled=true;throw e});}
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
function signature(T,loader,u){
 let id;const cfg=loader.workerConfig;
 try{id=globalThis.__vhTextureContentId13?.(u);if(!id||!cfg||!globalThis.caches||!globalThis.crypto?.subtle||disabled)return null;}catch{return null;}
 const caps=Object.keys(cfg).sort();if(!caps.length||!caps.every(k=>typeof cfg[k]==='boolean')||!caps.some(k=>cfg[k]))return null;
 return version+'/'+codec+'/'+T.REVISION+'/'+caps.map(k=>k+Number(cfg[k])).join('_')+'/'+id;
}
function validFormat(T,format){
 return [T.RGB_S3TC_DXT1_Format,T.RGBA_S3TC_DXT5_Format,T.RGB_ETC1_Format,T.RGB_ETC2_Format,T.RGBA_ETC2_EAC_Format,T.RGBA_BPTC_Format,T.RGBA_ASTC_4x4_Format,T.RGB_PVRTC_4BPPV1_Format,T.RGBA_PVRTC_4BPPV1_Format].includes(format)&&Number.isInteger(format);
}
function serial(T,key,t){
 if(!t?.isCompressedTexture||t.isCompressedArrayTexture||t.isCompressedCubeTexture||!validFormat(T,t.format)||t.type!==T.UnsignedByteType||!t.mipmaps?.length||t.mipmaps.length>16)return;
 let length=0;const sizes=[];
 for(const {width:w,height:h,data:d} of t.mipmaps){
  if(!Number.isInteger(w)||!Number.isInteger(h)||!w||!h||!(d instanceof Uint8Array)||!d.length)return;
  length+=d.byteLength;sizes.push([w,h,d.byteLength]);
 }
 if(length>limit)return;
 const desc=enc.encode(JSON.stringify([key,t.format,t.premultiplyAlpha,t.colorSpace,sizes])),head=new Uint8Array(4);
 new DataView(head.buffer).setUint32(0,desc.length,true);
 return new Blob([head,desc,...t.mipmaps.map(m=>m.data)]);
}
async function restore(T,key,res){
 const packed=await res.arrayBuffer(),v=new DataView(packed);
 if(v.byteLength<12||v.byteLength>limit+4096||await sha(packed)!==res.headers.get('vh-mip-sha256'))throw Error('mip checksum');
 const hn=v.getUint32(0,true);if(hn>3900||hn>v.byteLength-4)throw Error('mip header');
 const [stored,format,pma,space,sizes]=JSON.parse(dec.decode(new Uint8Array(packed,4,hn)));
 if(stored!==key||!validFormat(T,format)||!Array.isArray(sizes)||!sizes.length||sizes.length>16)throw Error('mip manifest');
 let pos=4+hn;
 const mipmaps=sizes.map(([width,height,n],i)=>{
  if(!Number.isInteger(n)||n<=0||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>8192||height>8192||pos+n>v.byteLength)throw Error('mip bounds');
  if(i&&(width!==Math.max(1,sizes[i-1][0]>>1)||height!==Math.max(1,sizes[i-1][1]>>1)))throw Error('mip chain');
  const data=new Uint8Array(packed,pos,n);pos+=n;return {width,height,data};
 });
 if(pos!==v.byteLength)throw Error('mip length');
 const t=new T.CompressedTexture(mipmaps,mipmaps[0].width,mipmaps[0].height,format,T.UnsignedByteType);
 t.minFilter=mipmaps.length===1?T.LinearFilter:T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
 t.generateMipmaps=false;t.colorSpace=space;t.premultiplyAlpha=pma;t.needsUpdate=true;
 stats.hitBytes+=v.byteLength;return t;
}
async function roomFor(bytes){
 // Leave space for saves, the originals and the optional fleet. No permissions
 // or persistent-storage prompt; quota failure only disables derivative writes.
 const storage=globalThis.navigator?.storage;
 if(!storage?.estimate)return true;
 if(freeBudget<bytes)try{
  const {quota,usage}=await timed(storage.estimate(),900);
  if(!Number.isFinite(quota)||!Number.isFinite(usage))return true;
  const headroom=Math.min(96*1024*1024,Math.max(24*1024*1024,quota*.04));
  freeBudget=Math.min(24*1024*1024,Math.max(0,quota-usage-headroom));
  if(freeBudget<bytes){stats.skippedForSpace++;writeDisabled=true;return false;}
 }catch{return true;}
 freeBudget-=bytes;return true;
}
function put(T,key,url,t){
 if(writeDisabled||disabled||!t.isCompressedTexture)return;
 // Capture decode state before the caller applies its material color space.
 // Only mip-array references are retained. Do not clone textures or GPU handles.
 const snapshot={isCompressedTexture:t.isCompressedTexture,isCompressedArrayTexture:t.isCompressedArrayTexture,isCompressedCubeTexture:t.isCompressedCubeTexture,type:t.type,format:t.format,premultiplyAlpha:t.premultiplyAlpha,colorSpace:t.colorSpace,mipmaps:t.mipmaps};
 // Queue references, not array copies. Game owns these live maps already. Limit
 // temporary checksum/serialization allocations to one map in flight.
 stats.queued++;
 writeChain=writeChain.then(async()=>{
  if(writeDisabled||disabled)return;
  const size=snapshot.mipmaps?.reduce((n,m)=>n+m.data.byteLength,0)||0;
  if(!size||size>limit||!await roomFor(size+4096))return;
  const blob=serial(T,key,snapshot);if(!blob)return;
  const buf=await blob.arrayBuffer(),digest=await sha(buf),s=await store();
  await timed(s.put(url,new Response(buf,{headers:{'vh-mip-sha256':digest}})),9000);stats.writes++;
 }).catch(()=>{stats.writeErrors++;writeDisabled=true;}).finally(()=>{stats.queued--});
}
export const mipStats13=()=>stats;
export async function loadMip13(T,loader,u,signal){
 globalThis.__vhMipStats13=stats;
 const sig=signature(T,loader,u),url=sig?new URL('/.vh-cache/'+sig,globalThis.location.origin).href:null;
 if(url){
  const t=performance.now();
  try{const s=await store(),response=await timed(s.match(url),1600);
   if(response)try{const fresh=await timed(restore(T,sig,response),4500);stats.hits++;return fresh;}catch{stats.invalid++}
  }catch{stats.readErrors++}finally{stats.readMs+=performance.now()-t;}
  stats.misses++;
 }
 // Original verified source path; an absent or incompatible cache is never a reason to withhold a texture.
 const r=await fetch(u,{signal});if(!r.ok)throw Error(u+' '+r.status);
 const bytes=await r.arrayBuffer(),t=performance.now();stats.sourceLoads++;
 let tex;try{tex=await loader._createTexture(bytes);}finally{stats.decodeMs+=performance.now()-t}
 if(url)put(T,sig,url,tex);return tex;
}
