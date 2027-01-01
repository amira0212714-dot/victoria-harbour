// 2021 Mercedes-Benz AMG GT Black Series, Ddiaz Design (CC BY-NC-SA 4.0).
// See the asset's CREDITS.md. No generated stand-ins, new wraps or replacement interiors.
import {vehicleOptics} from './su7-presentation.mjs';

// Additional original light emitters in node 78 (source triangle offset, count).
// Amber rear mask islands measured against UV1/emission image 27. The neutral
// rear-facing outer sections of the separate lower-centre bumper light are used
// for reversing; not the red reflectors, hot centre stop light, or plate lamps.
const originalLensRanges={
 rearTurnL:[20110,1,20115,15,20134,9,20147,5],
 rearTurnR:[17269,1,17275,15,17294,9,17307,5],
 reverse:[122,11,135,11,198,15,221,14,238,1,248,8,258,8],
};
const geometryCache=new WeakMap();
function partition(T,g,ranges){
 if(!ranges)return new Map([['fixed',g]]);
 if(geometryCache.has(g))return geometryCache.get(g);
 const I=g.index?.array;if(!I||I.length%3)throw Error('AMG: invalid indexed mesh');
 const labels=['fixed',...Object.keys(ranges)],at=new Uint8Array(I.length/3);
 for(let j=1;j<labels.length;j++){const r=ranges[labels[j]];
  for(let k=0;k<r.length;k+=2){const a=r[k],b=a+r[k+1];if(a<0||b>at.length)throw Error('AMG: bad triangle range');at.fill(j,a,b)}
 }
 const pools=Array.from(labels,()=>[]);for(let i=0;i<at.length;i++){const p=pools[at[i]];p.push(I[3*i],I[3*i+1],I[3*i+2])}
 const result=new Map();for(const [i,iv] of pools.entries()){
  if(!iv.length||labels[i]==='double')continue;
  if(iv.length===I.length){result.set(labels[i],g);continue}
  // Compact draws, not coincident meshes. Copy all source attributes including UV1-3,
  // tangent.w and original normals. Normalized attributes stay byte-for-byte exact.
  const geo=new T.BufferGeometry(),src=[],local=new Int32Array(g.attributes.position.count).fill(-1);
  const idx=new (g.attributes.position.count>65535?Uint32Array:Uint16Array)(iv.length);
  for(let j=0;j<iv.length;j++){const v=iv[j]; if(local[v]===-1){local[v]=src.length;src.push(v)}idx[j]=local[v]}
  for(const [key,a] of Object.entries(g.attributes)){
   const stride=a.isInterleavedBufferAttribute?a.data.stride:a.itemSize,off=a.isInterleavedBufferAttribute?a.offset:0,
    data=a.isInterleavedBufferAttribute?a.data.array:a.array,size=a.itemSize,target=new data.constructor(src.length*size);
   for(let j=0;j<src.length;j++)for(let k=0;k<size;k++)target[j*size+k]=data[src[j]*stride+off+k];
   geo.setAttribute(key,new T.BufferAttribute(target,size,a.normalized));
  }
  geo.name=g.name+' '+labels[i];geo.setIndex(new T.BufferAttribute(idx,1));geo.computeBoundingBox();geo.computeBoundingSphere();result.set(labels[i],geo);
 }
 geometryCache.set(g,result);return result;
}

