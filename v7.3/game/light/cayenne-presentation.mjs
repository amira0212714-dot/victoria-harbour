// Exact Ddiaz Design 2022 Cayenne source. See its asset CREDITS.md (CC BY-NC-SA 4.0).
// No primitive stand-ins, painted-on wheels, geometry simplification or texture substitutions.
import {vehicleOptics} from './su7-presentation.mjs';

const ID='porsche_cayenne_turbo_gt';
const CORNERS=['FL','FR','RL','RR'];
const names=['getX','getY','getZ','getW'];
const read=(a,i,k)=>a[names[k]](i);

// Original vertex attributes are shared by many groups. Compact only the *referenced*
// local vertex numbers in a split part; retain each seam/UV/tangent/material assignment.
function segment(geo,sub=null){
 const source=geo.index;if(!source)throw Error('Cayenne requires the verified indexed source');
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

export function prepareCayenneModel(gltf,T,clone,city=null){
 if(!gltf?.scene||!T?.MeshPhysicalMaterial)throw Error('Cayenne model/engine missing');
 // Read-only rig extraction: do not mutate parser-cached original objects, geometry or materials.
 // No need to instantiate 2,833 source nodes again for each car.
 const source=gltf.scene;source.updateMatrixWorld(true);
 const root=new T.Group();root.name='Cayenne road root';
 const sprung=new T.Group();sprung.name='Cayenne sprung body';sprung.position.y=.70;root.add(sprung);
 const transform=new T.Matrix4().makeScale(-100,100,-100);  // source +Z nose -> game -Z, in metres
 transform.setPosition(0,.004-.00125976459,-.0035070953);
 const wheelBoxes=Array.from({length:4},()=>new T.Box3());
 let originalTriangles=0,sourceMeshes=0;
 source.traverse(o=>{
  if(!o.isMesh)return;sourceMeshes++;originalTriangles+=o.geometry.index.count/3;
  const role=o.userData.hkRigidRole||'';
  if(!/^(?:wheel|tyre)[0-3]$/.test(role))return;
  const i=Number(role.slice(-1)),frame=transform.clone().multiply(o.matrixWorld),p=new T.Vector3();
  const a=o.geometry.attributes.position;for(let n=0;n<a.count;n++)wheelBoxes[i].expandByPoint(p.fromBufferAttribute(a,n).applyMatrix4(frame));
 });
 if(sourceMeshes!==1412||originalTriangles!==250917||wheelBoxes.some(b=>b.isEmpty()))throw Error('Cayenne source/rig mismatch (wrong vehicle file?)');
 const parent={body:sprung},wheels=[],frontSteer=[],calipers=[],radii=[],uprights=[],lift=[],doors={};
 for(let i=0;i<4;i++){
  const box=wheelBoxes[i],hub=new T.Group(),spin=new T.Group(),cal=new T.Group();hub.name='Cayenne upright '+CORNERS[i];spin.name='Cayenne rolling '+CORNERS[i];cal.name='Cayenne caliper '+CORNERS[i];
  box.getCenter(hub.position);lift[i]=.004-box.min.y;radii[i]=(box.max.y-box.min.y)*.5;
  hub.add(spin,cal);root.add(hub);uprights.push(hub);wheels.push(spin);calipers.push(cal);
  if(i<2)frontSteer.push(hub);parent['wheel'+i]=parent['tyre'+i]=spin;parent['caliper'+i]=cal;
 }
 for(let i=0;i<4;i++){
  const d=new T.Group(),corner=CORNERS[i];d.name='Cayenne real door '+corner;
  d.position.set(i%2?.905:-.905,.70-sprung.position.y,i<2?-.853:.236);
  sprung.add(d);parent[corner]=doors[corner]=d;
 }
 const column=new T.Group(),sw=new T.Group();column.name='Cayenne steering column axis';
 column.position.set(-.39425,1.08043+.0027402354-sprung.position.y,-.35068-.0035070953);
 // Axis from the plane of the 7,352-triangle steering-wheel component, original tilt retained.
 column.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(.000025,.404168,.914685).normalize());
 sw.name='Cayenne working steering wheel';column.add(sw);sprung.add(column);parent.steering=sw;
 root.updateMatrixWorld(true);
 const frames=new Map();for(const group of Object.values(parent))frames.set(group,group.matrixWorld.clone().invert());
 const mats=new Map(),batches=new Map(),paintMats=[],lamps={head:[],brake:[],reverse:[],left:[],right:[]};
 const replace=(old,kind,inner)=>{
  const id=old.uuid+'|'+kind+'|'+inner;
  if(mats.has(id))return mats.get(id);
  let m=old.clone(); m.name=old.name;
  if(kind==='glass'||kind==='screen'||kind==='lens'){
   const lens=kind==='lens';
   m=new T.MeshPhysicalMaterial({name:'Cayenne '+(lens?'clear lamp lens':kind==='screen'?'laminated windscreen':'side / rear glazing')+(inner?' cabin side':' exterior'),
    color:lens?0xddeaf0:0x54626a,metalness:0,roughness:lens?.12:.062,clearcoat:lens?.52:0,clearcoatRoughness:.10,
    ior:1.52,reflectivity:.50,transparent:true,opacity:lens?.17:kind==='screen'?.135:.185,depthWrite:false,
    side:lens?T.DoubleSide:T.FrontSide,forceSinglePass:true,envMapIntensity:1.07});
   m.userData.hkVehicleGlass=!lens;m.userData.hkInnerGlass=inner;
  }else if(kind==='paint'){
   // Keep the two physically different authored base colours (graphite/bronze),
   // texture slots and source normals; add the lacquer lobe under the shared city reflections.
   if(!m.isMeshPhysicalMaterial){const x=new T.MeshPhysicalMaterial();x.copy(m);m=x}
   m.name=old.name==='Paint_2'?'Cayenne bronze metallic accent':'Cayenne graphite metallic paint';
   m.clearcoat=1;m.clearcoatRoughness=old.name==='Paint_2'?.125:.095;m.roughness=Math.max(.17,old.roughness);m.ior=1.52;m.envMapIntensity=1.25;
   m.userData.isCarBodyPaint=true;paintMats.push(m);
  }else if(kind==='tyre'){
   // The original wheel atlas actually contains the photographed dark sidewall + tread;
   // keeping its UV/base/normal slots matters. Rubber is not the adjacent bronze alloy.
   m.name='Cayenne atlas tread and sidewall';m.metalness=0;m.roughness=.86;m.envMapIntensity=.62;
  }else if(kind in lamps){
   m.name='Cayenne '+kind+' lamp insert';m.emissiveMap=m.map;m.emissive.setHex(0xffffff);m.emissiveIntensity=0;lamps[kind].push(m);
  }
  // The source has 16 exact tail-lamp/paint coincidences and 3 exact
  // cabin speaker-grille/liner coincidences. Resolve only those material roles;
  // no depth bias or doubled foil on the coat. All authored triangles remain.
  if(kind==='brake'||old.name.endsWith('2022Grille6A_Material')){
   m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
  }
  if(m.transparent&&!m.userData.hkVehicleGlass){m.depthWrite=false;m.forceSinglePass=true}
  mats.set(id,m);return m;
 };
 source.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const geo=mesh.geometry,G=geo.attributes,o=mesh.userData,I=geo.index.array,blocks=[];
  if(o.hkTriangleRuns){
   const runs=o.hkTriangleRuns,groups=new Map();let k=0;
   for(let i=0;i<runs.length;i+=2){const label=runs[i],n=runs[i+1]*3;if(!groups.has(label))groups.set(label,[]);const list=groups.get(label);for(let j=0;j<n;j++)list.push(I[k++]);}
   if(k!==I.length)throw Error('Cayenne triangle coverage: '+mesh.name);
   for(const [role,ix] of groups)blocks.push([role,segment(geo,ix)]);
  }else{if(!o.hkRigidRole)throw Error('Cayenne mesh has no motion ownership: '+mesh.name);blocks.push([o.hkRigidRole,segment(geo)])}
  for(const [description,part] of blocks){
   const [owner,finish]=description.split('/'),p=parent[owner];
   if(!p)throw Error('Cayenne missing rig group '+owner);
   const old=mesh.material,inner=!!(finish&&mesh.name.includes('WindowInside_'));
   const kind=finish||(/^tyre/.test(owner)?'tyre':/2022Paint_Material$|^Paint_2$/.test(old.name)?'paint':'original');
   const mat=replace(old,kind,inner),attr=Object.keys(G).sort().map(k=>k+':'+G[k].itemSize).join(',');
   const key=p.uuid+'|'+mat.uuid+'|'+attr;let b=batches.get(key);
   if(!b){b={parent:p,mat,tag:'Cayenne '+owner+' / '+mat.name,records:[]};batches.set(key,b)}
   const f=frames.get(p).clone().multiply(transform).multiply(mesh.matrixWorld);
   b.records.push({mesh,part,frame:f});
  }
 });
 for(const b of batches.values())bake(T,b);
 // The source rear tyres sit about 3 mm higher than its front tyres. Seat each actual
 // rim/tyre/caliper assembly on its contact plane; do not displace the body or change radii.
 for(let i=0;i<4;i++)uprights[i].position.y+=lift[i];
 root.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(root,true),width=bounds.max.x-bounds.min.x,length=bounds.max.z-bounds.min.z;
 Object.assign(root.userData,{modelId:ID,su7SprungBody:sprung,wheels,frontSteer,wheelRadii:radii,calipers,
  sedanDoorFR:doors.FL,sedanDoorFL:doors.FR,sedanDoorRL:doors.RL,sedanDoorRR:doors.RR,su7DriverLeft:true,steeringWheelNode:sw,
  fpvEyeOffset:{right:-.393,up:1.365,fwd:-.042},tpsPivotY:1.18,tpsDist:8.0,
  su7Lamps:lamps,paintMats,groundClearance:bounds.min.y,halfL:length*.5,halfW:width*.5,
  assetOffset:{y:.0027402354,z:-.0035070953},sourceMeshes,sourceTriangles:originalTriangles,renderMeshes:batches.size});
 vehicleOptics(T,root,city,{halfW:Math.min(.995,width*.5),halfL:length*.5,scuffY:.68});
 root.userData.scuffRoadContact=root.userData.scuffSu7Contact;root.userData.clearRoadScuffs=root.userData.clearSu7Scuffs;
 if(Math.abs(bounds.min.y-.004)>.001||width<2.17||width>2.21||length<4.93||length>4.96||paintMats.length<2)throw Error('Cayenne real-scale/material calibration failed');
 return root;
}
