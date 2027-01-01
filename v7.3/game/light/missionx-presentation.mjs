// 2023 Porsche Mission X Concept by Ddiaz Design, CC BY-NC-SA 4.0.
// Original source texture and indexed vertex bytes; compatible rigid/material batches.
// Concept lighting and hinge motion are approximations using only the supplied parts.
import {vehicleOptics} from './su7-presentation.mjs';
const names=['getX','getY','getZ','getW'];
const read=(a,i,k)=>a[names[k]](i);

// Original vertex attributes are shared by many groups. Compact only the *referenced*
// local vertex numbers in a split part; retain each seam/UV/tangent/material assignment.
function segment(geo,sub=null){
 const source=geo.index;if(!source)throw Error('Mission X requires the verified indexed source');
 const n=geo.attributes.position.count;
 if(sub===null)return {indices:source.array,kept:null,n};
 const renum=new Int32Array(n).fill(-1), kept=[], ix=new Uint32Array(sub.length);
 for(let i=0;i<sub.length;i++){const v=sub[i];if(renum[v]===-1){renum[v]=kept.length;kept.push(v)}ix[i]=renum[v]}
 return {indices:ix,kept,n:kept.length};
}
function bake(T,batch){
 const records=batch.records, geo=new T.BufferGeometry(),attrs=Object.keys(records[0].mesh.geometry.attributes);
 const verts=records.reduce((n,r)=>n+r.part.n,0),ilen=records.reduce((n,r)=>n+r.part.indices.length,0);
 const I=verts<=65535?new Uint16Array(ilen):new Uint32Array(ilen);
 const arrays={};for(const attr of attrs){const size=records[0].mesh.geometry.attributes[attr].itemSize;arrays[attr]=new Float32Array(verts*size)}
 const p=new T.Vector3(),nv=new T.Matrix3();
 let base=0,off=0;
 for(const {mesh,frame,part} of records){
  const reversed=frame.determinant()<0,G=mesh.geometry.attributes;nv.getNormalMatrix(frame);
  for(const key of attrs){
   const a=G[key],arity=a.itemSize,out=arrays[key];let off=(base*arity);
   const fast=!a.isInterleavedBufferAttribute&&!a.normalized;
   for(let i=0;i<part.n;i++){
    const v=part.kept?part.kept[i]:i;
    if(key==='position'||key==='normal'||key==='tangent'){
     p.set(a.getX(v),a.getY(v),a.getZ(v));
     if(key==='position')p.applyMatrix4(frame);else if(key==='normal')p.applyNormalMatrix(nv);else p.transformDirection(frame);
     out[off++]=p.x;out[off++]=p.y;out[off++]=p.z;
     if(key==='tangent')out[off++]=a.getW(v)*(reversed?-1:1);
    }else if(fast){const s=v*arity;for(let c=0;c<arity;c++)out[off++]=a.array[s+c]}
    else for(let c=0;c<arity;c++)out[off++]=read(a,v,c);
   }
  }
  for(let i=0;i<part.indices.length;i+=3){
   I[off++]=base+part.indices[i];I[off++]=base+part.indices[i+(reversed?2:1)];I[off++]=base+part.indices[i+(reversed?1:2)];
  }
  base+=part.n;
 }
 for(const key of attrs)geo.setAttribute(key,new T.BufferAttribute(arrays[key],records[0].mesh.geometry.attributes[key].itemSize));
 geo.setIndex(new T.BufferAttribute(I,1));geo.computeBoundingSphere();
 const mesh=new T.Mesh(geo,batch.mat);mesh.name=batch.tag;mesh.userData.su7DynamicPart=true;
 if(batch.mat.userData.isCarBodyPaint)mesh.userData.hkPbrPanel=true;
 mesh.castShadow=!batch.mat.transparent;mesh.receiveShadow=true;
 if(batch.mat.transparent)mesh.renderOrder=batch.mat.userData.hkInnerGlass?2:3;
 batch.parent.add(mesh);return mesh;
}

