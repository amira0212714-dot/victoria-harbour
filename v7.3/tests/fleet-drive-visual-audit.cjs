// Actual imported models + shipping Three/GLTFLoader, materials, animation, wear and respray.
// Does not replace standalone in-browser/GPU visual review.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {loadImage,createCanvas}=require('@napi-rs/canvas');
const game=path.resolve(__dirname,'../game'),src=fs.readFileSync(path.join(game,'light/game.js'),'utf8');
const slice=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
global.window=global;global.self=global;global.ProgressEvent=class {};
global.document={createElement:()=>createCanvas(4,4)};global.createImageBitmap=async blob=>loadImage(Buffer.from(await blob.arrayBuffer()));
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE:T,GLTFLoader,SkeletonUtils}=HKLIB;
 const {ROAD_FLEET}=await import(pathToFileURL(path.join(game,'light/road-fleet.mjs')));
 const {makeRoadCar,advanceRoadCar}=await import(pathToFileURL(path.join(game,'source/veh-c/su7-road.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const {cityBindings}=await import(pathToFileURL(path.join(__dirname,'su7-mode-optics-audit.mjs')));
 const {skyRead74}=await import(pathToFileURL(path.join(game,'light/atmosphere.js')));
 const city=cityBindings(src,skyRead74),clamp=(v,a,b)=>Math.min(b,Math.max(v,a));
 const models={
  mercedes_amg_gt_black_series:['amg','prepareAmgModel'],
  porsche_cayenne_turbo_gt:['cayenne','prepareCayenneModel'],
  porsche_911_gt3_rs:['gt3','prepareGT3Model'],
  porsche_mission_x:['missionx','prepareMissionXModel'],
  rolls_royce_phantom_extended:['phantom','preparePhantomModel']
 };
 const selected=ROAD_FLEET.slice(1).filter(v=>!process.argv[2]||v.kind===process.argv[2]);assert.ok(selected.length);
 for(const spec of selected){
  const filename=path.join(game,spec.asset),base=path.dirname(filename),g=JSON.parse(fs.readFileSync(filename));
  const splitFile=path.join(base,'split-images.json'),split=fs.existsSync(splitFile)?JSON.parse(fs.readFileSync(splitFile)):{};
  const readLocal=uri=>{const f=path.resolve(base,uri);assert(f.startsWith(base+path.sep));return fs.readFileSync(f)};
  const urls=[];for(const r of [...g.buffers,...g.images.filter(r=>r.uri)]){
   const row=split[r.uri],b=row?Buffer.concat(row.parts.map(readLocal)):readLocal(r.uri);
   if(row){assert.equal(b.length,row.size);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),row.sha256);}
   if(r.byteLength)assert.equal(b.length,r.byteLength);
   urls.push(r.uri=URL.createObjectURL(new Blob([b],{type:r.mimeType||'application/octet-stream'})));
  }
  const loaded=await new GLTFLoader().parseAsync(JSON.stringify(g),'');urls.forEach(u=>URL.revokeObjectURL(u));
  const [file,fn]=models[spec.kind],m=await import(pathToFileURL(path.join(game,'light/'+file+'-presentation.mjs')));
  const root=m[fn](loaded,T,x=>SkeletonUtils.clone(x),city);
  const u=root.userData,s=makeRoadCar(0,7,spec.kind),car={...spec,mesh:root,curSpd:7,yaw:0,durability:100,lightsOn:true,
   _su7Integration:{state:s,synced:true},halfL:u.halfL,halfW:u.halfW,_autoCloseDriverDoorTimer:.72,driverDoorAutoOpen:true},hkGTA={drivingCar:car};
  const defFinish=0x16789a,finish=new T.MeshPhysicalMaterial({color:defFinish,clearcoat:1});
  const args={THREE:T,clamp,hkGTA,updateSu7Lamps,CUSTOM_RESPRAY_PALETTE:[{hex:defFinish,name:'test'}],hkPaintFinishes:new Map([[defFinish,finish]]),
    PAY_SPRAY_SHOPS:[],hkPaintOwners:new WeakMap,hkPlateOwners:new WeakMap,GROUND_Y:0,hkRoadY:()=>0,wear34:{impactCD:0},bounded71:(v,cap=100)=>Number.isFinite(v)?clamp(v,0,cap):cap};
  const api=Function(...Object.keys(args),slice('const hkWearByRoot=','// A13.')+slice('function animateHKVehicleParts(','// 建立雙岸全柏油')+
      slice('function applyVehicleCustomRespray(','// Fixed pool: each puff')+slice('function registerImpact(c,speed','function updateWear34(')+
      'return {animate:animateHKVehicleParts,wear:hkVehicleWear,impact:registerImpact,garage:applyVehicleCustomRespray};')(...Object.values(args));
  const mesh0=[],paint=[],glass=[];root.traverse(o=>{if(o.isMesh){mesh0.push([o,o.geometry,o.material]);if(o.material.userData.isCarBodyPaint)paint.push(o);if(o.material.userData.hkVehicleGlass)glass.push(o)}});
  const scuffs=()=>paint.reduce((n,o)=>n+o.geometry.attributes.su7Scuff.array.reduce((a,v)=>a+(v>0),0),0);
  assert.ok(paint.length>0&&glass.length>=2);assert.equal(scuffs(),0);
  for(let i=0;i<120;i++){
   advanceRoadCar(s,{drive:i<65?1:-1,right:.3},{},1/120);car.curSpd=s.u;car.steerAngle=s.steer;
   api.animate(car,1/120,i>=65,i/120);
   if(i===10){assert.ok(u.doorOpenBlend>.15,'auto driver door opens');if(!u.updateRoadDoors){assert.ok(u.sedanDoorFR.rotation.y<-.2);assert.equal(u.sedanDoorFL.rotation.y,0);}}
  }
  assert.equal(scuffs(),0,'no beam/striping after driving undamaged');
  assert.ok(u.doorOpenBlend<.25&&Math.abs(u.wheels[0].rotation.x)>.5&&Math.abs(u.steeringWheelNode.rotation.z)>.3);
  if(u.rearSteer)for(let i=0;i<2;i++)assert.equal(u.rearSteer[i].rotation.y,s.angles[i+2]);
  assert.ok(u.su7Lamps.brake.length>0&&u.su7Lamps.brake.every(m=>m.emissiveIntensity>1));
  car.durability=28;car._tiresBlown=true;api.wear(car);assert.equal(scuffs(),0,'stored low durability must not invent a stripe');
  api.impact(car,23,[-1,0]);const marked=scuffs();assert(marked>0,'actual side contact reaches authored material');
  const result=api.garage(car,defFinish);assert.ok(result&&result.bodyMeshes>0);assert.equal(result.newPlate,spec.plate);
  assert.equal(car.durability,100);assert.equal(car._tiresBlown,false);assert.equal(scuffs(),0);
  for(const [o,g,m] of mesh0){assert.equal(o.geometry,g);assert.equal(o.material,m)}
  for(const o of paint)assert(o.material.color.equals(finish.color)&&o.material.clearcoat>0);
  for(const o of glass)assert(o.material.transparent&&o.material.depthWrite===false);
  console.log(spec.kind,JSON.stringify({postRigMeshes:mesh0.length,stablePaint:paint.length,stableGlazing:glass.length,localizedMarkedVertices:marked,plate:result.newPlate,garageMaterialReferencesStable:true}));
 }
})().catch(e=>{console.error(e);process.exitCode=1});
