// Device-local derived data only. Browser eviction/private mode/quota cannot block gameplay.
// Stable slots replace obsolete records. A version+signature match is mandatory before decoding.
export const BYTE_LIMIT13=144*1024*1024, ENTRY_LIMIT13=144;
const dead=(ms,reject)=>setTimeout(()=>reject(Error('storage timeout')),ms);
export function openStore13(api=globalThis.indexedDB){
 if(!api)return Promise.resolve(null);
 return new Promise(resolve=>{
  let req,finished=false;
  const end=x=>{if(!finished){finished=true;clearTimeout(timer);resolve(x);}else x?.close?.();};
  const timer=setTimeout(()=>end(null),1200);
  try{req=api.open('vh-device-pbr-derived',1);}catch{end(null);return;}
  req.onupgradeneeded=()=>{const d=req.result,t=d.createObjectStore('maps',{keyPath:'slot'});t.createIndex('stamp','stamp');d.createObjectStore('meta');};
  req.onerror=req.onblocked=()=>end(null);
  req.onsuccess=()=>{
   const db=req.result;db.onversionchange=()=>db.close();
   const txn=(stores,mode,run)=>new Promise((res,rej)=>{
    let value,t;const timer=dead(1200,rej);try{
     t=db.transaction(stores,mode);run(t,v=>{value=v;});
     t.oncomplete=()=>{clearTimeout(timer);res(value)};
     t.onabort=t.onerror=()=>{clearTimeout(timer);rej(t.error||Error('storage transaction'));};
    }catch(e){clearTimeout(timer);rej(e);}
   });
   end({close:()=>db.close(),
    get:slot=>txn('maps','readonly',(t,save)=>{const q=t.objectStore('maps').get(slot);q.onsuccess=()=>save(q.result)}),
    put:record=>txn(['maps','meta'],'readwrite',(t,save)=>{
     const maps=t.objectStore('maps'),meta=t.objectStore('meta'),old=maps.get(record.slot),m=meta.get('budget');
     m.onsuccess=()=>{
      const prev=old.result;
      let {bytes=0,count=0}=m.result||{};bytes+=record.blob.size-(prev?.blob?.size||0);count+=prev?0:1;
      const finish=()=>{maps.put(record);meta.put({bytes,count},'budget');save(true)};
      if(bytes<=BYTE_LIMIT13&&count<=ENTRY_LIMIT13){finish();return}
      const c=maps.index('stamp').openCursor();c.onsuccess=()=>{const p=c.result;if(!p||bytes<=BYTE_LIMIT13&&count<=ENTRY_LIMIT13){finish();return}
       if(p.primaryKey!==record.slot){bytes-=p.value.blob.size;count--;p.delete();}p.continue();};
     };
    })
   });
  };
 });
}
// The generator writes four copies of scalar channels (RGB scalar + A=255). Pack
// only their independent components, channel-major; constant components cost one byte.
// Blob snapshots the compact planes before the worker transfers the original GPU bytes.
const HEADER13=27,COMPONENTS13=13;
export function compact13(bytes){
 const n=bytes.byteLength/24,stride=n*4;
 if(!Number.isInteger(n)||n<1)throw Error('invalid PBR data length');
 const plane=[0,1,2,3,stride,stride+1,stride+2,2*stride,3*stride,4*stride,5*stride,5*stride+1,5*stride+2];
 const hdr=new Uint8Array(HEADER13),parts=[hdr];hdr[0]=1;
 for(let c=0;c<COMPONENTS13;c++){
  const offset=plane[c],first=bytes[offset];let varying=0;
  const p=new Uint8Array(n);
  for(let i=0,k=offset;i<n;i++,k+=4){const v=bytes[k];p[i]=v;varying|=v^first;}
  hdr[1+c*2]=Number(!!varying);hdr[2+c*2]=first;
  if(varying)parts.push(p);
 }
 return new Blob(parts);
}
export function expand13(p,n){
 if(p.length<HEADER13||p[0]!==1)return null;
 const data=new Uint8ClampedArray(n*24),stride=n*4;
 const plane=[0,1,2,3,stride,stride+1,stride+2,2*stride,3*stride,4*stride,5*stride,5*stride+1,5*stride+2];
 let at=HEADER13;
 for(let c=0;c<COMPONENTS13;c++){
  const varying=p[1+c*2],fixed=p[2+c*2],offset=plane[c];
  if(varying>1||(varying&&at+n>p.length))return null;
  const scalar=c>=7&&c<=9,opaqueLast=c===6||c===12;
  if(scalar){
   if(varying){for(let i=0,k=offset;i<n;i++,k+=4){const v=p[at+i];data[k]=data[k+1]=data[k+2]=v;data[k+3]=255;}}
   else for(let k=offset;k<offset+stride;k+=4){data[k]=data[k+1]=data[k+2]=fixed;data[k+3]=255;}
  }else if(varying){for(let i=0,k=offset;i<n;i++,k+=4)data[k]=p[at+i];}
  else{for(let i=0,k=offset;i<n;i++,k+=4)data[k]=fixed;}
  if(opaqueLast)for(let i=0,k=offset+1;i<n;i++,k+=4)data[k]=255;
  if(varying)at+=n;
 }
 return at===p.length?data:null;
}
export async function encode13(bytes){
 if(typeof CompressionStream!=='function')return null;
 return new Response(compact13(bytes).stream().pipeThrough(new CompressionStream('gzip'))).blob();
}
export async function decode13(record,size){
 const n=size*size,max=HEADER13+COMPONENTS13*n;
 if(typeof DecompressionStream!=='function'||!(record?.blob instanceof Blob)||record.bytes!==n*24||record.blob.size>max+102400)return null;
 // Bound output; native gzip verifies its checksum; validate component flags and lengths.
 const reader=record.blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const data=new Uint8Array(max);let at=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;
  if(at+value.byteLength>max){await reader.cancel();return null;}data.set(value,at);at+=value.byteLength;}
  return expand13(data.subarray(0,at),n);
 }catch{return null;}finally{reader.releaseLock();}
}
