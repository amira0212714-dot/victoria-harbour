import {bridge74} from '../v7/landmarks74.js';
import {rooms74} from './interiors.js';
import {finish} from './facade.js';
import {landscape} from '../p3/relief.js';
import {cityViews} from './visibility.js';
import {MeshoptDecoder as decoder} from '../p1/lib/mesh.js';
const here=name=>new URL(name,new URL('../p3/',import.meta.url)).href;
async function get(name,as='arrayBuffer'){
 const res=await fetch(here(name),{signal:AbortSignal.timeout?.(60000)});
 if(!res.ok)throw Error(name+' '+res.status);
 return res[as]();
}
export async function prepare(T,lite){
 const tier=lite?'lite':'max',tex=new T.TextureLoader(),legacy=(asset)=>"../p2/"+asset;
 const [manifest,core,glsl,ok,atlas,sign,base,baseCore,baseSign,terrain]=await Promise.all([get('manifest.json','json'),get('core.bin'),get('../light/finish.glsl','text'),decoder.ready,loadImg('distant.webp'),loadImg(tier+'/sign.webp'),
   get(legacy('manifest.json'),'json'),get(legacy('core.bin')),loadImg(legacy(tier+'/sign.webp')),get('relief.bin')]);
 if(terrain.byteLength!==58*773*4)throw Error('Terrain length mismatch');
 const colors7=new Map();
 try{for(const [x,z,c,d]of await get('../v7/coats.json','json'))colors7.set(x+':'+z,[c,d])}catch(e){console.warn('Default coats',e)}
 // The two surveys overlap here. HK-C4 has its own dual-key replacement.
 manifest.plots=[...base.plots.filter(b=>!(b.key==='b3657415673'&&Math.abs(b.x-398.9908)<.001&&Math.abs(b.z+1216.6735)<.001)),...manifest.plots];
 manifest.chunks={...base.chunks,...manifest.chunks,legacy:base.chunks.core};
 const mapsFor=t=>t.legacy?'../p2/':'';
 
 function decode(buf,chunk){
  const out={};
  for(const {id,n,ic,stride,off,v,i}of manifest.chunks[chunk]){
   const raw=new Uint8Array(n*stride*4),ix=new Uint8Array(ic*4);
   decoder.decodeVertexBuffer(raw,n,stride*4,new Uint8Array(buf,off,v));
   decoder.decodeIndexBuffer(ix,ic,4,new Uint8Array(buf,off+v,i));
   const floats=new Float32Array(raw.buffer),data=new T.InterleavedBuffer(floats,stride),g=new T.BufferGeometry();
   let indices=new Uint32Array(ix.buffer);
   if(/^p\d+n$/.test(id)&&stride===12){
    // Omit the old plain stock boxes and projecting sign faces, keep doors.
    let write=0;
    for(let k=0;k<indices.length;k+=3){
     const j=indices[k]*stride;
     const kind=floats[j+11];
     let omit=kind===1||kind===4||kind===6;
     for(let t=0;omit&&t<3;t++){
      const idx=indices[k+t]*stride,side=Math.min(Math.abs(floats[idx]),Math.abs(floats[idx+2])),r=Math.max(Math.abs(floats[idx]),Math.abs(floats[idx+2])),y=floats[idx+1];
      omit=kind===6?r>=13.001&&r<=13.27&&y>=1.14&&y<=3.41:side>=1.31&&side<=1.52&&y>=2.89&&y<=3.59
     }
     if(omit)continue;
     indices[write++]=indices[k];indices[write++]=indices[k+1];indices[write++]=indices[k+2]
    }
    indices=indices.subarray(0,write);
    for(let j=0;j<floats.length;j+=stride){
     const r=Math.max(Math.abs(floats[j]),Math.abs(floats[j+2]));
     if(floats[j+11]===6&&Math.abs(r-12.907)<.002)floats[j+11]=2;
     if(floats[j+11]===4&&floats[j+1]>4)floats[j+11]=8
    }
   }
   for(const [k,len,start]of [['position',3,0],['normal',3,3],['uv',2,6],['finishP1',4,8]]){
    if(start<stride)g.setAttribute(k,new T.InterleavedBufferAttribute(data,len,start));
   }
   g.setIndex(new T.BufferAttribute(indices,1));g.computeBoundingSphere();out[id]=g;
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
 function mount({scene,renderer,ground,hkIsl,globals,maps,sharedK}){
  const root=new T.Group();root.name='Victoria Harbour • P4';
  const city=cityViews(T),occluders=[];city.catalog(geom);
  const sectors=new Map(),sections=new Map(), active=new Set(),pictures=Object.values(catalog);
  const chunks=Array.from({length:7},(_,i)=>({name:'shop'+i,buildings:[],retry:0}));
  const buildings=manifest.plots.map((q,i)=>{
   if(q.z<0&&Math.abs(hkIsl.local(q.z)-q.z-420)>.01)throw Error('P3 offset');
   if(!sectors.has(q.sector))sectors.set(q.sector,{rows:[],dirty:true});
   const block=sectors.get(q.sector);
   const b={...q,block,tex:catalog[q.key],tag:q.kind*1000+(i%997)+1,distance:{value:9999},near:false};
   block.rows.push(b);
   if(b.style>=0)chunks[b.style>>2].buildings.push(b);
   return b;
  });
  const tstC3=new Set(buildings.filter(b=>(b.key==='b3611617964'&&b.x===40&&b.z===92)||(b.key==='b3630715633'&&b.x===73.1559&&b.z===87.2816)));
  const hkC3=new Set(buildings.filter(b=>(b.key==='b3479515799'&&b.x===-545.093&&b.z===-1292.2591)||(b.key==='b3416316112'&&b.x===-542&&b.z===-1330)));
  const staged=new Set();
  let loader,tick=0,jobs=0,clock=0;
  const loadK=sharedK||(()=>loader??=import('../p1/lib/ktx.js').then(({KTX2Loader})=>new KTX2Loader().setTranscoderPath(here('../p1/lib/')).setWorkerLimit(lite?1:2).detectSupport(renderer)));
  const room7={value:atlas},indoor7={value:0};
  function setNight7(t){if(t){room7.value=t;indoor7.value=1}}
  const attrs='varying vec3 ps;varying vec3 pn;varying vec2 pt;varying vec4 pf;varying float pTag;\n';
  function material(b,type){
   const far=type===0,shop=type>=2;
   const m=new T.MeshStandardMaterial({roughness:.44,metalness:.23,envMapIntensity:shop?.67:.84});
   const t=b?.tex;
   const [coat,district]=colors7.get(b?.x+':'+b?.z)||[-1,0];
   const uniforms={pPaint7:{value:new T.Vector2(coat,district)},pSun:globals.uDaylight,pDusk:globals.uSunsetGlow,pWeather:globals.uCloudCover,
    pAtlas:far?{value:atlas}:t.photo,pSign:{value:b?.extended?sign:baseSign},pSmall:{value:atlas},pStone:{value:maps.worn},pRough:{value:maps.wornR},pBrick:{value:maps.clock},
    pDistance:far?{value:9999}:b.distance,pLoaded:far?{value:0}:t.mix,pBase:{value:0},pDetail:{value:+(type===2)},
    pTile:{value:new T.Vector2((t?.cell||0)%12,Math.floor((t?.cell||0)/12))},
    pScale:{value:far?new T.Vector3(1,1,1):shop?new T.Vector3(b.w/28,b.y/9,b.d/28):new T.Vector3(b.s,b.s,b.s)},pCode:{value:shop?-b.tag:b?.tag||0}};
   m.name='P3/'+type+'/'+(b?.key||'tile');m.customProgramCacheKey=()=>('harbour.P3.'+Math.min(type,2));
   m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,uniforms);
    sh.vertexShader=attrs+(far?'attribute vec4 blockP3;attribute vec4 finishP1;':('uniform vec3 pScale;uniform float pCode;'+(shop?'attribute vec4 finishP1;':'')))+'\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npt=uv;pn=normal;'+(far?'ps=blockP3.xyz;pf=finishP1;pTag=blockP3.w;':'ps=position*pScale;pTag=pCode;pf='+(shop?'finishP1;':'vec4(0.);')));
    sh.fragmentShader=(far?'#define PACKED_FAR\n':rooms74)+glsl+'\n'+sh.fragmentShader.replace('#include <map_fragment>',`
     vec3 pCol,pLight;float pR,pM;surfaceP1(pCol,pR,pM,pLight,normalize(vViewPosition)*mat3(viewMatrix),cameraPosition-vViewPosition*mat3(viewMatrix),normalize(vNormal)*mat3(viewMatrix));diffuseColor.rgb=pCol;totalEmissiveRadiance+=pLight;
     if(pDetail>.5&&pDistance>44.0&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<smoothstep(44.,50.,pDistance))discard;
     `).replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pR,.075,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=clamp(pM,0.,1.);');
    finish(sh,maps,far?'far':shop?'street':'tower');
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
     if(b.tstSill&&!b.replaced6){ia.set(b.tstSill,p);p+=b.tstSill.length}
     if(b.c3Sill&&!b.replaced6){ia.set(b.c3Sill,p);p+=b.c3Sill.length}
     if(b.gridSill&&!b.replaced6){ia.set(b.gridSill,p);p+=b.gridSill.length}
     if(b.sill&&!b.close&&!b.replaced6){ia.set(b.sill,p);p+=b.sill.length}
     if(!b.near&&!b.replaced6){ia.set(b.far,p);p+=b.far.length}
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
   const buf=new Float32Array(n*16),ix=new Uint16Array(t),fixed=[],movable=[];if(n>=65535)throw Error("Index overflow");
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
    const span=new Uint16Array(ii.length);
    for(let j=0;j<ii.length;j++)span[j]=ii[j]+base;
    const part=city.piece(b,shell,span,buf,ground);
    if(shell&&hkC3.has(b)){b.c3Sill=span;b.leftPart=part}
    else if(shell&&tstC3.has(b)){b.tstSill=span;b.leftPart=part}
    else if(shell&&!b.extended&&((Math.abs(b.x-43)<250&&Math.abs(b.z-68)<250)||(Math.abs(b.x+506.9)<250&&Math.abs(b.z+1297.6)<250))){b.gridSill=span;b.leftPart=part}
    else if(shell&&!b.extended){fixed.push(part);ix.set(span,q);q+=span.length}
    else if(shell)b.sill=span,b.leftPart=part;
    else b.far=span,b.topPart=part;
    base+=v.count
   }
   for(const b of c.rows)if(b.style>=0)append(b,true);
   c.fixed=q;
   for(const b of c.rows)append(b,false);
   const g=new T.BufferGeometry(),v=new T.InterleavedBuffer(buf,16);
   for(const [k,n,l]of [['position',3,0],['normal',3,3],['uv',2,6],['finishP1',4,8],['blockP3',4,12]])g.setAttribute(k,new T.InterleavedBufferAttribute(v,n,l));
   g.setIndex(new T.BufferAttribute(ix,1).setUsage(T.DynamicDrawUsage));g.computeBoundingSphere();
   c.mesh=add(g,packedMaterial,0,ground,0,'Harbour / '+c.rows[0].sector);
   for(const b of c.rows){
    if(b.leftPart)movable.push(b.leftPart);
    movable.push(b.topPart)
   }
   city.pack(c.mesh,fixed.concat(movable));compact(c)
  }
  // Preserve the old 302 m distance cells, but submit adjacent opaque vertices
  // together. The primitive restart sentinel (65535) must not be an index.
  let group=null;
  const sorted=[...sectors.values()];
  for(const c of sorted){
    c.x=c.X=c.rows[0].x;c.z=c.Z=c.rows[0].z;
    for(const b of c.rows){
     c.x=Math.min(c.x,b.x-b.w/2);c.X=Math.max(c.X,b.x+b.w/2);
     c.z=Math.min(c.z,b.z-b.d/2);c.Z=Math.max(c.Z,b.z+b.d/2)
    }
    c.key=Math.floor((c.z+2300)/590)*128+Math.floor((c.x+1900)/302)*2+(c.z+2300)%590/590;
    c.live=true;
  }
  sorted.sort((a,b)=>a.key-b.key);
  for(const c of sorted)for(const b of c.rows){
   const size=geom[b.key+'f'].attributes.position.count+(geom[skirt(b)]?.attributes.position.count||0);
   if(!group||group.size+size>=65535){group={size:0,rows:[],dirty:true};sections.set(sections.size,group)}
   group.rows.push(b);group.size+=size;b.block=group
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
   b.entrance=mesh;root.add(mesh);
  }
  for(const b of buildings)if(b.kind===6||b.kind===8)foyer(b);
  bridge74(T,root,ground,buildings);
  for(const k of Object.keys(geom))if(k.endsWith('f')||k.endsWith('r'))delete geom[k];
  function baseLayer(b,show){
    if(show===!!b.close)return;
    if(!b.lower){
      const m=add(geom['p'+b.style+'s'],material(b,3),b.x,ground,b.z,'柱廊 / '+b.model);
      m.scale.set(b.w/28,b.y/9,b.d/28);m.updateMatrix();m.updateMatrixWorld(true);b.lower=m;city.staticMesh(m);
    }
    b.lower.visible=b.close=show;b.block.dirty=true
  }
  function tower(b,value){
   if(value===b.near)return;
   if(value&&!b.body){
    b.body=add(geom[b.key],material(b,1),b.x,ground+b.y,b.z,b.label||b.model);
    b.body.scale.setScalar(b.s);b.body.rotation.y=b.turn*Math.PI/2;b.body.updateMatrix();b.body.updateMatrixWorld(true);city.staticMesh(b.body)
   }
   b.near=value;b.body.visible=value;b.block.dirty=true
  }
  function detail(b,c){
   if(b.replaced6)return;
   if(!b.shop){
    b.shop=add(c.meshes['p'+b.style+'n'],material(b,2),b.x,ground,b.z,'街道 / '+b.key,false);
    b.shop.scale.set(b.w/28,b.y/9,b.d/28);b.shop.updateMatrix();b.shop.updateMatrixWorld(true);city.staticMesh(b.shop)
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
    if(t.nearest>=496)map.dispose();else{
     // Upload once at decode completion instead of a synchronous first-use
     // transfer during an abrupt view change. A bounded queue spaces out uploads.
     t.photo.value=map;t.mix.value=0;t.start=clock;active.add(t);staged.add(t)}
   }catch(e){t.next=clock+14000;console.warn('P3 photo',e)}
   finally{clearTimeout(timer);t.busy=false;jobs--}
  }
  const photos74=new Set();
  function schedulePhoto74(t){
   const job=improve(t).finally(()=>photos74.delete(job));
   photos74.add(job);return job;
  }
  // Resolve the nearest pictures in the existing working set before the
  // loading panel closes. Preserve the normal cap, radius, fallback and LOD.
  async function preloadPhotos74(cam){
   const start=performance.now();
   update(cam,true);
   await Promise.all([...photos74]);
   const cap=lite?32:54,width=lite?1:2;
   const wanted=pictures.filter(t=>t.nearest<380).sort((a,b)=>a.nearest-b.nearest).slice(0,cap);
   // Replacements can invalidate the initial bank photo working set while
   // their models load. Vacate non-priority entries before filling the final set.
   const wantedSet=new Set(wanted);
   for(const t of [...active])if(!wantedSet.has(t)){
    staged.delete(t);t.photo.value.dispose();t.photo.value=atlas;t.mix.value=0;active.delete(t)
   }
   const todo=wanted.filter(t=>!active.has(t)&&!t.busy&&clock>=t.next).slice(0,Math.max(0,cap-active.size));
   async function upload(){
    let n=0;
    for(const t of staged){
     staged.delete(t);
     if(active.has(t)&&t.photo.value!==atlas){
      renderer.initTexture?.(t.photo.value);t.start=performance.now();
      if(++n%width===0)await new Promise(r=>setTimeout(r,0));
     }
    }
   }
   await upload();
   for(let i=0;i<todo.length;i+=width){
    await Promise.all(todo.slice(i,i+width).map(schedulePhoto74));
    await upload();
   }
   // A successfully uploaded initial photo is already the final facade;
   // do not animate the distant atlas into it after the loading panel closes.
   for(const t of wanted)if(active.has(t)&&!staged.has(t))t.mix.value=1;
   const resident=wanted.filter(t=>active.has(t)&&!staged.has(t)&&t.mix.value===1).length;
   return {wanted:wanted.length,resident,ms:performance.now()-start};
  }
  let lastX=Infinity,lastY=Infinity,lastZ=Infinity;
  function update(cam,force=false){
   tick++;clock=performance.now();
   if(staged.size){
    const item=staged.values().next().value;staged.delete(item);
    if(active.has(item)&&item.photo.value!==atlas){
     renderer.initTexture?.(item.photo.value);item.start=clock
    }
   }
   for(const t of active)if(!staged.has(t)&&t.mix.value<1)t.mix.value=Math.min(1,(clock-t.start)/360);
   const moved=force||Math.abs(lastX-cam.x)+Math.abs(lastY-cam.y)+Math.abs(lastZ-cam.z)>.12||tick%30===0;
   if(moved){
    lastX=cam.x;lastY=cam.y;lastZ=cam.z;
    for(const t of pictures)t.nearest=Infinity;
    occluders.length=0;
    for(const c of chunks)c.nearest=Infinity;
    for(const sec of sorted){
     const distant=cam.x<sec.x-512||cam.x>sec.X+512||cam.z<sec.z-512||cam.z>sec.Z+512;
     if(distant&&!sec.live)continue;
     sec.live=!distant;
     for(const b of sec.rows){
     const x=Math.max(0,Math.abs(cam.x-b.x)-b.w*.5),z=Math.max(0,Math.abs(cam.z-b.z)-b.d*.5),y=Math.max(0,cam.y-ground-b.h);
     const d=Math.sqrt(x*x+y*y+z*z);b.distance.value=d;
     if(b.replaced6)continue;
     b.tex.nearest=Math.min(b.tex.nearest,d);
     tower(b,d<300||(b.near&&d<304));
     if(b.sill)baseLayer(b,d<132||(b.close&&d<140));
     if(d>510&&b.body){root.remove(b.body);b.body.material.dispose();b.body=null}
     if(d>220&&b.lower){root.remove(b.lower);b.lower.material.dispose();b.lower=null}
     if(d<115&&b.body&&b.near)occluders.push(b.body);
     if(d<58&&b.lower&&b.close)occluders.push(b.lower);
     if(b.style>=0){
       const chunk=chunks[b.style>>2];
       if(d<chunk.nearest)chunk.nearest=d;
       if(d<52&&chunk.meshes&&!b.shop)detail(b,chunk)
     }
     if(b.shop)b.shop.visible=d<50
     }
    }
    for(const c of sections.values())if(c.dirty)compact(c);
    for(const c of chunks){
     const min=c.nearest;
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
     schedulePhoto74(best)
    }
   }
  }
  scene.add(root);root.updateMatrixWorld(true);
  async function preload(cam){
   update(cam,true);await Promise.all(chunks.map(c=>c.job).filter(Boolean));update(cam,true);
   await Promise.all(chunks.map(c=>c.job).filter(Boolean));update(cam,true);
   return {missing:chunks.filter(c=>c.nearest<104&&!c.meshes).map(c=>c.name)};
  }
  function replaceClock(b){
   if(b.label!=='尖沙咀鐘樓'||!buildings.includes(b)||b.style!==-1)throw Error('clock mismatch');
   replaceZone([b]);
  }
  function replaceCourt(rows,plots=hkC3){
   if(rows.length!==2||rows.some(b=>!buildings.includes(b)||!(b.c3Sill||b.tstSill)||!plots.has(b)))throw Error('C3 plot mismatch');
   replaceZone(rows);
  }
  function replaceZone(rows){
   const dirty=new Set();
   for(const b of rows){
    if(b.replaced6)continue;
    b.replaced6=true;
    for(const k of ['body','lower','shop','entrance']){
     const o=b[k];if(!o)continue;
     const i=occluders.indexOf(o);if(i>=0)occluders.splice(i,1);
     o.visible=false;root.remove(o);o.material.dispose();b[k]=null;
    }
    dirty.add(b.block);
   }
   for(const block of dirty)compact(block);
  }
  return {root,preload,preloadPhotos74,update,setNight7,buildings,replaceZone,sections,active,chunks,city,occluders,replaceClock,replaceCourt,terraces:[...tstC3],replaceTerraces:()=>replaceCourt([...tstC3],tstC3),loadK};
 }
 return {mount,land:(...args)=>landscape(T,...args,terrain),has:(x,z)=>homes.has(addr(x,z)),manifest}
}
