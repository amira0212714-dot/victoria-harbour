import {addRoom74} from '../light/interiors.js';
import {installV7} from '../v7/harbour.js';
import {plant,rooms,foliage,dressWindows,bindWindows} from './night.js';
// Surrounding harbour blocks. World coordinates are fixed to v6, never scaled for LOD.
// A cell owns only its visual data. Collision, pedestrians, transport, interiors and
// movable objects continue to use the game's original simulation.
import {groupFinish,streetFinish,sidewalkLight} from './streetBatch.js';
import {MeshoptDecoder} from '../p1/lib/mesh.js';
import {coverage,fetchSet} from './quarter.js';
import {finish} from './centralTower.js';
async function get(name,json=false){
 const r=await fetch(new URL(name,import.meta.url).href,{signal:AbortSignal.timeout?.(30000)});
 if(!r.ok)throw Error(name+' '+r.status);
 return json?r.json():r.arrayBuffer()
}
// Only the closest block controls the cell. Compare squared distances
// first, then use the original hypot for the single winning candidate.
function nearest72(p,blocks){
 let best=Infinity,dx=0,dy=0,dz=0;
 for(let i=0;i<blocks.length;i++){
  const b=blocks[i],x=Math.max(0,Math.abs(p.x-b.x)-b.w*.5);
  if(x*x>best)continue;
  const z=Math.max(0,Math.abs(p.z-b.z)-b.d*.5),xz=x*x+z*z;
  if(xz>best)continue;
  const y=Math.max(0,p.y-b.h-.75),square=xz+y*y;
  if(square<best){
   if(square===0)return 0;
   dx=x;dz=z;dy=y;best=square;
  }else if(square===best&&Math.hypot(x,z,y)<Math.hypot(dx,dz,dy)){dx=x;dz=z;dy=y}
 }
 return best<Infinity?Math.hypot(dx,dz,dy):Infinity
}
const byPlot=(list,c)=>list.filter(b=>c.blocks.some(t=>Math.abs(t.x-b.x)<.002&&Math.abs(t.z-b.z)<.002));
export function installDistricts({T,scene,GLTFLoader,renderer,city,central,mobile,probes,globals,floors=[],legacy=[],slabs,sidewalks74=[],wet,water}){
 const stats=window.__district6={},root=new T.Group(),driver=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 root.name='V6 / Districts';scene.add(root);root.updateMatrixWorld(true);root.matrixAutoUpdate=root.matrixWorldAutoUpdate=false;
 const day=globals.uDaylight,groups=[],batches=[],pending=new Set(),streetMaterials=new Map();
 let ext,atlas,garden,last,plan,ready,loader,maps,lib,start,retry=0,lands=[],active=0,night=-1,tickX=1e8,tickY=1e8,tickZ=1e8;
 const parse=async name=>(await driver.parseAsync(await get(name),'')).scene;
 const mark=o=>{o.userData.p1Block=true;o.receiveShadow=true;return o};
 const unique=new Set();
 function material(id,range,cache){
  if(!cache.has(id)){
   if(!lib.has(id)||!maps.has(lib.get(id)[0]))throw Error('Unregistered finish '+id);
   const m=finish(T,lib,maps,range,id,false,probes,day);m.name='Quarter / '+id;
   if(id==='paint'){
    // Light oxide coating over the museum's ribbed roof.
    m.color.setRGB(2.45,2.56,2.75);m.normalScale.set(.08,.08);m.aoMapIntensity=.28;
    const coat=m.onBeforeCompile;
    m.customProgramCacheKey=()=>'vh-dome-porcelain';
    m.onBeforeCompile=sh=>{coat(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.792,.81),.72);').replace('#include <color_fragment>','diffuseColor.rgb*=mix(vec3(1.),vColor.rgb,.215);')};
   }
   if(id==='canopy'||id==='leaf')m.side=T.DoubleSide;
   if(id==='light'){
    m.emissive.setHex(0xffffff);
    const compile=m.onBeforeCompile;
    // Per-window warm and cool tints are baked in Blender.
    m.customProgramCacheKey=()=>'vh-block-light-3';
    m.onBeforeCompile=s=>{compile(s);s.uniforms.harbourDay=day;
     s.fragmentShader='uniform float harbourDay;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance*=vColor.rgb*mix(1.95,.015,harbourDay);')};
   }
   cache.set(id,m)
  }return cache.get(id)
 }
 // All remaining shoreline triangles get the same metric mapping as their
 // own plaza. Either landmark can still cut its own hole before or after this.
 // Never put another plane over the slab or depend on a landmark's load radius.
 function addDeck(i){
  const slab=slabs[i?0:2];
  if(!slab?.parent)return;
  const key=i?'granite_tile':'concrete_pavement_02';
  const {base,normal,orm}=maps.get(key);
  const m=new T.MeshStandardMaterial({map:base,normalMap:normal,normalScale:new T.Vector2(.32,.32),aoMap:orm,roughnessMap:orm,roughness:.94,metalness:0,color:i?0xc7cfd2:0xdadad6});
  m.name='V7.4 / '+key;m.userData.pack31=true;m.userData.bank74=key;
  m.polygonOffset=true;m.polygonOffsetFactor=m.polygonOffsetUnits=2;
  const finish=wet(m,false,.017,.108);
  const walk=sidewalks74[i];
  // The island parent translates local Z by -420 m.
  const x=i?-506.9:43,z=i?-877.6:68;
  for(const surface of [slab,walk]){
   if(!surface)continue;
   const {position,uv}=surface.geometry.attributes;
   for(let k=0;k<position.count;k++)uv.setXY(k,(position.getX(k)-x)*.5,(position.getZ(k)-z)*.5);
   uv.needsUpdate=true;
   surface.material=finish;surface.receiveShadow=true;
  }
  lands[i]=slab;
 }
 function attach(c,model,l){
  const range={value:new T.Vector2(0,1)},cache=new Map();
  model.name=c.id+' / L'+l;model.position.set(c.x,.75,c.z);
  model.userData.windows=dressWindows(T,model,atlas,false,l);
  model.traverse(o=>{if(o.isMesh){
    if(!o.geometry.attributes.uv||!o.geometry.attributes.color)throw Error('No metric UV/AO '+c.id);
    const orig=o.material;mark(o).material=material(orig.name,range,cache);bindWindows(o,atlas,day);orig.dispose()
  }});
  model.visible=false;root.add(model);model.updateMatrixWorld(true);
  if(!c.active){
   // Commit only once a complete GLB, PBR library and all replacement keys agree.
   city.replaceZone(c.bank);
   central?.replaceZone(c.island);
   for(const {parts}of c.hide)for(const o of parts){o.visible=false;if(o.parent)o.parent.remove(o)}
   c.active=true;tickX=1e8
  }
  c.levels[l]={model,range,cache};c.status.loaded[l]=true;delete c.status.error;
  present(c)
 }
 let mapEye=null;
 function present(c){
  let total=0,top=-1,best=0;
  const target=coverage(mapEye?nearest72(mapEye,c.blocks):c.distance);
  for(let i=0;i<4;i++)if(target[i]>best){best=target[i];top=i}
  for(let i=0;i<4;i++)if(c.levels[i])total+=target[i];
  // No missing geometry on teleports or slow networks. Select nearest resident LOD.
  if(!total){
   let alt=0;
   for(let i=0;i<4;i++)if(c.levels[i]&&(!c.levels[alt]||Math.abs(i-top)<Math.abs(alt-top)))alt=i;
   target.fill(0);target[alt]=1;total=1
  }
  let a=0;
  for(let i=0;i<4;i++){
   const level=c.levels[i];if(!level)continue;
   const b=Math.min(1,a+target[i]/total),show=b>a;
   level.model.visible=show;
   if(show){
    level.range.value.set(a,b);
    const shadow=target[i]>=.5&&c.distance<165;
    if(!mapEye&&shadow!==level.shadow){level.shadow=shadow;level.model.traverse(o=>{if(o.isMesh)o.castShadow=shadow})}
   }a=b
  }
  if(!mapEye){c.status.ready=!!c.levels[top]&&!!lands[c.hk];c.status.target=top}
 }
 function free(c,i){
  const m=c.levels[i];root.remove(m.model);
  m.model.traverse(o=>{if(o.isMesh)o.geometry.dispose()});
  for(const material of m.cache.values())material.dispose();
  c.levels[i]=null;c.status.loaded[i]=false
 }
 function request(c,i){
  const item=c.id+'-'+i;
  if(c.busy[i]||c.levels[i]||c.retry[i]>performance.now())return;
  active++;
  const task=parse('./district/'+item+'.glb').then(g=>attach(c,g,i)).catch(e=>{
    c.retry[i]=performance.now()+26000;c.status.error=String(e);console.warn('District',item,e)
  }).finally(()=>{pending.delete(task);c.busy[i]=null;active--});
  c.busy[i]=task;pending.add(task)
 }
 function queue(){
  if(!ready)return;
  for(const c of groups){
   if(active>=(mobile?3:5))break;
   const d=c.distance;
   // Preload both sides of each coverage interval before the transition begins.
   const wanted=d<28?[0,1,2,3]:d<75?[1,0,2,3]:d<134?[1,2,3]:d<209?[2,1,3]:d<580?[2,3]:d<700?[3,2]:[3];
   for(const i of wanted){
    if(active>=(mobile?3:5))break;
    if(!c.levels[i]&&!c.busy[i]&&!(c.retry[i]>performance.now())){request(c,i);break}
   }
  }
 }
 // Use the very same screen mask for near crowns and their distant cards.
 // This avoids popping the crown or blending two transparent silhouettes.
 function feather(m,near,far,card,fine=false,mid=false){
  if(m.userData.districtFeather)return;
  m.userData.districtFeather=true;
  const fn=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'-district-'+near+'-'+far+'-'+fine+'-'+mid;
  m.onBeforeCompile=(sh,r)=>{
   fn(sh,r);
   sh.vertexShader='varying float blockDistance;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vec3 anchor6=(modelMatrix*instanceMatrix[3]).xyz-cameraPosition;
    blockDistance=length(vec3(anchor6.x,min(anchor6.y+6.,0.),anchor6.z));`);
   sh.fragmentShader='varying float blockDistance;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    float ft6=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(ft6 >= 1.-smoothstep(${fine?4:far-(card?65:20)}.,${far-2}.,blockDistance))discard;
    ${mid?'if(ft6<1.-smoothstep(4.,7.,blockDistance))discard;':''}
    ${card?'if(ft6 < 1.-smoothstep(74.,92.,blockDistance))discard;':''}`)
  }
 }
 function propMeshes(name,items,source,mat,card=false,spill=false){
  const list=[];
  const small=/^(lid|drain|hydrant|ring|mooring|mail|power)/.test(name);
  const fine=name.startsWith('stock'),mid=name.startsWith('tray');
  const display=name.startsWith('vitrine')||fine||mid,tree=/^(tree|palm)/.test(name),near=card?72:mid?2:0;
  const far=fine?9:card?455:name.startsWith("channel")?302:tree?94:small?64:display?54:/^(bistro|menuBoard|potted)/.test(name)?64:/^(pipe|vent|ac|menuBoard)/.test(name)?48:
        /^rail/.test(name)?74:/^blade/.test(name)?103:/^(valance|shopfront)/.test(name)?82:/^(news|phone|bus|bar|taxi|bin|guideboard)/.test(name)?86:115;
  const parts=mat?[source]:groupFinish(T,lib,source);
  for(const o of parts){
   const key=far+'-'+mid+'-'+display+'-'+!!o.sharedCoat;
   if(!streetMaterials.has(key))streetMaterials.set(key,new Map());
   const m=mat||material(o.material.name,{value:new T.Vector2(0,1)},streetMaterials.get(key));
   if(!mat&&!m.userData.districtFeather)streetFinish(m,o,display,day);
   if(!spill)feather(m,near,far,card,fine,mid);
   const mesh=mark(new T.InstancedMesh(o.geometry,m,items.length));mesh.name='V6 / '+name;plant(T,mesh,name,o.matrixWorld,globals.uTime,day,garden);
   mesh.receiveShadow=!card&&!spill;mesh.castShadow=!card&&!spill&&!small&&!m.transparent&&!display;mesh.count=0;
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);mesh.updateMatrixWorld(true);
   list.push({mesh,matrices:items.map(a=>new T.Matrix4().multiplyMatrices(a.matrix,o.matrixWorld))})
  }
  const pad=spill||card||tree||/^berth/.test(name)?0:/^(valance|vitrine|news|bus|shopfront|blade|postLight|bed)/.test(name)?3.75:2.7;
  batches.push({list,items,near,far,card,spill,pad,shown:[]})
 }
 async function makeProps(){
  const by=new Map(),glows=[],dummy=new T.Object3D();
  // Keep the previous cabinets available until all scan textures have decoded.
  const objectsJob=(async()=>{
   try{
    const model=await parse('./district/atelier.glb');
    const names=new Set();
    model.traverse(o=>{if(o.isMesh)names.add(lib.get(o.material.name)[0])});
    return {model,names}
   }catch(e){stats.detailError=String(e);return null}
  })();
  const packJob=parse('./district/highstreet.glb').catch(err=>{stats.kitError=String(err);return null});
  const packsJob=Promise.all([...['pavement','workshop','trees'].map(n=>parse('./street/'+n+'.glb')),parse('./district/fronts.glb')]);
  const [pack,packs]=await Promise.all([packJob,packsJob]);
  if(pack)delete stats.kitError;
  let detail=await objectsJob;
  if(detail&&pack)try{
   await fetchSet(T,renderer,mobile,loader,[...detail.names]);delete stats.detailError
  }catch(e){stats.detailError=String(e);detail=null}
  if(detail&&pack)packs.unshift(detail.model);
  stats.merchandise=!!(detail&&pack);
  for(const cell of plan)for(const [id,x,z,a,s,h,sx=1,host=0]of [...cell.items,...(pack?cell.streetKit||[]:[])]){

   if(!detail&&id.startsWith('channel'))continue;
   dummy.position.set(x,h+.715,z);dummy.rotation.y=a;dummy.scale.set(s*sx,s,s);dummy.updateMatrix();
   if(!by.has(id))by.set(id,[]);
   const entry={x,z,matrix:dummy.matrix.clone(),owner:(host||id.startsWith("shopfront"))?cell:null};by.get(id).push(entry);
   if(detail&&id.startsWith('vitrine')){
    const alt=Math.abs(Math.round(x*47+z*37))%2;
    for(const k of ['stock','tray']){
     const key=k+id.slice(-1)+alt;
     if(!by.has(key))by.set(key,[]);
     by.get(key).push(entry);
    }
   }
   if(/^(postLight|lamp)/.test(id))glows.push(entry)
  }
  const ids=[...by.keys()].filter(k=>/^(tree|palm)/.test(k));
  const cards=new Map();

  if(pack)packs.push(pack);
  for(const m of packs)m.updateMatrixWorld(true);
  await Promise.all(ids.map(async id=>{
    const map=await loader._createTexture(await get('./street/'+id+'.ktx2'));
    map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;cards.set(id,map)
  }));
  const meshOf=id=>packs.map(p=>p.getObjectByName(id)).find(Boolean);
  const used=new Set(['marble_01','teak_veneer','granite_tile','concrete_pavement_02','HarbourWater','Metal009','SurfaceImperfections003','granite_tile_04','concrete_floor_worn_02','red_bricks_04','white_plaster_02']);
  for(const id of by.keys()){
   const o=meshOf(id);if(!o)throw Error('Unknown prop '+id);
   o.traverse(m=>{if(m.isMesh)used.add(lib.get(m.material.name)[0])})
  }
  maps=await fetchSet(T,renderer,mobile,loader,[...used]);
  // Original floor holes, transforms, contact heights, elevators and door triggers
  // remain authoritative. Rescale UV from actual local metre coordinates once.
  refinishFloors(T,floors,maps,lib);
  const normal=maps.get('HarbourWater').normal;
  if(water){water.vhDetail.value=normal;water.vhStrength.value=1}
  for(const [id,items]of by){
   if(!meshOf(id))throw Error(id);
   propMeshes(id,items,meshOf(id));
   if(!cards.has(id))continue;
   const m=new T.MeshBasicMaterial({map:cards.get(id),alphaTest:.34,side:T.DoubleSide});unique.add(m);
   m.customProgramCacheKey=()=>'v6-street-tree-card';
   m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
     vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
     mvPosition.xy+=position.xy*length(instanceMatrix[0].xyz);
     gl_Position=projectionMatrix*mvPosition;`)};
   const h=id.startsWith('tree')?8.5:13;
   const geo=new T.PlaneGeometry(h,h);geo.translate(0,h/2,0);
   for(let i=0;i<4;i++)geo.attributes.uv.setY(i,1-geo.attributes.uv.getY(i));
   propMeshes(id+' / far',items,new T.Mesh(geo,m),m,true)
  }
  // All V6 cabinets share one opaque, recessed opening behind the goods.
  const vitrine74=[...by].filter(([name])=>name.startsWith('vitrine')).flatMap(([,v])=>v);
  if(vitrine74.length){
   const back=new T.MeshStandardMaterial({color:0x344950,roughness:.31});
   back.userData.pack31=true;unique.add(back);
   back.customProgramCacheKey=()=>'vh74-recess';
   back.onBeforeCompile=sh=>addRoom74(sh,day,'1.');
   const plane=new T.PlaneGeometry(3.014,2.166).translate(0,1.615,.16);
   propMeshes('vitrine74',vitrine74,new T.Mesh(plane,back),back);
  }
  if(pack){
   const batch=sidewalkLight(T,by,day),mesh=batch.list[0].mesh;
   mesh.userData.p1Block=true;mesh.renderOrder=-1;
   root.add(mesh);mesh.updateMatrixWorld(true);batches.push(batch)
  }
  const plane=new T.PlaneGeometry(9,9);plane.rotateX(-Math.PI/2);plane.translate(0,.016,0);
  const light=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{sun:day},
    vertexShader:'varying vec2 d;void main(){d=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 d;uniform float sun;void main(){float k=dot(d,d);gl_FragColor=vec4(.45,.326,.19,.38*(1.-smoothstep(.02,.77,sun))*(1.-smoothstep(3.,20.,k))/(1.+.16*k));}'});
  propMeshes('Pavement light',glows,new T.Mesh(plane,light),light,false,true)
  return meshOf
 }
 // Only test the opaque core of regular rectangular podiums. Shrink it by a
 // margin for the entire prop, the corner bevel and camera travel between updates.
 // Keep special landmarks, trees, reflections at sea level and long sight lines.
 const solids=[],nearby=[];
 function hidden(x,z,p,pad){
  const dx=x-p.x,dz=z-p.z;
  if(Math.abs(dx)+Math.abs(dz)<13)return false;
  const a=1/(dx||1e-8),b=1/(dz||1e-8);
  for(const k of nearby){
   const mx=(k.x-p.x)*a,mz=(k.z-p.z)*b;
   const rx=(k.w-pad)*Math.abs(a),rz=(k.d-pad)*Math.abs(b);
   if(Math.max(.005,mx-rx,mz-rz)<Math.min(.995,mx+rx,mz+rz))return true;
  }
  return false;
 }
 function updateProps(p){
  if(Math.abs(night-day.value)>.003){
   night=day.value;
   for(const m of unique)m.color.setRGB(.2+.8*night,.24+.76*night,.34+.66*night);
   for(const b of batches)if(b.spill)b.list[0].mesh.visible=b.list[0].mesh.count>0&&night<.78
  }
  if((p.x-tickX)**2+(p.z-tickZ)**2+(p.y-tickY)**2<1)return;
  tickX=p.x;tickZ=p.z;tickY=p.y;
  nearby.length=0;
  if(p.y>=.85&&p.y<13)for(const k of solids)
    if(k.cell.active&&Math.abs(p.x-k.x)<130&&Math.abs(p.z-k.z)<130)nearby.push(k);
  for(const {items,list,near,far,shown,pad,tones}of batches){
   let count=0,dirty=false;
   for(let i=0;i<items.length;i++){
    const v=items[i],r=(v.x-p.x)**2+(v.z-p.z)**2+Math.max(0,p.y-7)**2;
    if(r>=far*far||r<near*near||v.owner&&!v.owner.active)continue;
    if(pad&&nearby.length&&hidden(v.x,v.z,p,pad))continue;
    if(shown[count]!==i){
     for(const {mesh,matrices}of list)mesh.setMatrixAt(count,matrices[i]);
     if(tones)list[0].mesh.setColorAt(count,tones[i]);
     dirty=true;shown[count]=i
    }
    count++;
   }
   if(!dirty&&count===shown.length)continue;
   shown.length=count;
   for(const {mesh}of list){
     mesh.count=count;mesh.visible=count>0&&(!mesh.material.uniforms?.sun||day.value<.78);
     if(count){if(tones)mesh.instanceColor.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()}
   }
  }
 }
 async function boot(){
  const [data,library,k]=await Promise.all([get('./district/plan.json',true),get('./street/surfaces.json',true),city.loadK()]);
  delete stats.error;plan=data;lib=new Map(Object.entries(library).map(([id,a])=>[id,a.slice(1)]));loader=k;
  solids.length=0;
  for(const c of plan){
   for(const b of c.blocks)if(/\d\d$/.test(b.label)&&b.h>21&&b.w>14&&b.d>14)solids.push({cell:c,x:b.x,z:b.z,w:b.w/2-2.55,d:b.d/2-2.55});
   c.hk=Number(c.id.startsWith('HK'));
   c.status=stats[c.id]={ready:false,loaded:[false,false,false,false],placements:c.items.length+(c.streetKit?.length||0),buildings:c.blocks.length};
   c.levels=[];c.busy=[];c.retry=[];c.distance=Infinity;
   c.bank=byPlot(city.buildings,c);c.island=byPlot(central?.buildings||[],c);c.hide=byPlot(legacy,c)
  }
  [atlas,garden]=await Promise.all([rooms(T,renderer,k),foliage(T,renderer,k)]);stats.rooms=!!atlas;stats.foliage=!!garden;
  city.setNight7?.(atlas);
  const meshOf=await makeProps();
  try{ext=await installV7({T,driver,loader,lib,root,meshOf,material,maps,day,garden,globals,mobile})}
  catch(e){stats.extensionError=String(e);console.warn('District extensions',e)}
  groups.push(...plan.filter(c=>c.blocks.length));ready=true
 }
 let eyeX72=Infinity,eyeY72=Infinity,eyeZ72=Infinity;
 function update(p){
  last=p;
  if(!ready){
    if(!start&&performance.now()>=retry)start=boot().then(()=>update(last)).catch(e=>{stats.error=String(e);console.warn('Districts',e);retry=performance.now()+24000;start=null});
    return
  }
  for(let i=0;i<2;i++)if(!lands[i]&&!stats['deckError'+i]){
    try{addDeck(i)}catch(reason){stats['deckError'+i]=String(reason);console.warn('Original paving retained',reason)}
  }
  const moved=eyeX72!==p.x||eyeY72!==p.y||eyeZ72!==p.z;
  eyeX72=p.x;eyeY72=p.y;eyeZ72=p.z;
  for(const c of plan){
    if(!c.blocks.length){c.status.ready=!c.land||!!lands[c.hk];continue}
    const d=moved?nearest72(p,c.blocks):c.distance;c.distance=d;
    if(c.active){
     present(c);
     if(c.levels[3])for(const [i,k]of [[0,112],[1,258],[2,826]])if(d>k&&c.levels[i]&&!c.levels[i].model.visible)free(c,i)
    }
  }
  if(moved)groups.sort((a,b)=>a.distance-b.distance);
  updateProps(p);queue();
  if(ext)try{ext.update(p)}catch(e){stats.extensionError=String(e);console.warn(e);ext=null}
 }
 async function preload(p,full=false){
  update(p);if(start)await start;
  if(!ready)return;
  const since=performance.now();
  if(ext)await ext.preload(p);
  // A batch may finish while V7 rows are decoding. Repump before checking
  // pending: an empty in-flight set alone says nothing about unqueued cells.
  update(last);
  for(let i=0;i<200;i++){
   if(!full&&groups.filter(c=>c.distance<92).every(c=>c.active&&c.levels[c.status.target]))break;
   if(!pending.size)break;
   await Promise.race(pending);update(last)
  }
  if(full){
   const missing=groups.filter(c=>!c.active||coverage(c.distance).some((w,i)=>w>0&&!c.levels[i])).map(c=>c.id);
   const missingSkyline=groups.filter(c=>!c.levels[3]).map(c=>c.id);
   const retired=groups.filter(c=>c.active&&c.bank.every(b=>b.replaced6)&&c.island.every(b=>b.replaced6)&&c.hide.every(h=>h.parts.every(o=>!o.parent))).length;
   const layers=groups.reduce((n,c)=>n+c.levels.filter(Boolean).length,0);
   stats.preflight74={ms:performance.now()-since,cells:groups.length,layers,missing,missingSkyline,retired,pending:pending.size,
    decks:lands.filter(Boolean).length,raised:sidewalks74.filter(o=>o.material.userData.bank74).length,materials:maps.size,extension:!!ext};
  }
 }
 function mapView(p){
  mapEye=p;if(!ready)return;for(const c of plan)if(c.active)present(c);
 }
 return {update,preload,mapView,root,stats,get extension(){return ext},get plan(){return plan},get maps(){return maps}}
}

export function refinishFloors(T,rows,maps,lib){
 const cache=new Map();
 for(const {key,mesh,x,z,y} of rows){
  const [stock,tint,metal,rough,bump,scale]=lib.get(key==='onyx'?'marble':key);
  if(!cache.has(key)){
   const {base,normal,orm}=maps.get(stock);
   const color=key==='onyx'?new T.Color(.071,.077,.086):new T.Color(...tint);
   const m=new T.MeshStandardMaterial({map:base,color,normalMap:normal,normalScale:new T.Vector2(bump,bump),roughnessMap:orm,aoMap:orm,roughness:rough,metalness:metal});
   // World-space joints on actual room slabs. Lift and doorway cutouts remain open.
   const board=key==='teak',gold=key==='onyx'||key==='marble';
   m.customProgramCacheKey=()=> 'vh73-floor-'+key;
   m.onBeforeCompile=sh=>{
    sh.uniforms.floorSize73={value:new T.Vector2(scale/(board?1.84:gold?1.2:.84),scale/(board?.175:gold?1.2:.58))};
    sh.fragmentShader='uniform vec2 floorSize73;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec2 grid73=vMapUv*floorSize73;
     vec2 slope73=max(vec2(.0001),fwidth(grid73));
     ${board?'grid73.x+=.333333*mod(floor(grid73.y),3.);':''}
     vec2 edge73=min(fract(grid73),1.-fract(grid73));
     vec2 channel73=1.-smoothstep(vec2(0.),slope73+vec2(.0035),edge73);
     float joint73=max(channel73.x,channel73.y)*(1.-smoothstep(.006,.12,max(slope73.x,slope73.y)));
     ${gold?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.297,.114),joint73*.86);':'diffuseColor.rgb*=1.-.59*joint73;'}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,${gold?'.295':'.82'},joint73);`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     ${gold?'metalnessFactor=mix(metalnessFactor,.86,joint73);':''}`)
   };
   m.userData.pack31=true;m.name='V6 entrance / '+key;cache.set(key,m);
  }
  const {position:p,normal:n,uv}=mesh.geometry.attributes;
  for(let i=0;i<p.count;i++){
   const u=Math.abs(n.getX(i))>.5?p.getZ(i)+z:p.getX(i)+x;
   const v=Math.abs(n.getY(i))>.5?p.getZ(i)+z:p.getY(i)+y;
   uv.setXY(i,u/scale,v/scale)
  }
  uv.needsUpdate=true;mesh.material=cache.get(key)
 }
}
