// 2022/23 Porsche 911 GT3 RS Weissach (992), exact VTDAT23 source.
// Attribution: https://sketchfab.com/3d-models/porsche-911-gt3-rs-weissach-549c25c48c474274be5373f1f2fe20a8
// Creative Commons BY 4.0. See model CREDITS.md. No generated substitute geometry.
import {vehicleOptics} from './su7-presentation.mjs';
const ID='porsche_911_gt3_rs';
const CORNERS=['FL','FR','RL','RR'];
const names=['getX','getY','getZ','getW'];
const read=(a,i,k)=>a[names[k]](i);

// Original vertex attributes are shared by many groups. Compact only the *referenced*
// local vertex numbers in a split part; retain each seam/UV/tangent/material assignment.
function segment(geo,sub=null){
 const source=geo.index;if(!source)throw Error('GT3 requires the verified indexed source');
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


export function prepareGT3Model(gltf,T,clone,city=null){
 if(!gltf?.scene||!T?.MeshPhysicalMaterial)throw Error('GT3 source/engine missing');
 const src=gltf.scene;src.updateMatrixWorld(true);
 const root=new T.Group();root.name='Porsche 911 GT3 RS Weissach road root';
 const sprung=new T.Group();sprung.name='GT3 sprung body';sprung.position.y=.48;root.add(sprung);
 // Source coordinates are already in metres (+Z nose, +X left). Road uses -Z nose.
 const tf=new T.Matrix4().makeScale(-1,1,-1);tf.setPosition(0,.00828326,-.00541696);
 const by=new Map();
 src.traverse(o=>{if(Number.isInteger(o.userData.hkGT3SourceNode))by.set(o.userData.hkGT3SourceNode,o)});
 for(const i of [160,189,169,180,143,154,163,174,183])if(!by.has(i))throw Error('GT3 missing authored pivot '+i);
 const parent={body:sprung},wheels=[],frontSteer=[],rearSteer=[],calipers=[],uprights=[],radii=[],lifts=[];
 const p=new T.Vector3();
 const rawNode=(i)=>by.get(i);
 const toRoad=(v)=>v.applyMatrix4(tf);
 const wheelRootIDs=[160,189,169,180],tyreIDs=[154,183,163,174];
 for(let i=0;i<4;i++){
  const hub=new T.Group(),rolling=new T.Group(),cal=new T.Group();
  hub.name='GT3 articulated upright '+CORNERS[i];rolling.name='GT3 authored rolling wheel '+CORNERS[i];cal.name='GT3 fixed-to-upright brake caliper '+CORNERS[i];
  hub.position.copy(toRoad(rawNode(wheelRootIDs[i]).getWorldPosition(new T.Vector3())));
  const tyre=rawNode(tyreIDs[i]),box=new T.Box3();
  // Use source tyre tread, not the rim geometry: 20/21-inch wheels are staggered.
  const a=tyre.geometry.attributes.position,frame=tf.clone().multiply(tyre.matrixWorld);
  for(let n=0;n<a.count;n++)box.expandByPoint(p.fromBufferAttribute(a,n).applyMatrix4(frame));
  radii[i]=(box.max.y-box.min.y)*.5;lifts[i]=.004-box.min.y;
  root.add(hub);hub.add(rolling,cal);uprights.push(hub);wheels.push(rolling);calipers.push(cal);
  (i<2?frontSteer:rearSteer).push(hub);
  parent['wheel'+i]=parent['tyre'+i]=rolling;parent['caliper'+i]=cal;
 }
 const mkDoor=(x)=>{const q=new T.Group();q.name=x<0?'GT3 left real door':'GT3 right real door';
  // Measured forward edge of the authored skin is source +Z .74; hinge sits
  // inside the skin at +Z .69 and 0.79 from centre (not on a tyre/fender).
  q.position.set(x,.525+.00828326-sprung.position.y,-.69-.00541696);sprung.add(q);return q;};
 const doorL=parent.doorL=mkDoor(-.79),doorR=parent.doorR=mkDoor(.79);
 const column=new T.Group(),sw=new T.Group();column.name='GT3 original steering axis';
 column.position.copy(toRoad(rawNode(143).getWorldPosition(new T.Vector3())));column.position.y-=sprung.position.y;
 const axis=new T.Vector3(0,1,0).transformDirection(rawNode(143).matrixWorld).transformDirection(tf);
 if(axis.z<0)axis.negate();column.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis);
 sw.name='GT3 authentic moving steering wheel';column.add(sw);sprung.add(column);parent.steering=sw;
 root.updateMatrixWorld(true);
 const frames=new Map();for(const group of Object.values(parent))frames.set(group,group.matrixWorld.clone().invert());
 const mats=new Map(),batches=new Map(),paintMats=[],lamps={head:[],brake:[],reverse:[],left:[],right:[]};
 const replace=(old,kind)=>{
  const key=old.uuid+'|'+kind;if(mats.has(key))return mats.get(key);
  let m=old.clone();m.name=old.name;
  if(kind==='glass'||kind==='screen'){
   m=new T.MeshPhysicalMaterial({name:'GT3 real '+(kind==='screen'?'laminated windscreen':'tinted clear side/rear pane'),
    color:0x55636b,metalness:0,roughness:.065,transparent:true,opacity:kind==='screen'?.13:.18,
    depthWrite:false,side:T.DoubleSide,forceSinglePass:true,ior:1.52,reflectivity:.50,envMapIntensity:1.10});
   m.userData.hkVehicleGlass=true;
  }else if(kind==='paint'){
   if(!m.isMeshPhysicalMaterial){const p=new T.MeshPhysicalMaterial();p.copy(m);m=p}
   // Preserve original finished red paint base and tiled flake normal (all original bytes).
   m.name='GT3 original metallic red flake lacquer';m.clearcoat=1;m.clearcoatRoughness=.095;
   m.roughness=Math.max(.15,m.roughness);m.ior=1.52;m.envMapIntensity=1.32;
   m.userData.isCarBodyPaint=true;paintMats.push(m);
  }else if(kind==='tyre'){
   m.name='GT3 genuine textured dark tyre';m.metalness=0;m.roughness=.86;m.envMapIntensity=.56;
  }else if(kind==='lens'||kind==='redLens'){
   const red=kind==='redLens';
   m=new T.MeshPhysicalMaterial({name:'GT3 '+(red?'original red tail cover':'clear lamp cover'),color:red?0xa02017:0xc6dce5,
    metalness:0,roughness:red?.22:.075,ior:1.5,transparent:true,opacity:red?.42:.10,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,envMapIntensity:red?.48:.8});
  }else if(kind in lamps){
   m.name='GT3 actual '+kind+' emitter';m.emissive.setHex(0xffffff);m.emissiveIntensity=0;
   // The head, tail, reverse and each amber indicator have their own genuine source mesh.
   if(kind==='head'&&m.map)m.emissiveMap=m.map;
   else m.emissiveMap=null;
   lamps[kind].push(m);
  }else{
   // Use authored, mostly dark cabin PBR channels, retaining every source map.
   if(/^INT_|^Seat_|^int_|^Carpet_/.test(old.name)&&!old.map&&m.color.r===0&&m.color.g===0&&m.color.b===0){
    m.color.setRGB(.006,.006,.007);m.metalness=Math.min(.2,m.metalness);m.roughness=Math.max(.37,m.roughness);
   }
   if(/^INT_CLUSTER|^INT_DECALS/.test(old.name)&&m.emissiveMap)m.emissiveIntensity=.65;
   if(old.name==='EXT_GRILL'){m.alphaTest=.45;m.transparent=false;m.depthWrite=true;}
   if(/^EXT_DECAL|^EXT_Logo|^ext_Decal|^INT_DECAL|^INT_Stitch/.test(old.name)){
    m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
   }
  }
  if(m.transparent&&!m.userData.hkVehicleGlass){m.depthWrite=false;m.forceSinglePass=true}
  if(m.isMeshPhysicalMaterial&&m.specularColor){m.specularColor.r=Math.min(1,m.specularColor.r);m.specularColor.g=Math.min(1,m.specularColor.g);m.specularColor.b=Math.min(1,m.specularColor.b)}
  if(m.clearcoat>0&&kind!=='paint')m.clearcoatRoughness=Math.max(.085,m.clearcoatRoughness||0);
  mats.set(key,m);return m;
 };
 let sourceMeshes=0,sourceTriangles=0,skip=0;
 function ownerNode(mesh){
  let n=mesh;while(n&&!Array.isArray(n.userData.hkGT3PrimitiveRuns))n=n.parent;return n;
 }
 src.traverse(mesh=>{
  if(!mesh.isMesh)return;sourceMeshes++;
  const n=ownerNode(mesh),r=n?.userData.hkGT3PrimitiveRuns;
  const g=mesh.geometry,I=g.index.array;sourceTriangles+=I.length/3;
  if(!r)throw Error('GT3 motion ownership metadata missing '+mesh.name);
  // Only the plate node uses two primitives; its two source primitives are
  // both fixed. Their index counts independently identify them.
  const run=r.length===1?r[0]:r.find(a=>a.filter((x,i)=>i%2).reduce((s,v)=>s+v,0)*3===I.length);
  if(!run)throw Error('GT3 primitive coverage mismatch '+mesh.name);
  const groups=new Map();let k=0;
  for(let i=0;i<run.length;i+=2){const label=run[i],count=run[i+1]*3;
   if(label==='skip'){skip+=count/3;k+=count;continue}
   if(!groups.has(label))groups.set(label,[]);const list=groups.get(label);for(let j=0;j<count;j++)list.push(I[k++]);
  }
  if(k!==I.length)throw Error('GT3 triangle coverage mismatch '+mesh.name);
  for(const [desc,ix] of groups){
   const [owner,finish]=desc.split('/'),group=parent[owner];if(!group)throw Error('GT3 missing owned part '+owner);
   const old=mesh.material,kind=finish||(/^tyre/.test(owner)?'tyre':old.name==='CarPaint_flake'?'paint':
    /^EXT_GLASS_RED$/.test(old.name)?'redLens':/^EXT_GLASS(?:_NM)?$/.test(old.name)?'lens':'original');
   const mat=replace(old,kind),attrs=Object.keys(g.attributes).sort().map(k=>k+':'+g.attributes[k].itemSize).join(',');
   const key=group.uuid+'|'+mat.uuid+'|'+attrs;
   let batch=batches.get(key);if(!batch){batch={parent:group,mat,tag:'GT3 '+owner+' / '+mat.name,records:[]};batches.set(key,batch)}
   const part=segment(g,ix.length===I.length?null:ix),frame=frames.get(group).clone().multiply(tf).multiply(mesh.matrixWorld);
   batch.records.push({mesh,part,frame});
  }
 });
 if(sourceMeshes!==171||sourceTriangles!==824904||skip!==6818)throw Error('GT3 exact source/skip verification failed '+[sourceMeshes,sourceTriangles,skip]);
 for(const batch of batches.values())bake(T,batch);
 for(let i=0;i<4;i++)uprights[i].position.y+=lifts[i];
 root.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(root,true),size=bounds.getSize(new T.Vector3());
 if(Math.abs(bounds.min.y-.004)>.001||size.x<2.02||size.x>2.04||size.z<4.59||size.z>4.62||!doorL.children.length||!doorR.children.length||!sw.children.length||paintMats.length!==1)
  throw Error('GT3 metre scale, ground plane or rig validation failed '+JSON.stringify([size.toArray(),bounds.min.y,paintMats.length]));
 Object.assign(root.userData,{modelId:ID,su7SprungBody:sprung,wheels,frontSteer,rearSteer,wheelRadii:radii,calipers,
  sedanDoorFR:doorL,sedanDoorFL:doorR,su7DriverLeft:true,steeringWheelNode:sw,
  fpvEyeOffset:{right:-.34,up:1.052,fwd:-.13},tpsPivotY:.99,tpsDist:7.0,
  su7Lamps:lamps,paintMats,groundClearance:bounds.min.y,halfL:size.z*.5,halfW:size.x*.5,
  assetOffset:{y:.00828326,z:-.00541696},sourceMeshes,sourceTriangles,renderMeshes:batches.size,gt3DuplicateFacesRemoved:skip});
 vehicleOptics(T,root,city,{halfW:.95,halfL:size.z*.5,scuffY:.56});
 root.userData.scuffRoadContact=root.userData.scuffSu7Contact;root.userData.clearRoadScuffs=root.userData.clearSu7Scuffs;
 return root;
}
