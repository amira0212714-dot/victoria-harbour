// Ground-aligned presentation of the supplied Xiaomi SU7 Ultra race model.
// The road root is owned by gameplay; model correction and animation never move it.
export function prepareSu7Model(gltf,THREE,clone){
 const root=new THREE.Group();root.name='SU7_road_root';
 const model=clone(gltf.scene);model.name='SU7_original_model';
 root.add(model);root.updateMatrixWorld(true);
 const get=name=>model.getObjectByName(name)||model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
 const required=name=>{const o=get(name);if(!o)throw Error('SU7 missing '+name);return o};
 // Object_98 is an exact triangle-for-triangle duplicate of Object_90.
 // Object_94 is a lower-detail overlapping alternate front bumper; choose Object_92.
 required('Object_98').removeFromParent();required('Object_94').removeFromParent();
 const box=new THREE.Box3().setFromObject(model,true);
 if(box.isEmpty()||!Number.isFinite(box.min.y)||box.max.y-box.min.y<1)throw Error('SU7 invalid original geometry');
 const offsetY=-box.min.y+0.004,offsetZ=-(box.min.z+box.max.z)*.5;
 model.position.y+=offsetY;model.position.z+=offsetZ;root.updateMatrixWorld(true);
 const mats=new Map(),paintMats=[];
 const replace=(old,name)=>{
  if(mats.has(old))return mats.get(old);
  let m=old.clone();
  if(name==='LEGO_Yellow.001'){
   m=new THREE.MeshPhysicalMaterial({name:'SU7 Lightning Yellow metallic clearcoat',color:old.color.clone(),metalness:.58,roughness:.23,clearcoat:1,clearcoatRoughness:.095,ior:1.52,envMapIntensity:1.45});
   m.userData.isCarBodyPaint=true;paintMats.push(m);
  }else if(name==='Car_Paint'){
   m=new THREE.MeshPhysicalMaterial({name:'SU7 dark trim clearcoat',color:old.color.clone(),metalness:.52,roughness:.22,clearcoat:.85,clearcoatRoughness:.12,envMapIntensity:1.3});
  }else if(name==='Window'){
   m=new THREE.MeshPhysicalMaterial({name:'SU7 tinted clear glazing',color:0xb8d6e1,metalness:0,roughness:.13,clearcoat:1,clearcoatRoughness:.08,ior:1.50,reflectivity:.9,transparent:true,opacity:.23,depthWrite:false,side:THREE.DoubleSide,envMapIntensity:1.25});
  }else if(name.startsWith('HeadLight_Glass')){
   m=new THREE.MeshPhysicalMaterial({name:'SU7 clear lamp lens',color:0xd9e9f2,metalness:0,roughness:.14,clearcoat:.8,clearcoatRoughness:.09,ior:1.5,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide,envMapIntensity:1.1});
  }else if(name==='LEGO_Trans-Red'){
   m=new THREE.MeshPhysicalMaterial({name:'SU7 red rear light lens',color:old.color.clone(),metalness:0,roughness:.16,clearcoat:.9,clearcoatRoughness:.10,transparent:true,opacity:.64,depthWrite:false,envMapIntensity:1.1});
  }else {
   // Preserve original PBR maps; do not replace the supplied carbon fibre or cabin materials.
   if('envMapIntensity'in m)m.envMapIntensity=1.0;
  }
  mats.set(old,m);return m;
 };
 model.traverse(o=>{
  if(!o.isMesh)return;
  const orig=Array.isArray(o.material)?o.material:[o.material];
  const next=orig.map(m=>replace(m,m.name));
  o.material=Array.isArray(o.material)?next:next[0];
  o.castShadow=!next.some(m=>m.transparent);o.receiveShadow=true;
  if(next.some(m=>m.transparent))o.renderOrder=2;
  if(next.some(m=>m.userData.isCarBodyPaint))o.userData.hkPbrPanel=true;
 });
 // The supplied racing cluster contains an atlas placeholder and overlapping
 // dial pieces. Reuse its original screen geometry with a live, correctly mapped display.
 const dashboard=required('Object_39');
 dashboard.material=dashboard.material.clone();
 dashboard.material.name='SU7 matte cockpit dashboard';
 dashboard.material.color.setHex(0x22262b);dashboard.material.metalness=.10;dashboard.material.roughness=.67;
 const seat=required('Object_174');seat.material=seat.material.clone();
 seat.material.color.setHex(0x292d34);seat.material.metalness=0;seat.material.roughness=.83;
 const screen=required('Object_41');
 for(const n of ['Object_5','Object_7','Object_9','Object_11','Object_13','Object_15','Object_78','Object_113'])required(n).visible=false;
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=384;
 const ctx=canvas.getContext('2d'),tex=new THREE.CanvasTexture(canvas);
 tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
 screen.geometry=screen.geometry.clone();root.updateMatrixWorld(true);
 const pos=screen.geometry.attributes.position,uv=new Float32Array(pos.count*2),points=[];
 for(let i=0;i<pos.count;i++)points.push(root.worldToLocal(screen.localToWorld(new THREE.Vector3().fromBufferAttribute(pos,i))));
 const loX=Math.min(...points.map(q=>q.x)),hiX=Math.max(...points.map(q=>q.x)),loY=Math.min(...points.map(q=>q.y)),hiY=Math.max(...points.map(q=>q.y));
 for(let i=0;i<pos.count;i++){uv[2*i]=(points[i].x-loX)/(hiX-loX);uv[2*i+1]=(points[i].y-loY)/(hiY-loY);}
 screen.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 screen.material=new THREE.MeshBasicMaterial({name:'SU7 live racing display',map:tex,toneMapped:false,side:THREE.DoubleSide});
 const updateCluster=(speed=0,gear='P',rpm=0,left=false,right=false,lights=false,wing=false,boost=false)=>{
  ctx.fillStyle='#10151d';ctx.fillRect(0,0,768,384);ctx.strokeStyle='#273747';ctx.lineWidth=2;ctx.strokeRect(16,16,736,352);
  ctx.font='600 34px sans-serif';ctx.fillStyle='#bbc9d4';ctx.fillText('TRACK',42,64);
  ctx.textAlign='right';ctx.fillStyle=boost?'#ff8e2c':'#c0d1db';ctx.fillText(boost?'BOOST':'SU7 ULTRA',724,64);
  ctx.textAlign='center';ctx.fillStyle='#f1f5f7';ctx.font='700 150px sans-serif';ctx.fillText(String(Math.round(Math.abs(speed))),384,224);
  ctx.fillStyle='#91a6b7';ctx.font='32px sans-serif';ctx.fillText('km/h',384,265);
  ctx.textAlign='left';ctx.font='700 72px sans-serif';ctx.fillStyle='#e9c657';ctx.fillText(gear,50,224);
  ctx.textAlign='right';ctx.font='26px sans-serif';ctx.fillStyle='#a2bac9';ctx.fillText(lights?'LIGHTS ON':'LIGHTS OFF',720,280);
  ctx.textAlign='left';for(let i=0;i<20;i++){ctx.fillStyle=i<Math.floor(Math.max(0,Math.min(1,rpm))*20)?(i>15?'#ffb04b':'#37b8a5'):'#27323e';ctx.fillRect(42+i*34,314,28,22)}
  ctx.fillStyle=left?'#64ef9f':'#283841';ctx.fillText('◀',48,107);ctx.textAlign='right';ctx.fillStyle=right?'#64ef9f':'#283841';ctx.fillText('▶',720,107);
  tex.needsUpdate=true;
 };
 updateCluster();
 // Pivots use the actual source wheel anchors, not their names alone. Each spin
 // node has an independent steering parent so neither rotation distorts the mesh.
 const wheels=[],frontSteer=[],radii=[],wheelNames=['wheel_lf.child_41','wheel_lf.child.002_43','wheel_lf.child.001_42','wheel_lf.child.003_44'];
 for(let i=0;i<wheelNames.length;i++){
  const o=required(wheelNames[i]);
  root.updateMatrixWorld(true);
  const world=o.getWorldPosition(new THREE.Vector3()),local=root.worldToLocal(world.clone());
  const b=new THREE.Box3().setFromObject(o,true);
  const rad=(b.max.y-b.min.y)*.5;
  if(!Number.isFinite(rad)||rad<.25||rad>.48)throw Error('SU7 wheel radius invalid');
  const steering=new THREE.Group();steering.name='SU7_steer_'+i;steering.position.copy(local);root.add(steering);
  const spin=new THREE.Group();spin.name='SU7_spin_'+i;steering.add(spin);root.updateMatrixWorld(true);spin.attach(o);
  if(i<2)frontSteer.push(steering);wheels.push(spin);radii.push(rad);
 }
 // Steering wheel: actual left-hand-drive source, with the pivot at the mesh centre.
 const sw=required('steeringwheel_38'),swBox=new THREE.Box3().setFromObject(sw,true);
 const steerWheel=new THREE.Group();steerWheel.name='SU7_steering_wheel_pivot';steerWheel.position.copy(root.worldToLocal(swBox.getCenter(new THREE.Vector3())));root.add(steerWheel);root.updateMatrixWorld(true);steerWheel.attach(sw);
 // Door geometry uses the actual model piece. Other three doors comprise their
 // supplied painted skins and window panes; no invented interior or alternate old model.
 const door=(name,windowName,x,z)=>{
  const pivot=new THREE.Group();pivot.name='SU7_'+name+'_hinge';pivot.position.set(x,.62+offsetY,z+offsetZ);root.add(pivot);root.updateMatrixWorld(true);
  pivot.attach(required(name));pivot.attach(required(windowName));return pivot;
 };
 const driverDoor=door('door_dside_f_9','window_lf_45',-.83,-.84);
 const passDoor=door('misc_6_31','window_rf_47',.83,-.84);
 const rearLeft=door('misc_8_33','window_lr_46',-.79,.29);
 const rearRight=door('misc_7_32','window_rr_48',.79,.29);
 const lampNodes=(names,kind)=>{
  const made=[];
  for(const name of names){
   required(name).traverse(o=>{
    if(!o.isMesh)return;
    const v=o.material.clone();v.name='SU7 '+kind;
    if(v.emissive){v.emissive.setHex(0xffffff);v.emissiveIntensity=0;}
    o.material=v;made.push(v);
   });
  }return made;
 };
 const lamps={
  head:lampNodes(['headlight_l_14','headlight_r_15'],'headlamp'),
  brake:lampNodes(['brakelight_7','taillight_l_39','taillight_r_40'],'rear lamps'),
  reverse:lampNodes(['reversinglight_l_36','reversinglight_r_37'],'reverse'),
  left:lampNodes(['indicator_lf_21','indicator_lr_22'],'left turn'),
  right:lampNodes(['indicator_rf_23','indicator_rr_24'],'right turn')
 };
 // Note: no chassisBodyNode assigned. The old game suspension branch wrote
 // an absolute y to that object, and previous integration assigned the ROAD root.
 // Grade/bank still follow hkSetY; the model offset remains immutable.
 root.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(root,true);
 Object.assign(root.userData,{modelId:'xiaomi_su7_ultra',wheels,frontSteer,wheelRadii:radii,steeringWheelNode:steerWheel,
   sedanDoorFR:driverDoor,sedanDoorFL:passDoor,sedanDoorRL:rearLeft,sedanDoorRR:rearRight,su7DriverLeft:true,
   fpvEyeOffset:{right:-.39,up:1.03,fwd:-.11},tpsPivotY:1.10,tpsDist:7.7,
   su7Lamps:lamps,paintMats,updateCluster,assetOffset:{y:offsetY,z:offsetZ},groundClearance:bounds.min.y,
   halfW:Math.max(-bounds.min.x,bounds.max.x),halfL:Math.max(-bounds.min.z,bounds.max.z)});
 if(Math.abs(bounds.min.y-.004)>.012)throw Error('SU7 contact alignment failed '+bounds.min.y);
 return root;
}
export function updateSu7Lamps(car,braking,timeSec){
 const lamps=car.mesh?.userData?.su7Lamps;if(!lamps)return;
 const blink=Math.floor(timeSec*3.2)%2===0;
 const emit=(mats,color,power)=>{for(const m of mats){if(m.emissive){m.emissive.setHex(color);m.emissiveIntensity=power;}}};
 emit(lamps.head,0xf4f8ff,car.lightsOn?2.5:0);emit(lamps.brake,0xff1909,braking?3.5:car.lightsOn?.7:0);
 emit(lamps.reverse,0xeaf4ff,car.curSpd<-.25?2:0);
 emit(lamps.left,0xff9a05,blink&&(car.hazardLights||car.turnSignal===-1)?2.1:0);
 emit(lamps.right,0xff9a05,blink&&(car.hazardLights||car.turnSignal===1)?2.1:0);
}
