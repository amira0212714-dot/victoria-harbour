import {weatherSurface74,breeze74,gust74} from '../light/atmosphere.js';
import {landmarks74} from './landmarks74.js';
import {addRoom74} from '../light/interiors.js';
import {joinery} from './joinery.js';
const fittings=["brace73","plantDeck2","shop736","shop733","bay731","plate73","shop7310","shop735","shop738","shop737","shop730","bay730","drain73","shop731","plantDeck1","bay732","shop7311","tank73","plantDeck0","shop734","shop739","bay733","shop732","bay734","potted1","lamp0","bistro2","bench0","menuBoard1","potted0","bistro1","bistro0","menuBoard0","lamp1","bench1","quay73","bed73","shrub1","shrub0","rim731","rim735","rim736","rim7311","rim7312","rim7313","rim7314","rim7315","rim7316"];
function fitted(buf,n){
 if(buf.byteLength!==n*16)throw Error('Wrong frontage length');
 const dv=new DataView(buf),rows=[];
 for(let i=0;i<buf.byteLength;i+=16){
  const id=fittings[dv.getUint8(i)];
  if(!id)throw Error('Unknown street part');
  const x=dv.getInt32(i+1,true)/1000,z=dv.getInt32(i+5,true)/1000,theta=dv.getInt16(i+11,true)*.0001,s=dv.getUint8(i+13)/100,num=dv.getUint8(i+14);
  rows.push([id,x,dv.getUint16(i+9,true)*.01,z,theta,s,num,dv.getUint8(i+15)/100])
  if(id.startsWith('shop73'))rows.push(['vitrine'+Math.floor(num/8),x+.051*Math.sin(theta),.712,z+.051*Math.cos(theta),theta,s*.982,num,1])
 }
 return rows
}
import {groupFinish,streetFinish} from '../v6/streetBatch.js';
import {plant} from '../v6/night.js';
async function get(name,method='json'){
 const r=await fetch(new URL(name,import.meta.url).href,{signal:AbortSignal.timeout?.(20000)});
 if(!r.ok)throw Error(name+' '+r.status);return r[method]()
}
const detail74={lane74:59,roofVent74:244,beacon74:244,grate74:32,soffit74:100,coping74:106};
const radius=k=>detail74[k]??(k.startsWith('landmark74_')?290:legacyRadius(k));
const legacyRadius=k=>k==='recess74'?57:k.startsWith('menuBoard')?29:k.startsWith('bistro')?43:k.startsWith('rim73')?288:k.startsWith('shop73')?59:k.startsWith('bay73')?118:k==='bed73'?78:k==='brace73'?148:k==='tank73'?244:k==='drain73'?74:k==='plate73'?39:k==='quay73'?116:k.startsWith('stock')?9:k.startsWith('tray')?25:k.startsWith('vitrine')?57:k==='gallerySpan'?290:k.startsWith('plantDeck')?244:/^(tree|palm)/.test(k)?145:/^(stoneBank|pierBarrier|lightPost)/.test(k)?118:/^(deli|housing|arcade|stall|bladeSign)/.test(k)?90:k==='gully'?39:65;
function shade(T,maps,letter,day,labels,room){
 const a=maps.get('Metal009'),b=maps.get('teak_veneer'),c=maps.get('granite_tile');
 const m=new T.MeshStandardMaterial({vertexColors:true,map:a.base,normalMap:a.normal,roughnessMap:a.orm,normalScale:new T.Vector2(.125,.125),envMapIntensity:.83,roughness:.87});
 m.name='V7 / ironwork';m.userData.pack31=true;m.customProgramCacheKey=()=>'vh74-fittings-'+room;
 m.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{d7:day,labels73:{value:labels},letter7:{value:letter},tile73:{value:maps.get('marble_01').base},timber73:{value:b.normal},stone73:{value:c.normal},wood7:{value:b.base},plinth7:{value:c.base}});
  Object.assign(sh.uniforms,{breeze74,gust74});
  sh.vertexShader='uniform float breeze74,gust74;attribute vec2 finish7;attribute float mark7;varying vec2 layer7;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n layer7=vec2(floor(finish7.x*8.+.5),mark7);\n if(layer7.x==7.||layer7.x==9.)transformed.z+=clamp(uv.y,0.,1.)*.0045*(breeze74-1.)*sin(gust74*3.8+mark7);');
  sh.fragmentShader='uniform float d7; uniform sampler2D letter7,wood7,plinth7,labels73,tile73,timber73,stone73;varying vec2 layer7;\n'+sh.fragmentShader
   .replace('#include <map_fragment>',`
    float k7=floor(layer7.x+.5);
    vec2 tex7=vMapUv;
    vec3 s7=.72+texture2D(map,tex7).rgb*.51;
    if(k7==2.)s7=vec3(.46)+texture2D(wood7,tex7).rgb*2.46;
    if(k7==3.)s7=vec3(.54)+texture2D(plinth7,tex7).rgb*1.22;
    if(k7==5.)s7=vec3(1.);
    if(k7==6.){
      float t7=floor(layer7.y+.5);
      vec2 uv7=(clamp(tex7,vec2(.003,.014),vec2(.997,.986))+vec2(mod(t7,2.),floor(.5*t7)))/vec2(2.,16.);
      s7=texture2D(letter7,uv7).rgb;
    }
    float ink73=0.;
    if(k7==7.){
      float num=floor(layer7.y+.5);
      vec2 uv73=(clamp(tex7,vec2(.004,.022),vec2(.996,.978))+vec2(mod(num,4.),floor(.25*num)))/vec2(4.,16.);
      ink73=texture2D(labels73,uv73).r;
      vec3 enamel=diffuseColor.rgb*mix(vec3(.92,.57,.67),vec3(.39,1.18,1.33),fract(num*.61803399));
      diffuseColor.rgb=mix(enamel,vec3(.98,.847,.567),ink73);
      s7=vec3(.9)+.11*s7;
    }
    if(k7==8.){
     vec2 t=tex7*vec2(6.,10.);
     vec2 edge=min(fract(t),1.-fract(t));
     float joint=1.-smoothstep(.008,.036+length(fwidth(t))*.31,min(edge.x,edge.y));
     s7=mix(.38+texture2D(tile73,tex7*.62).rgb*1.1,vec3(.275),joint);
    }
    if(k7==9.)s7*=.94+.06*sin(2.*3.14159265*tex7.y*39.)*(1.-smoothstep(.002,.014,fwidth(tex7.y)));
    diffuseColor.rgb*=s7;`)
   .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)/g,'(k7==2.?texture2D(timber73,vNormalMapUv):k7==3.?texture2D(stone73,vNormalMapUv):texture2D(normalMap,vNormalMapUv))'))
   .replace('#include <metalnessmap_fragment>','float metalnessFactor=k7==1.?.81:k7==4.?.27:.025;')
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=k7==4.?.122:k7==9.?.86:k7==8.?.33:k7>4.?.43:clamp(.37*roughnessFactor+(k7==1.?.135:k7==3.?.56:.38),.19,.93);`)
   .replace('#include <emissivemap_fragment>',`
    totalEmissiveRadiance+=ink73*mix(1.52,.17,d7)*vec3(1.,.838,.573)+diffuseColor.rgb*(k7==13.?mix(.87,.043,d7):k7==5.?mix(2.34,.17,d7):k7==6.?mix(1.29,.165,d7):.045*(1.-d7));`);
  if(room){
   addRoom74(sh,day,'1.','k7==10.');
   weatherSurface74(sh,'float(k7==10.)*.72');
  }
 };
 return m
}
function fade(m,limit,mid=false){
 const compile=m.onBeforeCompile,key=m.customProgramCacheKey()+'-hbr7-'+limit;
 m.customProgramCacheKey=()=>key;
 m.onBeforeCompile=(sh,r)=>{
  compile(sh,r);sh.uniforms.horizon7={value:limit};
  sh.fragmentShader='uniform float horizon7;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
   float coast7=smoothstep(horizon7*.78,horizon7,length(vViewPosition));
   float ft7=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   if(coast7>ft7)discard;`+(mid?'if(smoothstep(7.02,9.,length(vViewPosition))<=ft7)discard;':''))
 }
}
export async function installV7({T,driver,loader,lib,root,meshOf,material,maps,day,garden,globals,mobile}){
 const stat=window.__harbour7={loaded:[],visible:0,batches:0,errors:{}};
 const [index,kit,letter]=await Promise.all([get('./index.json'),get('./kit.glb','arrayBuffer').then(buf=>driver.parseAsync(buf,'')),get('./letter.ktx2','arrayBuffer').then(buf=>loader._createTexture(buf))]);
 kit.scene.updateMatrixWorld(true);letter.colorSpace=T.SRGBColorSpace;letter.flipY=false;letter.needsUpdate=true;
 let labels=letter;
 try{
  labels=await get('./shops.ktx2','arrayBuffer').then(buf=>loader._createTexture(buf));
  labels.flipY=false;labels.anisotropy=4;labels.needsUpdate=true
 }catch(e){stat.errors.letter=String(e)}
 const pools=new Map(),coats=new Map(),tiles=new Map(),temp=new T.Matrix4(),obj=new T.Object3D(),jobs=new Set(),nodes=new Map();
 kit.scene.traverse(o=>{if(o.isMesh)nodes.set(o.name,o)});
 joinery(T,nodes,await get('./civic.json').catch(e=>{stat.errors.civic=String(e);return {}}));
 const places74=landmarks74(T,nodes);
 const cache73=new Map();
 function exists(id){
  if(!cache73.has(id))cache73.set(id,nodes.has(id)||!!meshOf(id));
  return cache73.get(id)
 }
 let stale=true,previous=new T.Vector3(1e7,1e7,1e7),now=null;
 function group(id){
  if(pools.has(id))return pools.get(id);
  const src=nodes.get(id),cap=/^(landmark74_|rim73)/.test(id)?1:id.startsWith('bay73')?336:/^(shop73|bed73|plate73|quay73|vitrine|tank73|plantDeck|brace73)/.test(id)?128:id==='gallerySpan'?128:id==='pierBarrier'||id==='stoneBank'?108:/^(tree|shrub|palm)/.test(id)?160:128;
  const parts=src?[src]:groupFinish(T,lib,meshOf(id)),rows=[],limit=radius(id);
  for(const o of parts){
   const g=o.geometry;
   let m,mark;
   if(src){
    if(!coats.has(limit)){const mat=shade(T,maps,letter,day,labels,limit===57||limit===59);fade(mat,limit);coats.set(limit,mat)}
    m=coats.get(limit);
    mark=new T.InstancedBufferAttribute(new Float32Array(cap),1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('mark7',mark);g.setAttribute('finish7',g.attributes.uv1||g.attributes.uv2);
   }else{
    m=material(o.material.name,{value:new T.Vector2(0,1)},new Map());streetFinish(m,o,/^(stock|tray|vitrine)/.test(id),day)
   }
   if(!src&&id.startsWith('vitrine')&&o.material.name==='teak'){
    const base=m.onBeforeCompile,previous=m.customProgramCacheKey();m.customProgramCacheKey=()=>previous+'-lacquer73';
    m.onBeforeCompile=(shader,renderer)=>{
     base(shader,renderer);
     shader.vertexShader='varying float veneer73;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
       veneer73=fract(dot(instanceMatrix[3].xz,vec2(.7589,.3631)));`);
     shader.fragmentShader='varying float veneer73;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float luma73=dot(diffuseColor.rgb,vec3(.232,.693,.075));
      vec3 lacquer73=veneer73<.18?vec3(.205,.253,.271):veneer73<.4?vec3(.153,.435,.385):
        veneer73<.55?vec3(.56,.36,.239):veneer73<.75?vec3(1.56,1.37,1.14):vec3(1.02,.745,.54);
      diffuseColor.rgb=mix(diffuseColor.rgb,luma73*lacquer73,veneer73<.75?.94:.38);`)
    }
   }
   const mesh=new T.InstancedMesh(g,m,cap);mesh.count=0;mesh.name='V7 / '+id;mesh.userData.p1Block=true;
   if(!src){plant(T,mesh,id,o.matrixWorld,globals.uTime,day,garden);fade(m,limit,id.startsWith('tray'))}
   mesh.castShadow=/^(shop73|deli|housing|stall|arcade|gallerySpan|tree|palm|stoneBank)/.test(id);
   mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);mesh.updateMatrixWorld(true);
   rows.push({mesh,base:o.matrixWorld,mark})
  }
  const pool={rows,cap,old:[],next:[]};pools.set(id,pool);return pool
 }
 function prepareRows(c,items){
  const buckets=new Map();
  for(const [id,x,y,z,a,s,sign,sx]of items){
   if(!exists(id)){stat.errors['missing-'+id]=true;continue}
   const key=Math.floor(x/48)*512+Math.floor(z/48);
   if(!buckets.has(key))buckets.set(key,[]);
   const put=label=>buckets.get(key).push({id:label,x,y,z,a,s,sign,sx,limit:(radius(label)+5)**2});
   put(id);
   if(id.startsWith('vitrine'))put('recess74');
   if(id.startsWith('vitrine')&&maps.has('Patisserie')){
    const alt=Math.abs(Math.round(x*47+z*37))%2;
    for(const k of ['stock','tray']){const label=k+id.slice(-1)+alt;if(exists(label))put(label)}
   }
  }
  return buckets
 }
 function attach(c,buckets){
  c.buckets=buckets;
  for(const [key,rows]of c.buckets){if(!tiles.has(key))tiles.set(key,new Set());tiles.get(key).add(rows)}
  stale=true;delete stat.errors[c.id]
 }
 function detach(c){
  if(!c.buckets)return;
  for(const [key,rows]of c.buckets){const list=tiles.get(key);list.delete(rows);if(!list.size)tiles.delete(key)}
  c.buckets=null;stale=true
 }
 // Cache decoded rows, not scene nodes. Entering a zone only changes the active
 // spatial index. Each source has at most one in-flight parse, including retries.
 const prepared=new Map(),pending=new Map();
 const distance=(c,p)=>{
  const [x,z,u,v]=c.extent;
  return Math.hypot(Math.max(0,x-p.x,p.x-u),Math.max(0,z-p.z,p.z-v));
 };
 function prepare(c){
  if(prepared.has(c))return Promise.resolve(prepared.get(c));
  if(pending.has(c))return pending.get(c);
  const j=Promise.all([get(c.id+'.json'),get('extra74/'+c.id+'.json').catch(e=>{stat.errors[c.id+'74']=String(e);return null}),
    c.kit73?get(c.id+'.bin','arrayBuffer').then(buf=>fitted(buf,c.kit73)).catch(e=>{stat.errors[c.id+'73']=String(e);return null}):[]])
   .then(([base,extra,more])=>{
    if(extra!==null)delete stat.errors[c.id+'74'];
    if(more!==null)delete stat.errors[c.id+'73'];
    const rows=prepareRows(c,base.concat(places74[c.id]||[],extra||[],more||[]));
    c.partial=extra===null||more===null;
    if(c.partial)c.retry=performance.now()+4000;
    else {prepared.set(c,rows);delete stat.errors[c.id]}
    if(now&&distance(c,now)<373&&(!c.buckets||!c.partial)){
     if(c.buckets)detach(c);
     attach(c,rows);
    }
    return rows;
   }).catch(e=>{c.retry=performance.now()+9000;stat.errors[c.id]=String(e)})
   .finally(()=>{pending.delete(c);jobs.delete(j);stale=true});
  pending.set(c,j);jobs.add(j);return j;
 }
 function stream(p){
  for(const c of index){
   const d=distance(c,p);
   if((!c.buckets||c.partial)&&d<373&&!(performance.now()<c.retry)){
    if(prepared.has(c))attach(c,prepared.get(c));else prepare(c);
   }else if(c.buckets&&d>535)detach(c);
  }
  stat.loaded=index.filter(c=>c.buckets).map(c=>c.id)
 }
 let preflight;
 async function warm(p){
  const start=performance.now(),order=[...index].sort((a,b)=>distance(a,p)-distance(b,p));
  const plan=stat.preload74={order:order.map(c=>c.id),priority:order.filter(c=>distance(c,p)<373).map(c=>c.id),complete:false};
  // The entrance ring is complete. Decode remote districts without attaching or
  // drawing them. At most 2/3 zones (6/9 source jobs) are in flight, not all 16.
  let cursor=0,overlap=0;plan.peak=0;plan.width=mobile?2:3;
  async function lane(){
   for(;cursor<order.length;){
    const c=order[cursor++];
    if(prepared.has(c)||performance.now()<c.retry)continue;
    overlap++;plan.peak=Math.max(plan.peak,overlap);
    try{await prepare(c);}finally{overlap--}
    await new Promise(r=>setTimeout(r,0));
   }
  }
  await Promise.all(Array.from({length:plan.width},lane));
  plan.decoded=prepared.size;
  plan.files=index.reduce((n,c)=>n+(prepared.has(c)?(c.kit73?3:2):0),0);
  plan.complete=prepared.size===index.length;
  plan.ms=performance.now()-start;
 }
 let retry=0;
 function update(p,force=false){
  now=p;
  if(!force&&!stale&&previous.distanceToSquared(p)<4.84&&performance.now()<retry)return;
  previous.copy(p);stream(p);stale=false;retry=performance.now()+(Object.keys(stat.errors).length?3000:60000);
  const X=Math.floor(p.x/48),Z=Math.floor(p.z/48);
  for(const pool of pools.values())pool.next.length=0;
  for(let x=X-7;x<=X+7;x++)for(let z=Z-7;z<=Z+7;z++){
   const set=tiles.get(x*512+z);if(!set)continue;
   for(const rows of set)for(const a of rows){
    const ds=(p.x-a.x)**2+(p.z-a.z)**2+(p.y-a.y)**2;
    if(ds>a.limit)continue;
    a.dist=ds;group(a.id).next.push(a)
   }
  }
  let n=0,calls=0,cut=0;const covers=[];
  for(const pool of pools.values()){
   const {rows,next,old,cap}=pool;
   if(!next.length&&!old.length)continue;
   if(next.length>cap){cut+=next.length-cap;next.sort((a,b)=>a.dist-b.dist);next.length=cap}
   if(next.length&&/^(lightPost|gallerySpan|shop73|stall|housing|deli|arcade)/.test(next[0].id))covers.push(...next);
   n+=next.length;if(next.length)calls+=rows.length;
   if(old.length===next.length&&next.every((a,i)=>a===old[i]))continue;
   for(const {mesh,base,mark}of rows){
    mesh.count=next.length;mesh.visible=!!next.length;if(!next.length)continue;
    let i=0;
    for(const a of next){
     if(!a.matrix){obj.position.set(a.x,a.y,a.z);obj.rotation.y=a.a;obj.scale.set(a.s*a.sx,a.s,a.s);obj.updateMatrix();a.matrix=obj.matrix.clone()}
     mesh.setMatrixAt(i,temp.multiplyMatrices(a.matrix,base));if(mark)mark.setX(i,a.sign);i++
    }
    mesh.instanceMatrix.clearUpdateRanges?.();mesh.instanceMatrix.addUpdateRange?.(0,i*16);mesh.instanceMatrix.needsUpdate=true;
    if(mark){mark.clearUpdateRanges?.();mark.addUpdateRange?.(0,i);mark.needsUpdate=true}
    mesh.computeBoundingSphere()
   }
   pool.old=next;pool.next=old
  }
  globals.streetCover74?.set(covers);
  stat.visible=n;stat.batches=calls;stat.trimmed=cut
 }
 return {update,async preload(p){
  update(p,true);await Promise.all([...jobs]);
  await (preflight??=warm(p));
  if(now)update(now,true)
 },index,pools}
}
