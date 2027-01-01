import {rooms74} from './interiors.js';
import {finish} from './facade.js';
import {MeshoptDecoder as decoder} from '../p1/lib/mesh.js';
const here=name=>new URL(name,new URL("../p1/",import.meta.url)).href;
async function get(name,as='arrayBuffer'){
 const res=await fetch(here(name),{signal:AbortSignal.timeout?.(30000)});
 if(!res.ok)throw Error(name+' '+res.status);
 return res[as]();
}
export async function prepare(T,lite){
 const tier=lite?'lite':'max',tex=new T.TextureLoader(),tiny=new Map();
 const [manifest,core,glsl]=await Promise.all([get('manifest.json','json'),get('core.bin'),get('../light/central.glsl','text'),decoder.ready]);
 function decode(buf,chunk){
  const out={};
  for(const {id,n,ic,stride,off,v,i}of manifest.chunks[chunk]){
   const raw=new Uint8Array(n*stride*4),ix=new Uint8Array(ic*4);
   decoder.decodeVertexBuffer(raw,n,stride*4,new Uint8Array(buf,off,v));
   decoder.decodeIndexBuffer(ix,ic,4,new Uint8Array(buf,off+v,i));
   const data=new T.InterleavedBuffer(new Float32Array(raw.buffer),stride),g=new T.BufferGeometry();
   for(const [k,len,start]of [['position',3,0],['normal',3,3],['uv',2,6],['finishP1',4,8]]){
    if(start<stride)g.setAttribute(k,new T.InterleavedBufferAttribute(data,len,start));
   }
   g.setIndex(new T.BufferAttribute(new Uint32Array(ix.buffer),1));g.computeBoundingSphere();out[id]=g;
  }
  return out;
 }
 const geom=decode(core,'core');
 const texture=t=>{t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=lite?2:6;t.needsUpdate=true;return t};
 const getWeb=async path=>{
  const res=await get(path,'blob'),temp=URL.createObjectURL(res);
  try{return texture(await tex.loadAsync(temp))}
  finally{URL.revokeObjectURL(temp)}
 };
 await Promise.all(manifest.models.map(async b=>tiny.set(b.key,await getWeb('atlas/'+b.key+'.webp'))));
 const sign=await getWeb(tier+'/sign.webp');
 const names=new Set(manifest.models.map(b=>Math.round(b.x*1000)));
 function mount({scene,renderer,hkIsl,ground,globals,maps}){
  const root=new T.Group();root.name='P1 • Central to Admiralty';scene.add(root);
  const blocks={},buildings=[];
  let queue=0,ktx,clock=0;
  const loadK=()=>ktx??=import('../p1/lib/ktx.js').then(({KTX2Loader})=>new KTX2Loader().setTranscoderPath(here('lib/')).setWorkerLimit(lite?1:2).detectSupport(renderer));
  const palette=[0x496477,0x596e78,0x516566,0x67737a,0x565e66,0x3a6464];
  function mat(b,kind){
   let tower=kind===0;
   const m=new T.MeshStandardMaterial({roughness:.38,metalness:.32,envMapIntensity:tower?.82:.62,side:T.FrontSide});
   const u={pSun:globals.uDaylight,pDusk:globals.uSunsetGlow,pWeather:globals.uCloudCover,
    pAtlas:b.atlas,pSign:{value:sign},pStone:{value:maps.worn},pRough:{value:maps.wornR},pGlass:{value:new T.Color(palette[b.style])},
    pDistance:b.distance,pSeed:{value:b.number},pBase:{value:b.base},pIsTower:{value:+tower},pDetail:{value:+(kind===2)}};
   m.customProgramCacheKey=()=>tower?'vh01.tower':'vh01.street';
   m.name='P1/'+b.key+'/'+kind;
   m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,u);
    sh.vertexShader='varying vec3 ps;varying vec3 pn;varying vec2 pt;varying vec4 pf;\n'+(tower?'':'attribute vec4 finishP1;\n')+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nps=position;pn=normal;pt=uv;pf='+(tower?'vec4(0.);':'finishP1;'));
    sh.fragmentShader=rooms74+glsl+'\n'+sh.fragmentShader
     .replace('#include <map_fragment>', `
      vec3 pCol,pEmit;float pR,pM;surfaceP1(pCol,pR,pM,pEmit,normalize(vViewPosition)*mat3(viewMatrix),cameraPosition-vViewPosition*mat3(viewMatrix),normalize(vNormal)*mat3(viewMatrix));
      diffuseColor.rgb=pCol;totalEmissiveRadiance+=pEmit;
      if(pDetail>.5 && pDistance>44.0){
       float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
       if(threshold<smoothstep(44.,50.,pDistance))discard;
      }
     `)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pR,.07,1.);')
     .replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(pM,0.,1.);');
    finish(sh,maps,tower?'tower':'street');
   };
   return m
  }
  function add(b,g,k){
   const o=new T.Mesh(g,mat(b,k));o.name=b.model+' / '+['tower','podium','street'][k];o.userData.p1Block=true;o.receiveShadow=true;o.castShadow=k!==2;
   o.position.set(b.x,ground,b.z);o.updateMatrix();o.matrixAutoUpdate=false;root.add(o);o.updateMatrixWorld(true);return o;
  }
  for(const [number,row] of manifest.models.entries()){
   const b={...row,number,distance:{value:9999},atlas:{value:tiny.get(row.key)}};
   if(Math.abs(hkIsl.local(b.z)-b.z-420)>.01)throw Error('Map offset');
   b.body=add(b,geom[b.key+'f'],0);b.lower=add(b,geom[b.key+'s'],1);
   buildings.push(b);(blocks[b.block]??={id:b.block,list:[]}).list.push(b)
  }
  function near(c){
   if(c.job||c.ready||clock<(c.retry||0))return c.job;
   return c.job=get(c.id+'.bin').then(data=>{
    const g=decode(data,c.id);
    for(const b of c.list){if(b.replaced6)continue;b.shop=add(b,g[b.key+'n'],2);b.shop.visible=b.distance.value<50}
    c.ready=true;
   }).catch(e=>{c.retry=clock+600;console.warn('P1 street',e)}).finally(()=>{c.job=null})
  }
  async function improve(b){
   b.busy=true;queue++;
   let timer,expired=false;
   try{
    let t;
    try{
      const k=await loadK();
      
      const pending=k.loadAsync(here(tier+'/'+b.key+'.ktx2'));
      const cutoff=new Promise((_,rej)=>{timer=setTimeout(()=>{expired=true;rej(Error('texture decode timeout'))},13000)});
      pending.then(t=>{if(expired)t.dispose()},()=>{});
      t=texture(await Promise.race([pending,cutoff]));
    }catch{t=await getWeb(tier+'/'+b.key+'.webp')}
    if(b.replaced6||b.distance.value>610)t.dispose();
    else{b.large=t;b.atlas.value=t}
   }catch(e){b.retry=clock+900;console.warn('P1 paint',e)}
   finally{clearTimeout(timer);b.busy=false;queue--}
  }
  function update(cam){
   ++clock;
   let best=null,range=1e6;
   for(const b of buildings){
    const d=Math.hypot(Math.max(0,Math.abs(cam.x-b.x)-b.width*.5),Math.max(0,Math.abs(cam.z-b.z)-b.depth*.5),Math.max(0,cam.y-ground-b.height));
    b.distance.value=d;
    if(b.replaced6)continue;
    if(d<300)b.body.geometry=geom[b.key];else if(d>=305)b.body.geometry=geom[b.key+'f'];
    b.lower.visible=true;
    if(b.shop)b.shop.visible=d<50;
    if(b.large&&d>610){b.atlas.value=tiny.get(b.key);b.large.dispose();b.large=null}
    if(!b.large&&!b.busy&&clock>=(b.retry||0)&&d<460&&d<range){range=d;best=b}
   }
   if(best&&queue<(lite?1:2)&&clock%3===1)improve(best);
   for(const c of Object.values(blocks)){
    const d=Math.min(...c.list.filter(b=>!b.replaced6).map(b=>b.distance.value));
    if(d<98&&!c.ready)near(c);
    if(d>158&&c.ready){
     for(const b of c.list){if(!b.shop)continue;root.remove(b.shop);b.shop.geometry.dispose();b.shop.material.dispose();b.shop=null}
     c.ready=false
    }
   }
  }
  const preload=async p=>{update(p);await Promise.all(Object.values(blocks).map(c=>c.job).filter(Boolean));update(p)};
  function replaceBOC(b){
   if(b.key!=='boc'||!buildings.includes(b))throw Error('unexpected Central landmark');
   replaceZone([b]);
  }
  function replaceZone(rows){
   for(const b of rows){
    if(b.replaced6)continue;
    b.replaced6=true;
    for(const key of ['body','lower','shop']){
     const o=b[key];if(!o)continue;
     o.visible=false;o.removeFromParent();o.material.dispose();b[key]=null;
    }
    if(b.large){b.atlas.value=tiny.get(b.key);b.large.dispose();b.large=null}
   }
  }
  return {update,preload,root,buildings,replaceBOC,replaceZone,loadK}
 }
 return {mount,plot:(x,z)=>manifest.models.some(b=>Math.abs(x-b.x)<.01&&Math.abs(z-b.z)<.01),has:x=>names.has(Math.round(x*1000)),tier}
}