export function prepareMissionXModel(gltf,T,clone,city=null){
 const source=gltf?.scene;if(!source)throw Error('Mission X original model missing');source.updateMatrixWorld(true);
 const root=new T.Group();root.name='Porsche Mission X road root';
 const sprung=new T.Group();sprung.name='Mission X sprung body';sprung.position.y=.54;root.add(sprung);
 // Original +Z nose, source right-handed; exact 100x conversion from delivered model.
 const transform=new T.Matrix4().makeScale(-100,100,-100);
 const offsetY=.16707871,offsetX=-.02868628,offsetZ=.065870165;
 transform.setPosition(offsetX,offsetY,offsetZ);
 const boxFor=()=>new T.Box3(),wheelBoxes=Array.from({length:4},boxFor);
 const srcWheels=[333,314,377,352];let sourceMeshes=0,sourceTriangles=0;
 source.traverse(o=>{
  if(!o.isMesh)return;sourceMeshes++;sourceTriangles+=o.geometry.index.count/3;
  const i=srcWheels.indexOf(o.userData.vhSourceNode);if(i<0)return;
  const f=transform.clone().multiply(o.matrixWorld),a=o.geometry.attributes.position,v=new T.Vector3();
  for(let n=0;n<a.count;n++)wheelBoxes[i].expandByPoint(v.fromBufferAttribute(a,n).applyMatrix4(f));
 });
 if(sourceMeshes!==217||sourceTriangles!==590774||wheelBoxes.some(i=>i.isEmpty()))throw Error('Mission X source count mismatch '+sourceMeshes+'/'+sourceTriangles);
 const parents={body:sprung},wheels=[],frontSteer=[],calipers=[],radii=[],uprights=[],lifts=[];
 for(let i=0;i<4;i++){
  const hub=new T.Group(),spin=new T.Group(),caliper=new T.Group();
  hub.name='Mission X actual wheel hub '+i;spin.name='Mission X rotating original wheel '+i;caliper.name='Mission X caliper '+i;
  wheelBoxes[i].getCenter(hub.position);radii.push((wheelBoxes[i].max.y-wheelBoxes[i].min.y)*.5);
  lifts.push(.004-wheelBoxes[i].min.y);root.add(hub);hub.add(spin,caliper);
  parents['wheel'+i]=spin;parents['caliper'+i]=caliper;uprights.push(hub);calipers.push(caliper);wheels.push(spin);
  if(i<2)frontSteer.push(hub);
 }
 // Two original A-pillar/roof-hinged doors. Fixed hinge placement is near
 // the observed A-pillar seam, not body center. No rotation about global Y.
 const doorL=new T.Group(),doorR=new T.Group();
 doorL.name='Mission X left Le Mans door';doorR.name='Mission X right Le Mans door';
 doorL.position.set(-.65+offsetX,.64+offsetY-sprung.position.y,-.68+offsetZ);
 doorR.position.set(.697+offsetX,.64+offsetY-sprung.position.y,-.68+offsetZ);
 sprung.add(doorL,doorR);parents.doorL=doorL;parents.doorR=doorR;
 const axisL=new T.Vector3(.30,.35,.23).normalize(),axisR=new T.Vector3(-.30,.35,.23).normalize();
 const column=new T.Group(),steering=new T.Group();
 column.name='Mission X steering column actual plane';steering.name='Mission X cockpit wheel';
 column.position.set(-.276476+offsetX,.584515+offsetY-sprung.position.y,-.450004+offsetZ);
 column.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(0,.211484,.977382).normalize());
 column.add(steering);sprung.add(column);parents.steering=steering;
 root.updateMatrixWorld(true);
 const frames=new Map();for(const p of Object.values(parents))frames.set(p,p.matrixWorld.clone().invert());
 const mats=new Map(),paintMats=[],lamps={head:[],brake:[],reverse:[],left:[],right:[]},batches=new Map();
 function material(old,kind){
  const key=old.uuid+'|'+kind;if(mats.has(key))return mats.get(key);
  let m=old.clone();
  if(old.name==='EXT_GLASS'){
   m=new T.MeshPhysicalMaterial({name:'Mission X original panoramic laminated glass',color:0x50646c,
    metalness:0,roughness:.052,ior:1.52,reflectivity:.5,opacity:.105,transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,envMapIntensity:1.1});
   m.userData.hkVehicleGlass=true;
  }else if(old.name==='EXT_WHEEL_GLASS'||old.name==='NAV_GLASS'){
   // The source wheel lens is a transparent aerodynamic cover above actual rim.
   // Keep authored opacity/texture mask; replace expensive screen-space transmission.
   m.transmission=0;m.transparent=true;m.depthWrite=false;m.forceSinglePass=true;
   m.opacity=old.name==='EXT_WHEEL_GLASS'?.16:.22;m.roughness=.12;
  }else if(['EXT_BODY','Ex_B_normal','EXT_OTHER_CARBON'].includes(old.name)){
   if(!m.isMeshPhysicalMaterial){const ph=new T.MeshPhysicalMaterial();ph.copy(m);m=ph;}
   m.name='Mission X '+old.name+' satin bronze lacquer';m.roughness=Math.max(.18,old.roughness);
   m.clearcoat=1;m.clearcoatRoughness=.10;m.ior=1.52;m.envMapIntensity=1.32;
   m.userData.isCarBodyPaint=true;paintMats.push(m);
  }else if(old.name==='EXT_Tyre'){
   m.name='Mission X original dark tyre tread and sidewall';m.metalness=0;m.roughness=.84;m.envMapIntensity=.58;
  }else if(kind in lamps){
   m.emissive.setHex(0xffffff);m.emissiveIntensity=0;m.emissiveMap=null;
   m.name='Mission X authored '+kind+' emitter';m.toneMapped=false;lamps[kind].push(m);
  }else if(['INT_PLASTIC','INT_BROWN_ALCNT','STEER_WHITE_ALCNT'].includes(old.name)){
   m.metalness=Math.min(m.metalness,.15);m.roughness=Math.max(m.roughness,.52);
  }
  if(['INT_PLASTIC','INT_CARBON','INT_BROWN_ALCNT'].includes(old.name)){
   // Source coincident liner/carbon/plastic material patches: tiny depth bias
   // only on these cabin trim overlays; not on rolling tires or the lacquer.
   m.polygonOffset=true;
   m.polygonOffsetUnits=old.name==='INT_PLASTIC'?-2:old.name==='INT_CARBON'?-1:0;
   m.polygonOffsetFactor=m.polygonOffsetUnits;
  }
  if(['MISSION_X_LABEL','SIDE_LABEL','SEAT_PORSCHE','INT_STICKER','REAR_RIM_LABEL','caliper_2'].includes(old.name)){
   m.transparent=false;m.alphaTest=.35;m.depthWrite=true;
   m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
  }else if(m.transparent){m.depthWrite=false;m.forceSinglePass=true;}
  mats.set(key,m);return m;
 }
 let skipped=0,renderTriangles=0;
 source.traverse(o=>{
  if(!o.isMesh)return;
  const G=o.geometry,ix=G.index.array,rr=o.userData.mxTriangleRuns;
  if(!rr)throw Error('Mission X missing verified topology roles '+o.name);
  const groups=new Map();let k=0;
  for(let r=0;r<rr.length;r+=2){
   const role=rr[r],n=rr[r+1]*3;
   if(role==='skip'){skipped+=n/3;k+=n;continue;}
   if(!groups.has(role))groups.set(role,[]);
   const list=groups.get(role);for(let j=0;j<n;j++)list.push(ix[k++]);
  }
  if(k!==ix.length)throw Error('Mission X role/count mismatch '+o.name);
  for(const [label,idx] of groups){
   const [owner,kind='stock']=label.split('/'),parent=parents[owner];if(!parent)throw Error('Mission X unknown rigid group '+owner);
   const mat=material(o.material,kind),atts=Object.keys(G.attributes).sort().map(a=>a+':'+G.attributes[a].itemSize).join(',');
   const key=parent.uuid+'|'+mat.uuid+'|'+atts;let b=batches.get(key);
   if(!b){b={parent,mat,tag:'Mission X '+owner+' / '+mat.name,records:[]};batches.set(key,b)}
   const part=segment(G,idx.length===ix.length?null:idx);
   renderTriangles+=part.indices.length/3;
   b.records.push({mesh:o,frame:frames.get(parent).clone().multiply(transform).multiply(o.matrixWorld),part});
  }
 });
 if(skipped!==8521||renderTriangles!==582253)throw Error('Mission X topology integrity '+skipped+'/'+renderTriangles);
 for(const b of batches.values())bake(T,b);
 for(let i=0;i<4;i++)uprights[i].position.y+=lifts[i]; // keep all actual tread at 4mm; rear source axle ~9mm high.
 root.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(root,true),size=bounds.getSize(new T.Vector3());
 const halfW=Math.max(Math.abs(bounds.min.x),Math.abs(bounds.max.x)),halfL=Math.max(Math.abs(bounds.min.z),Math.abs(bounds.max.z));
 const u=root.userData;
 Object.assign(u,{modelId:'porsche_mission_x',su7SprungBody:sprung,su7DriverLeft:true,wheels,frontSteer,wheelRadii:radii,calipers,
  sedanDoorFR:doorL,sedanDoorFL:doorR,steeringWheelNode:steering,fpvEyeOffset:{right:-.305,up:1.025,fwd:-.10},
  tpsPivotY:.89,tpsDist:6.85,su7Lamps:lamps,paintMats,groundClearance:bounds.min.y,halfL,halfW,
  assetOffset:{x:offsetX,y:offsetY,z:offsetZ},sourceMeshes,sourceTriangles,renderTriangles,renderMeshes:batches.size,
  missionXSkippedCoincident:skipped,doorAxisL:axisL.toArray(),doorAxisR:axisR.toArray()});
 // Stable fields also used by the parked car tick gate.
 u.updateRoadDoors=(car,dt)=>{
  if(car._autoCloseDriverDoorTimer>0){car._autoCloseDriverDoorTimer=Math.max(0,car._autoCloseDriverDoorTimer-dt);if(car._autoCloseDriverDoorTimer===0)car.driverDoorAutoOpen=false;}
  const all=car.doorsOpen?1:0,driver=car.doorsOpen||car.driverDoorAutoOpen?1:0;
  const lerp=(a,b)=>{const v=a+(b-a)*Math.min(1,dt*5.8);return Math.abs(v-b)<.001?b:v;};
  u.sedanBlendAll=lerp(u.sedanBlendAll||0,all);u.sedanBlendFR=lerp(u.sedanBlendFR||0,driver);
  u.doorOpenBlend=Math.max(u.sedanBlendFR,u.sedanBlendAll);
  doorL.quaternion.setFromAxisAngle(axisL,-1.12*u.sedanBlendFR);
  doorR.quaternion.setFromAxisAngle(axisR,1.12*u.sedanBlendAll);
 };
 vehicleOptics(T,root,city,{halfW,halfL,scuffY:.50});
 u.scuffRoadContact=u.scuffSu7Contact;u.clearRoadScuffs=u.clearSu7Scuffs;
 if(Math.abs(bounds.min.y-.004)>.0002||size.z<4.55||size.z>4.57||size.x<2.02||size.x>2.05||paintMats.length<3)throw Error('Mission X meter/paint/ground check '+size.toArray());
 return root;
}