export function prepareAmgModel(gltf,T,clone,city=null){
 const root=new T.Group();root.name='AMG_GT_Black_Series_road';
 const scene=clone(gltf.scene),metric=new T.Group();metric.name='AMG source-to-metres';metric.scale.setScalar(100);metric.rotation.y=Math.PI;
 metric.add(scene);root.add(metric);root.updateMatrixWorld(true);
 const by=[];scene.traverse(o=>{if(Number.isInteger(o.userData.vhSourceNode))by[o.userData.vhSourceNode]=o});
 for(const i of [7,15,23,31,39,42,45,48,41,44,47,50,74,82,90])if(!by[i])throw Error('AMG missing source node '+i);
 const raw=new T.Box3().setFromObject(metric,true),offsetY=.004-raw.min.y,offsetZ=-(raw.min.z+raw.max.z)/2;
 if(raw.max.z-raw.min.z<4.5||raw.max.z-raw.min.z>4.7)throw Error('AMG: invalid source dimensions');
 metric.position.set(0,offsetY,offsetZ);root.updateMatrixWorld(true);
 const p=(name,x,y,z)=>{const a=new T.Group();a.name=name;a.position.set(x,y+offsetY,z+offsetZ);root.add(a);return a};
 const doorL=p('AMG original left door hinge',-.897,.575,-.347),doorR=p('AMG original right door hinge',.897,.575,-.347);
 const column=p('AMG steering column axis',-.425,.768,.073);column.rotation.x=-.287;
 const steeringWheelNode=new T.Group();steeringWheelNode.name='AMG actual cockpit wheel';column.add(steeringWheelNode);
 const lamps={head:[],brake:[],reverse:[],left:[],right:[]},paintMats=[],tinted=new Map(),converted=new Map();
 const glazing=(type)=>{
  if(tinted.has(type))return tinted.get(type);const m=new T.MeshPhysicalMaterial({
   name:'AMG glass '+type,color:type==='headlamp'?0x91989b:0x506269,metalness:0,roughness:type==='headlamp'?.048:.064,
   transparent:true,opacity:({windshield:.12,backglass:.205,quarter:.22,side:.17,headlamp:.075})[type],depthWrite:false,
   side:T.DoubleSide,forceSinglePass:true,ior:1.52,reflectivity:.5,envMapIntensity:1.08});
  m.userData.hkVehicleGlass=true;tinted.set(type,m);return m;
 };
 const mat=(i,role,source)=>{
  if(i===90)return glazing((role==='doorL'||role==='doorR')?'side':role);
  if(i===89)return glazing('headlamp');
  const kind=i===82?'paint':i===78?role:role==='rubber'?'rubber':i===87?'red-tail-lens':i===91?'red-reflector':'standard';
  const key=source.uuid+':'+kind;if(converted.has(key))return converted.get(key);
  let m=source.clone();
  if(i===82){
   m=new T.MeshPhysicalMaterial({name:'AMG factory metallic silver',color:source.color.clone(),metalness:source.metalness,roughness:.26,
    clearcoat:1,clearcoatRoughness:.09,ior:1.52,envMapIntensity:1.38,side:source.side});
   m.userData.isCarBodyPaint=true;paintMats.push(m);
  }else if([41,44,47,50].includes(i)){
   const tyre=role==='rubber';m.name=tyre?'AMG authored tyre tread and sidewall':'AMG authored rim and brake rotor';
   m.metalness=tyre?0:.76;m.roughness=tyre?.84:.34;m.envMapIntensity=tyre?.56:1.08;
  }else if(i===74||i===75||i===76){
   m.name='AMG cabin '+i;m.transparent=false;m.depthWrite=true;m.alphaTest=.4;
   m.metalness=Math.min(i===74?.22:.08,m.metalness);m.roughness=Math.max(.57,m.roughness);
   // The source emissive texture is a cockpit instruments mask, NOT white cabin paint.
   if(m.emissiveMap)m.emissiveIntensity=.63;
  }else if(i===87||i===91){
   m.transmission=0;m.transparent=true;m.depthWrite=false;m.forceSinglePass=true;m.roughness=.12;m.opacity=.27;
   m.color.setHex(0xa12015);m.name=i===87?'AMG red tail lens':'AMG lower reflector';m.emissive.setHex(0x000000);if(i===87){
    // A red polymer lens absorbs short wavelengths. Do not let the studio/city
    // probe bleach the illuminated brake covers into white headlamps.
    m.opacity=.55;m.roughness=.22;m.envMapIntensity=.44;m.specularIntensity=.24;m.toneMapped=false;lamps.brake.push(m);
   }
  }else if(i===78){
   m.name='AMG light '+role;
   if(role==='turnL'||role==='turnR'){m.emissiveMap=null;lamps[role==='turnL'?'left':'right'].push(m)}
   else if(role==='reverse'){m.emissiveMap=null;lamps.reverse.push(m)}
   else if(role==='rearTurnL'||role==='rearTurnR'){lamps[role==='rearTurnL'?'left':'right'].push(m)}
   else if(role==='head'){lamps.head.push(m)}
   else if(role==='rear'){lamps.brake.push(m)}
   m.emissiveIntensity=0;
  }else if([10,18,26,34,52,62,64].includes(i)){
   // Alpha-cut badge/mesh panels write depth: no transparency sorting against the windows.
   m.transparent=false;m.alphaTest=.39;m.depthWrite=true;
  }
  converted.set(key,m);return m;
 };
 const movable=[];const wheelHolders=[],wheels=[],frontSteer=[],radii=[];
 // Four independently spinning authored wheels. Calipers remain stationary under
 // front steering/rear hub pivots, rather than revolving with the road wheels.
 for(let j=0;j<4;j++){
  const wheel=by[[39,42,45,48][j]],hub=wheel.getWorldPosition(new T.Vector3()),bounds=new T.Box3().setFromObject(wheel,true);
  const s=new T.Group();s.name='AMG wheel yaw '+['FL','FR','RL','RR'][j];s.position.copy(hub);root.add(s);
  const w=new T.Group();w.name='AMG wheel spin '+j;s.add(w);root.updateMatrixWorld(true);w.attach(wheel);s.attach(by[[7,15,23,31][j]]);
  wheelHolders.push(s);wheels.push(w);radii.push((bounds.max.y-bounds.min.y)*.5);if(j<2)frontSteer.push(s);
 }
 for(const old of by){
  if(!old?.isMesh)continue;const id=old.userData.vhSourceNode;
  // This ~2–4mm offset duplicate cabin glazing is not the glass covering the external
  // lights. Use just the outer double-sided cabin panes, including from the driver's seat.
  if(id===86){old.visible=false;old.userData.su7DynamicPart=true;continue}
  const gems=partition(T,old.geometry,id===78?{...old.userData.vhParts,...originalLensRanges}:old.userData.vhParts),orig=old.material,parent=old.parent;
  for(const [part,geometry] of gems){
   let mesh;
   if(gems.size===1&&geometry===old.geometry){mesh=old}
   else{
    mesh=new T.Mesh(geometry);mesh.name=old.name+'_'+part;mesh.position.copy(old.position);mesh.quaternion.copy(old.quaternion);mesh.scale.copy(old.scale);parent.add(mesh);
   }
   mesh.geometry=geometry;mesh.material=mat(id,part,orig);mesh.userData={vhSourceNode:id,vhPart:part,su7DynamicPart:true};mesh.castShadow=!mesh.material.transparent;mesh.receiveShadow=true;
   if(mesh.material.userData.isCarBodyPaint)mesh.userData.hkPbrPanel=true;
   if(mesh.material.userData.hkVehicleGlass)mesh.renderOrder=9;
   if(part==='doorL'||part==='turnL')movable.push([doorL,mesh]);
   if(part==='doorR'||part==='turnR')movable.push([doorR,mesh]);
   if(part==='steering')movable.push([steeringWheelNode,mesh]);
  }
  // Detect split by geometry identity even when only one surviving region remains.
  if(!(gems.size===1&&gems.values().next().value===old.geometry))old.removeFromParent();
 }
 root.updateMatrixWorld(true);for(const [pivot,m] of movable)pivot.attach(m);
 if(!doorL.children.length||!doorR.children.length||steeringWheelNode.children.length!==1)throw Error('AMG incomplete door/steering rig');
 let sprung=p('AMG sprung body',0,.47,0);
 root.updateMatrixWorld(true);for(const o of [metric,doorL,doorR,column])sprung.attach(o);
 root.updateMatrixWorld(true);const box=new T.Box3().setFromObject(root,true);
 const halfW=Math.max(-box.min.x,box.max.x),halfL=Math.max(-box.min.z,box.max.z);
 Object.assign(root.userData,{modelId:'mercedes_amg_gt_black_series',su7SprungBody:sprung,su7DriverLeft:true,
  wheels,frontSteer,wheelRadii:radii,steeringWheelNode,sedanDoorFR:doorL,sedanDoorFL:doorR,
  fpvEyeOffset:{right:-.425,up:1.047+offsetY,fwd:-(.52+offsetZ)},tpsPivotY:.99,tpsDist:6.85,
  su7Lamps:lamps,paintMats,assetOffset:{y:offsetY,z:offsetZ},halfW,halfL,groundClearance:box.min.y,
  amgWheelHolders:wheelHolders,amgSourceDuplicateFacesSkipped:70});
 vehicleOptics(T,root,city,{halfW,halfL,scuffY:.57});
 if(Math.abs(box.min.y-.004)>.006)throw Error('AMG ground contact invalid');
 return root;
}
