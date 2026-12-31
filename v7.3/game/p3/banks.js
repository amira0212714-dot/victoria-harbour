import {landscape} from './relief.js';
import {MeshoptDecoder as decoder} from '../p1/lib/mesh.js';
const here=name=>new URL(name,import.meta.url).href;
async function get(name,as='arrayBuffer'){
 const res=await fetch(here(name),{signal:AbortSignal.timeout?.(60000)});
 if(!res.ok)throw Error(name+' '+res.status);
 return res[as]();
}
export async function prepare(T,lite){
 const tier=lite?'lite':'max',tex=new T.TextureLoader(),legacy=(asset)=>"../p2/"+asset;
 const [manifest,core,glsl,ok,atlas,sign,base,baseCore,baseSign,terrain]=await Promise.all([get('manifest.json','json'),get('core.bin'),get('finish.glsl','text'),decoder.ready,loadImg('distant.webp'),loadImg(tier+'/sign.webp'),
   get(legacy('manifest.json'),'json'),get(legacy('core.bin')),loadImg(legacy(tier+'/sign.webp')),get('relief.bin')]);
 if(terrain.byteLength!==58*773*4)throw Error('Terrain length mismatch');
 manifest.plots=[...base.plots,...manifest.plots];
 manifest.chunks={...base.chunks,...manifest.chunks,legacy:base.chunks.core};
 const mapsFor=t=>t.legacy?'../p2/':'';
 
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
 const geom={...decode(baseCore,'legacy'),...decode(core,'core')};
 function texture(t){t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=lite?2:6;t.needsUpdate=true;return t};
 async function loadImg(path){
  const res=await get(path,'blob'),temp=URL.createObjectURL(res);
  try{return texture(await tex.loadAsync(temp))}
  finally{URL.revokeObjectURL(temp)}
 };
 const addr=(x,z)=>Math.round(x*1000)+'/'+Math.round(z*1000);
 const homes=new Set(manifest.plots.map(p=>addr(p.x,p.z)));
 const catalog=Object.fromEntries(manifest.models.map(m=>[m.key,{...m,photo:{value:atlas},mix:{value:0},nearest:Infinity,next:0}]));
 function mount({scene,renderer,ground,hkIsl,globals,maps}){
  const root=new T.Group();root.name='Victoria Harbour • P3';
  const sections=new Map(), active=new Set(),pictures=Object.values(catalog);
  const chunks=Array.from({length:7},(_,i)=>({name:'shop'+i,buildings:[],retry:0}));
  const buildings=manifest.plots.map((q,i)=>{
   if(q.z<0&&Math.abs(hkIsl.local(q.z)-q.z-420)>.01)throw Error('P3 offset');
   if(!sections.has(q.sector))sections.set(q.sector,{rows:[],dirty:true});
   const block=sections.get(q.sector);
   const b={...q,block,tex:catalog[q.key],tag:q.kind*1000+(i%997)+1,distance:{value:9999},near:false};
   block.rows.push(b);
   if(b.style>=0)chunks[b.style>>2].buildings.push(b);
   return b;
  });
  let loader,tick=0,jobs=0,clock=0;
  const loadK=()=>loader??=import('../p1/lib/ktx.js').then(({KTX2Loader})=>new KTX2Loader().setTranscoderPath(here('../p1/lib/')).setWorkerLimit(lite?1:2).detectSupport(renderer));
  const attrs='varying vec3 ps;varying vec3 pn;varying vec2 pt;varying vec4 pf;varying float pTag;\n';
  function material(b,type){
   const far=type===0,shop=type>=2;
   const m=new T.MeshStandardMaterial({roughness:.44,metalness:.23,envMapIntensity:shop?.67:.84});
   const t=b?.tex;
   const uniforms={pSun:globals.uDaylight,pDusk:globals.uSunsetGlow,pWeather:globals.uCloudCover,
    pAtlas:far?{value:atlas}:t.photo,pSign:{value:b?.extended?sign:baseSign},pSmall:{value:atlas},pStone:{value:maps.worn},pRough:{value:maps.wornR},pBrick:{value:maps.clock},
    pDistance:far?{value:9999}:b.distance,pLoaded:far?{value:0}:t.mix,pBase:{value:0},pDetail:{value:+(type===2)},
    pTile:{value:new T.Vector2((t?.cell||0)%12,Math.floor((t?.cell||0)/12))},
    pScale:{value:far?new T.Vector3(1,1,1):shop?new T.Vector3(b.w/28,b.y/9,b.d/28):new T.Vector3(b.s,b.s,b.s)},pCode:{value:shop?-b.tag:b?.tag||0}};
   m.name='P3/'+type+'/'+(b?.key||'tile');m.customProgramCacheKey=()=>('harbour.P3.'+Math.min(type,2));
   m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,uniforms);
    sh.vertexShader=attrs+(far?'attribute vec4 blockP3;attribute vec4 finishP1;':('uniform vec3 pScale;uniform float pCode;'+(shop?'attribute vec4 finishP1;':'')))+'\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npt=uv;pn=normal;'+(far?'ps=blockP3.xyz;pf=finishP1;pTag=blockP3.w;':'ps=position*pScale;pTag=pCode;pf='+(shop?'finishP1;':'vec4(0.);')));
    sh.fragmentShader=(far?'#define PACKED_FAR\n':'')+glsl+'\n'+sh.fragmentShader.replace('#include <map_fragment>',`
     vec3 pCol,pLight;float pR,pM;surfaceP1(pCol,pR,pM,pLight);diffuseColor.rgb=pCol;totalEmissiveRadiance+=pLight;
     if(pDetail>.5&&pDistance>44.0&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<smoothstep(44.,50.,pDistance))discard;
     `).replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pR,.075,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(pM,0.,1.);');
   };return m
  }
  function add(g,m,x,y,z,name,shadow=true){
   const o=new T.Mesh(g,m);o.name=name;o.castShadow=shadow;o.receiveShadow=true;o.userData.p1Block=true;
   o.position.set(x,y,z);o.matrixAutoUpdate=false;root.add(o);o.updateMatrix();o.updateMatrixWorld(true);return o
  }
  // Batch static, distant architecture by map sector. On a distance change only
  // the index list for the affected sector changes, not the vertex data.
  const packedMaterial=material(null,0);
  const skirt=b=>'p'+b.style+(b.extended?'r':'s');
  function compact(c){
   const g=c.mesh.geometry,ia=g.index.array;
   let p=c.fixed;
   for(const b of c.rows){
     if(b.sill&&!b.close){ia.set(b.sill,p);p+=b.sill.length}
     if(!b.near){ia.set(b.far,p);p+=b.far.length}
   }
   g.setDrawRange(0,p);g.index.needsUpdate=true;c.dirty=false;
  }
  function batch(c){
   let n=0,t=0;
   for(const b of c.rows){
    for(const g of [geom[b.key+'f'],geom[skirt(b)]]){
     if(!g)continue;n+=g.attributes.position.count;t+=g.index.count
    }
   }
   const buf=new Float32Array(n*16),ix=new Uint32Array(t);
   let base=0,q=0;
   function append(b,shell){
    const g=geom[shell?skirt(b):b.key+'f'];
    const v=g.attributes.position.data,raw=v.array;
    const {turn,s,w,d,y,x,z}=b,rot=shell?0:turn,co=[1,0,-1,0][rot],si=[0,1,0,-1][rot];
    const sx=shell?w/28:s,sy=shell?y/9:s,sz=shell?d/28:s,cell=b.tex.cell;
    for(let i=0;i<v.count;i++){
     const j=i*v.stride,l=(base+i)*16;
     const u=raw[j]*sx,h=raw[j+1]*sy,a=raw[j+2]*sz;
     buf[l]=x+co*u+si*a;buf[l+1]=(shell?0:y)+h;buf[l+2]=z-si*u+co*a;
     buf[l+3]=co*raw[j+3]+si*raw[j+5];buf[l+4]=raw[j+4];buf[l+5]=-si*raw[j+3]+co*raw[j+5];
     if(shell){
      buf[l+6]=raw[j+6];buf[l+7]=raw[j+7];
      for(let f=8;f<12;f++)buf[l+f]=raw[j+f];
     }else{
      buf[l+6]=((cell%12)+(4+248*raw[j+6])/256)/12;
      buf[l+7]=(Math.floor(cell/12)+(4+248*raw[j+7])/256)/12;
     }
     buf[l+12]=u;buf[l+13]=h;buf[l+14]=a;buf[l+15]=shell?-b.tag:b.tag;
    }
    const ii=g.index.array;
    if(shell&&b.extended)b.sill=ii.map(i=>i+base);else if(shell){for(let i=0;i<ii.length;i++)ix[q++]=ii[i]+base}
    else b.far=ii.map(i=>i+base);
    base+=v.count
   }
   for(const b of c.rows)if(b.style>=0)append(b,true);
   c.fixed=q;
   for(const b of c.rows)append(b,false);
   const g=new T.BufferGeometry(),v=new T.InterleavedBuffer(buf,16);
   for(const [k,n,l]of [['position',3,0],['normal',3,3],['uv',2,6],['finishP1',4,8],['blockP3',4,12]])g.setAttribute(k,new T.InterleavedBufferAttribute(v,n,l));
   g.setIndex(new T.BufferAttribute(ix,1).setUsage(T.DynamicDrawUsage));g.computeBoundingSphere();
   c.mesh=add(g,packedMaterial,0,ground,0,'Harbour / '+c.rows[0].sector);
   compact(c)
  }
  for(const c of sections.values())batch(c);
  // Share each civic podium's arcade, fascia, mullions and plinth in one draw.
  function foyer(b) {
   const {w,d,y,kind}=b,base=kind===6?1.05:0,top=y+.05,height=top-base;
   const list=[];
   function part(x,h,z,width,thick,depth,tint){list.push([x,h,z,width,thick,depth,tint])}
   const sill=kind===6?0xa5afb0:0xbf987a, frame=kind===6?0x8a9ba2:0xb69b7e;
   part(0,base+.14,0,w-.18,.32,d-.15,sill);
   part(0,top-.18,0,w-.1,.36,d-.08,sill);
   part(0,top-.49,0,w-.36,.18,d-.37,0x25323a);
   part(0,base+height*.5,0,w-1.38,height-.4,d-1.42,kind===6?0x2e5667:0x34434b);
   for(const sign of [-1,1]){
    const count=Math.round(w/1.55),side=Math.round(d/1.5);
    for(let i=0;i<=count;i++){
     const x=(w-1.2)*(i/count-.5);
     part(x,base+height*.5,sign*(d*.5-.66),.072,height-.44,.14,frame);
     if(i%3===0)part(x,base+height*.5,sign*(d*.5-.30),.23,height-.33,.26,sill)
    }
    for(let i=0;i<=side;i++)part(sign*(w*.5-.64),base+height*.5,(d-1.38)*(i/side-.5),.14,height-.43,.092,frame);
    part(0,top-1.07,sign*(d*.5-.34),w-.57,.084,.52,0x748086);
    part(0,top-1.23,sign*(d*.5-.48),8.1,.085,.75,sill);
   }
   const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({roughness:.32,metalness:.34}),list.length);
   const matrix=new T.Matrix4(),color=new T.Color();
   list.forEach(([x,h,z,u,v,t,c],i)=>{mesh.setMatrixAt(i,matrix.makeScale(u,v,t).setPosition(x,h,z));mesh.setColorAt(i,color.setHex(c))});
   mesh.position.set(b.x,ground,b.z);mesh.name=b.label+' / 門廊';mesh.receiveShadow=true;mesh.castShadow=true;mesh.userData.p1Block=true;
   root.add(mesh);
  }
  for(const b of buildings)if(b.kind===6||b.kind===8)foyer(b);
  for(const k of Object.keys(geom))if(k.endsWith('f')||k.endsWith('r'))delete geom[k];
  function baseLayer(b,show){
    if(show===!!b.close)return;
    if(!b.lower){
      const m=add(geom['p'+b.style+'s'],material(b,3),b.x,ground,b.z,'柱廊 / '+b.model);
      m.scale.set(b.w/28,b.y/9,b.d/28);m.updateMatrix();m.updateMatrixWorld(true);b.lower=m;
    }
    b.lower.visible=b.close=show;b.block.dirty=true
  }
  function tower(b,value){
   if(value===b.near)return;
   if(value&&!b.body){
    b.body=add(geom[b.key],material(b,1),b.x,ground+b.y,b.z,b.label||b.model);
    b.body.scale.setScalar(b.s);b.body.rotation.y=b.turn*Math.PI/2;b.body.updateMatrix();b.body.updateMatrixWorld(true)
   }
   b.near=value;b.body.visible=value;b.block.dirty=true
  }
  function detail(b,c){
   if(!b.shop){
    b.shop=add(c.meshes['p'+b.style+'n'],material(b,2),b.x,ground,b.z,'街道 / '+b.key,false);
    b.shop.scale.set(b.w/28,b.y/9,b.d/28);b.shop.updateMatrix();b.shop.updateMatrixWorld(true)
   }
   b.shop.visible=b.distance.value<50
  }
  function open(c){
   if(!c.job&&!c.meshes&&clock>=c.retry){
    c.job=get((+c.name.slice(4)<4?'../p2/':'')+c.name+'.bin').then(buf=>{
     c.meshes=decode(buf,c.name);
     for(const b of c.buildings)if(b.distance.value<60)detail(b,c)
    }).catch(e=>{c.retry=clock+12000;console.warn('P3 street',e)}).finally(()=>{c.job=null})
   }
   return c.job
  }
  async function improve(t){
   let timer,expired=false;t.busy=true;jobs++;
   try{
    let map;
    try{
     const k=await loadK(),ready=k.loadAsync(here(mapsFor(t)+tier+'/'+t.key+'.ktx2'));
     const late=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error('KTX timeout'))},15000)});
     ready.then(m=>{if(expired)m.dispose()},()=>{});
     map=texture(await Promise.race([ready,late]))
    }catch{map=await loadImg(mapsFor(t)+'fallback/'+t.key+'.webp')}
    if(t.nearest>=496)map.dispose();else{t.photo.value=map;t.mix.value=0;t.start=clock;active.add(t)}
   }catch(e){t.next=clock+14000;console.warn('P3 photo',e)}
   finally{clearTimeout(timer);t.busy=false;jobs--}
  }
  let lastX=Infinity,lastY=Infinity,lastZ=Infinity;
  function update(cam,force=false){
   tick++;clock=performance.now();
   for(const t of active)if(t.mix.value<1)t.mix.value=Math.min(1,(clock-t.start)/360);
   const moved=force||Math.abs(lastX-cam.x)+Math.abs(lastY-cam.y)+Math.abs(lastZ-cam.z)>.12||tick%30===0;
   if(moved){
    lastX=cam.x;lastY=cam.y;lastZ=cam.z;
    for(const t of pictures)t.nearest=Infinity;
    for(const b of buildings){
     const x=Math.max(0,Math.abs(cam.x-b.x)-b.w*.5),z=Math.max(0,Math.abs(cam.z-b.z)-b.d*.5),y=Math.max(0,cam.y-ground-b.h);
     const d=Math.sqrt(x*x+y*y+z*z);b.distance.value=d;b.tex.nearest=Math.min(b.tex.nearest,d);
     tower(b,d<300||(b.near&&d<304));
     if(b.sill)baseLayer(b,d<132||(b.close&&d<140));
     if(d>510&&b.body){root.remove(b.body);b.body.material.dispose();b.body=null}
     if(d>220&&b.lower){root.remove(b.lower);b.lower.material.dispose();b.lower=null}
     if(b.shop)b.shop.visible=d<50
    }
    for(const c of sections.values())if(c.dirty)compact(c);
    for(const c of chunks){
     let min=1e6;
     for(const b of c.buildings){min=Math.min(min,b.distance.value);if(b.distance.value<52&&c.meshes&&!b.shop)detail(b,c)}
     if(min<104)open(c);
     if(min>162&&c.meshes){
      for(const b of c.buildings)if(b.shop){root.remove(b.shop);b.shop.material.dispose();b.shop=null}
      for(const g of Object.values(c.meshes))g.dispose();c.meshes=null
     }
    }
    for(const t of active)if(t.nearest>445){t.photo.value.dispose();t.photo.value=atlas;t.mix.value=0;active.delete(t)}
   }
   if(jobs<(lite?1:2)&&tick%3===1){
    let best=null,dist=380;
    for(const t of pictures)if(!t.busy&&!active.has(t)&&clock>=t.next&&t.nearest<dist){best=t;dist=t.nearest}
    if(best){
     const cap=lite?32:54;
     if(active.size+jobs>=cap){
      let end=null;
      for(const t of active)if(t.nearest>dist+22&&(!end||t.nearest>end.nearest))end=t;
      if(!end)return;
      end.photo.value.dispose();end.photo.value=atlas;end.mix.value=0;active.delete(end);
     }
     improve(best)
    }
   }
  }
  scene.add(root);root.updateMatrixWorld(true);
  async function preload(cam){update(cam,true);await Promise.all(chunks.map(c=>c.job).filter(Boolean));update(cam,true)}
  return {root,preload,update,buildings,sections,active,chunks};
 }
 return {mount,land:(...args)=>landscape(T,...args,terrain),has:(x,z)=>homes.has(addr(x,z)),manifest}
}
