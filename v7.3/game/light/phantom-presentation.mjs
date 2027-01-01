// Exact 2022 Rolls-Royce Phantom Extended Series II by ig.ghazigfx (CC BY 4.0).
// Source components were grouped offline with exact position/normal/UV tuples.
// No extra body, old proxy model, simplified substitute or invented cabin is loaded.
import {vehicleOptics} from './su7-presentation.mjs';

export function preparePhantomModel(gltf,T,clone,city=null){
 if(!gltf?.scene||!T?.MeshPhysicalMaterial)throw Error('Phantom model/engine missing');
 const root=new T.Group();root.name='Phantom Extended road root';
 const sprung=new T.Group();sprung.name='Phantom sprung body';sprung.position.y=.72;root.add(sprung);
 // Raw Sketchfab vertices are millimetre-like. The original export normalized
 // the scene for the viewer. Game dimensions calibrate the supplied geometry
 // to 5.982 m bumper-to-bumper, once, not with independent axis stretching.
 const scale=5.982/(6331.15966796875-325.77899169921875),
 cx=(6331.15966796875+325.77899169921875)/2,
 cz=(-1077.031982421875+1081.510009765625)/2,
 minY=13.593099594116211,offsetY=.004-minY*scale,
 transform=new T.Matrix4().makeRotationY(-Math.PI/2).scale(new T.Vector3(scale,scale,scale));
 transform.setPosition(cz*scale,offsetY,-cx*scale);
 const source=gltf.scene;source.updateMatrixWorld(true);
 const rawMeshes=[];let triangles=0;
 const wheelBoxes=Array.from({length:4},()=>new T.Box3()),tmp=new T.Box3(),frame=new T.Matrix4();
 source.traverse(o=>{
   if(!o.isMesh)return;
   const role=o.userData.hkPhantomRole,finish=o.userData.hkPhantomFinish;
   if(!role||!finish||!o.geometry?.index)throw Error('Phantom untagged component '+o.name);
   rawMeshes.push(o);triangles+=o.geometry.index.count/3;
   if(/^wheel[0-3]$/.test(role)){
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    frame.multiplyMatrices(transform,o.matrixWorld);tmp.copy(o.geometry.boundingBox).applyMatrix4(frame);
    wheelBoxes[Number(role.slice(-1))].union(tmp);
   }
 });
 if(rawMeshes.length!==59||triangles!==774741||wheelBoxes.some(b=>b.isEmpty()))throw Error('Phantom source/rig mismatch');
 const groups={body:sprung},wheels=[],hubs=[],frontSteer=[],rearSteer=[],hubcaps=[],radii=[],doors={};
 for(let i=0;i<4;i++){
  const b=wheelBoxes[i],hub=new T.Group(),spin=new T.Group(),cap=new T.Group();
  hub.name='Phantom wheel yaw '+i;spin.name='Phantom rolling wheel '+i;cap.name='Phantom self-righting RR wheel badge '+i;
  b.getCenter(hub.position);root.add(hub);hub.add(spin,cap);hubs.push(hub);wheels.push(spin);hubcaps.push(cap);
  radii.push((b.max.y-b.min.y)*.5);(i<2?frontSteer:rearSteer).push(hub);
  groups['wheel'+i]=spin;groups['hubcap'+i]=cap;
 }
 function position(p,x,y,z){
  p.position.set(x,y,z).applyMatrix4(transform);p.position.y-=sprung.position.y;
 }
 for(const [role,x,z] of [['FL',2038,875],['FR',2038,-870.5],['RL',4490,886],['RR',4490,-881.5]]){
  const d=new T.Group();d.name='Phantom original '+role+' '+(role[0]==='R'?'coach':'front')+' door hinge';
  position(d,x,710,z);sprung.add(d);groups[role]=doors[role]=d;
 }
 const column=new T.Group(),sw=new T.Group();column.name='Phantom steering column';sw.name='Phantom original steering wheel';
 position(column,2527.3057,1127.2057,405.38425);
 // PCA of the supplied steering-ring points: normal (.959466,.281825,0) in
 // source XYZ. The actual tilted ring rotates around this normal, not global Y.
 column.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(-.000004,.281825,.959466).normalize());
 column.add(sw);sprung.add(column);groups.steering=sw;
 root.updateMatrixWorld(true);
 const inv=new Map(Object.values(groups).map(p=>[p,p.matrixWorld.clone().invert()]));
 const mats=new Map(),paintMats=[],lamps={head:[],brake:[],reverse:[],left:[],right:[]};
 function finishMat(old,finish){
  const key=old.uuid+'/'+finish;if(mats.has(key))return mats.get(key);
  let m=old.clone();m.name='Phantom original '+finish+' / '+old.name;
  if(finish==='paint'||finish==='bonnet'){
   // Maintain authored two-tone dark body and silver bonnet, with physically
   // separate clearcoat lobe. No paint-geometry replacement during driving.
   m=new T.MeshPhysicalMaterial({name:'Phantom '+(finish==='paint'?'Diamond Black lacquer':'silver bonnet lacquer'),
      color:old.color.clone(),metalness:finish==='paint'?.70:.78,roughness:finish==='paint'?.20:.24,
      clearcoat:1,clearcoatRoughness:.095,ior:1.52,envMapIntensity:1.34,side:old.side});
   m.userData.isCarBodyPaint=true;paintMats.push(m);
  }else if(['glassFront','glassSide','glassRear','lens','leftLens','rightLens','brakeLens','reflector'].includes(finish)){
   const isWindow=finish.startsWith('glass'),isRed=finish==='brakeLens'||finish==='reflector';
   m=new T.MeshPhysicalMaterial({name:'Phantom '+finish,color:isWindow?0x536366:isRed?0xa1160e:0xdbe9ef,metalness:0,
    roughness:isWindow?.065:.14,clearcoat:isWindow?0:.4,clearcoatRoughness:.11,ior:1.52,reflectivity:.5,
    opacity:({glassFront:.13,glassSide:.18,glassRear:.235,lens:.13,leftLens:.28,rightLens:.28,brakeLens:.42,reflector:.48})[finish],
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,envMapIntensity:isRed?.55:1.08});
   m.userData.hkVehicleGlass=isWindow;
   if(finish==='leftLens')lamps.left.push(m);else if(finish==='rightLens')lamps.right.push(m);
  }else if(finish==='tyre'){
   m.name='Phantom authored rubber tread / sidewall';m.color.setHex(0x242426);m.metalness=0;m.roughness=.87;m.envMapIntensity=.52;
  }else if(finish==='cabin'){
   // The source has real seat/door/headrest/column surfaces, but material 5
   // is mathematically black. Use restrained charcoal absorption instead of
   // black-hole/white plastic; no fake replacement meshes or upholstery photos.
   m.color.setHex(0x29282a);m.metalness=0;m.roughness=.79;m.envMapIntensity=.56;
  }else if(finish==='rubber'){
   m.color.setHex(0x141619);m.metalness=0;m.roughness=.62;m.envMapIntensity=.54;
  }else if(finish==='rim'||finish==='chrome'||finish==='badge'||finish==='mirror'){
   m.roughness=Math.max(.145,m.roughness);m.envMapIntensity=1.13;
  }else if(finish in lamps){
   m.emissive.setHex(0xffffff);m.emissiveIntensity=0;m.roughness=Math.max(.24,m.roughness);
   if(finish==='brake')m.color.setHex(0x6b130c);
   if(finish==='left'||finish==='right')m.color.setHex(0x686054);
   lamps[finish].push(m);
  }
  mats.set(key,m);return m;
 }
 for(const old of rawMeshes){
  const {hkPhantomRole:role,hkPhantomFinish:finish}=old.userData,parent=groups[role];
  if(!parent)throw Error('Phantom unknown rigid role '+role);
  const m=finishMat(old.material,finish),mesh=new T.Mesh(old.geometry,m);
  mesh.name=old.name;mesh.userData={...old.userData,su7DynamicPart:true};
  // Attribute arrays/index remain parser-owned and immutable. The matrix is
  // applied to the object instead of allocating 2.3M transformed vertices.
  const f=inv.get(parent).clone().multiply(transform).multiply(old.matrixWorld);
  f.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.castShadow=!m.transparent;mesh.receiveShadow=true;
  if(m.transparent)mesh.renderOrder=m.userData.hkVehicleGlass?4:3;
  if(m.userData.isCarBodyPaint)mesh.userData.hkPbrPanel=true;
  parent.add(mesh);
 }
 // Explicit independent contact lift for each real tyre; no stock proxy radii.
 for(let i=0;i<4;i++)hubs[i].position.y+=.004-wheelBoxes[i].min.y;
 root.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(root),dim=box.getSize(new T.Vector3());
 if(Math.abs(dim.z-5.982)>.002||dim.x<2.13||dim.x>2.17||Math.abs(box.min.y-.004)>.002||paintMats.length!==2||
   Object.values(doors).some(d=>!d.children.some(m=>m.material.userData.hkVehicleGlass)||!d.children.some(m=>m.material.userData.isCarBodyPaint)))
  throw Error('Phantom geometry/material/door calibration failed: '+dim.toArray());
 Object.assign(root.userData,{modelId:'rolls_royce_phantom_extended',su7SprungBody:sprung,wheels,frontSteer,rearSteer,wheelRadii:radii,
   hubcaps,sedanDoorFR:doors.FL,sedanDoorFL:doors.FR,sedanDoorRL:doors.RL,sedanDoorRR:doors.RR,su7DriverLeft:true,steeringWheelNode:sw,
   fpvEyeOffset:{right:-.403,up:1.447,fwd:.173},tpsPivotY:1.25,tpsDist:9.5,su7Lamps:lamps,paintMats,
   groundClearance:box.min.y,halfL:dim.z*.5,halfW:dim.x*.5,sourceMeshes:49,sourceTriangles:773765,renderMeshes:rawMeshes.length,
   assetOffset:{y:offsetY,z:-cx*scale},
   // Coach-door animation owns the complete blend and timer once. The
   // conventional front hinges and opposing rear hinges rotate outward.
   updateRoadDoors(car,dt){
    const u=root.userData;
    if(car._autoCloseDriverDoorTimer>0){car._autoCloseDriverDoorTimer=Math.max(0,car._autoCloseDriverDoorTimer-dt);if(car._autoCloseDriverDoorTimer===0)car.driverDoorAutoOpen=false}
    const targetAll=car.doorsOpen?1:0,targetDriver=(car.doorsOpen||car.driverDoorAutoOpen)?1:0;
    u.sedanBlendAll=(u.sedanBlendAll||0)+(targetAll-(u.sedanBlendAll||0))*Math.min(1,dt*5.6);
    u.sedanBlendFR=(u.sedanBlendFR||0)+(targetDriver-(u.sedanBlendFR||0))*Math.min(1,dt*6.0);
    u.doorOpenBlend=Math.max(u.sedanBlendAll,u.sedanBlendFR);
    doors.FL.rotation.y=-1.02*u.sedanBlendFR;doors.FR.rotation.y=1.02*u.sedanBlendAll;
    doors.RL.rotation.y=1.06*u.sedanBlendAll;doors.RR.rotation.y=-1.06*u.sedanBlendAll;
   }
 });
 vehicleOptics(T,root,city,{halfW:1.00,halfL:dim.z*.5,scuffY:.65});
 root.userData.scuffRoadContact=root.userData.scuffSu7Contact;root.userData.clearRoadScuffs=root.userData.clearSu7Scuffs;
 return root;
}
