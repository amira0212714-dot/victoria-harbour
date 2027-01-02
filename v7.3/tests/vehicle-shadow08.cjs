// Execute the shipping cadence and align helper using real game Three objects,
// the six original glTF cars, and the real per-car drivetrain simulation.
// No actual GPU rendering: renderer callbacks count the shadow decisions.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {loadImage,createCanvas}=require('@napi-rs/canvas');
const game=path.resolve(process.env.VH_GAME||path.join(__dirname,'../game')),src=fs.readFileSync(process.argv[2]||path.join(game,'light/game.js'),'utf8');
const slice=(code,a,b)=>{const i=code.indexOf(a),j=code.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return code.slice(i,j)};
global.window=global;global.self=global;global.ProgressEvent=class {};
global.document={createElement:()=>createCanvas(4,4)};global.createImageBitmap=async blob=>loadImage(Buffer.from(await blob.arrayBuffer()));
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE:T,GLTFLoader,SkeletonUtils,OutputPass}=HKLIB;
 const {ROAD_FLEET}=await import(pathToFileURL(path.join(game,'light/road-fleet.mjs')));
 const {makeRoadCar,advanceRoadCar}=await import(pathToFileURL(path.join(game,'source/veh-c/su7-road.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const {cityBindings}=await import(pathToFileURL(path.join(game,'../tests/su7-mode-optics-audit.mjs')));
 const {skyRead74}=await import(pathToFileURL(path.join(game,'light/atmosphere.js')));
 const {grade74,lut74}=await import(pathToFileURL(path.join(game,'light/render74.js')));
 const city=cityBindings(src,skyRead74),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const models={
  xiaomi_su7_ultra:['su7','prepareSu7Model'],
  mercedes_amg_gt_black_series:['amg','prepareAmgModel'],
  porsche_cayenne_turbo_gt:['cayenne','prepareCayenneModel'],
  porsche_911_gt3_rs:['gt3','prepareGT3Model'],
  porsche_mission_x:['missionx','prepareMissionXModel'],
  rolls_royce_phantom_extended:['phantom','preparePhantomModel']
 };
 function schedule(code,car){
  let shadowPasses=0,mainPasses=0;
  const status={clock:0},shadowMap={enabled:true,autoUpdate:true,needsUpdate:false};
  const shadows=()=>({visible:true,castShadow:true,shadow:{map:{},needsUpdate:false},target:{position:new T.Vector3()}});
  const env={THREE:T,renderer:{shadowMap,domElement:{addEventListener(){}}},
   document:{getElementById:()=>({textContent:'',setAttribute(){},addEventListener(){}}),addEventListener(){}},
   window:{addEventListener(){}},showToast(){},dirSunMoonLight:shadows(),hkNearSun:shadows(),hkMidSun:shadows(),
   hkGTA:{drivingCar:car,timeFlowMode:'normal',weather:'clear'},playerState:{mode:'driving_car'},
   hkMirror:{dirty:false,dir:new T.Vector3(1,0,0),inFrame:true},nextGenPostState:{teleportResetFrames:0,prevViewProjValid:true},
   skyDome:{material:{uniforms:{uSunDir:{value:new T.Vector3(.4,.9,0).normalize()}}}},
   waterMesh:{visible:true},hkSubmerged:{render:fn=>fn()},status};
  const chunk=slice(code,'const hkCadence=(()=>{','window.__hkShadowSchedule=hkCadence.info;');
  const api=Function(...Object.keys(env),'let __simClockSec=0;\n'+chunk+'\nreturn {cadence:hkCadence,setClock:t=>{__simClockSec=t}}')(...Object.values(env));
  return {env,api,frame(t,{mirror=true,visible=true,heading=0}={}){
   api.setClock(t);env.hkMirror.dir.set(Math.cos(heading),0,Math.sin(heading));api.cadence.plan(mirror,visible);
   const reused=api.cadence.skip;
   api.cadence.main(()=>{mainPasses++;if(shadowMap.autoUpdate)shadowPasses++;},mirror);
   assert.equal(shadowMap.autoUpdate,true,'autoUpdate restored');return reused;
  },get passCount(){return [mainPasses,shadowPasses]}};
 }
 let baseline=process.env.VH_BASE_JS?fs.readFileSync(process.env.VH_BASE_JS,'utf8'):null;
 let revisions=0,moveFrames=0,idleSkips=0,activeDrivers=0,baseStale=0;
 let latestCar=null;
 for(const spec of ROAD_FLEET){
  const filename=path.join(game,spec.asset),base=path.dirname(filename),g=JSON.parse(fs.readFileSync(filename));
  const splitFile=path.join(base,'split-images.json'),split=fs.existsSync(splitFile)?JSON.parse(fs.readFileSync(splitFile)):{};
  const readLocal=uri=>{const f=path.resolve(base,uri);assert(f.startsWith(base+path.sep)||f.startsWith(path.dirname(base)+path.sep));return fs.readFileSync(f)};
  const urls=[];for(const r of [...g.buffers,...g.images.filter(r=>r.uri)]){
   const row=split[r.uri],b=row?Buffer.concat(row.parts.map(readLocal)):readLocal(r.uri);
   if(row){assert.equal(b.length,row.size);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),row.sha256);}
   if(r.byteLength)assert.equal(b.length,r.byteLength);
   urls.push(r.uri=URL.createObjectURL(new Blob([b],{type:r.mimeType||'application/octet-stream'})));
  }
  const loaded=await new GLTFLoader().parseAsync(JSON.stringify(g),'');urls.forEach(u=>URL.revokeObjectURL(u));
  const [file,fn]=models[spec.kind],m=await import(pathToFileURL(path.join(game,'light/'+file+'-presentation.mjs')));
  const root=m[fn](loaded,T,x=>SkeletonUtils.clone(x),city),parent=new T.Group();parent.add(root);
  const u=root.userData,s=makeRoadCar(0,7,spec.kind),car={...spec,mesh:root,curSpd:7,yaw:0,durability:100,lightsOn:true,
   _su7Integration:{state:s,synced:true},halfL:u.halfL,halfW:u.halfW,_autoCloseDriverDoorTimer:.72,driverDoorAutoOpen:true},hkGTA={drivingCar:car};
  const args={THREE:T,clamp,hkGTA,updateSu7Lamps};
  const animate=Function(...Object.keys(args),slice(src,'const hkWearByRoot=','// A13.')+slice(src,'function animateHKVehicleParts(','// 建立雙岸全柏油')+'return animateHKVehicleParts;')(...Object.values(args));
  // Exact game init freezes on leaf geometry; don't touch those transforms.
  root.traverse(o=>{if(o.isMesh&&!o.children.length){o.updateMatrix();o.matrixAutoUpdate=false}});
  const test=schedule(src,car),old=baseline&&schedule(baseline,car);
  let stale=0,oldStale=0;
  // Normal driving, braking/reversing, low-speed turns, sun anchor movement
  // less than the old 1 m skip threshold: cover 60/30 Hz and both cadence paths.
  for(let hz of [60,30]){
   const dt=1/hz;test.api.cadence.reset();old?.api.cadence.reset();
   for(let i=0;i<hz*2;i++){
    advanceRoadCar(s,{drive:i<hz?1:-1,right:.35*Math.sin(i*.05)},{wet:hz===30?.7:0},dt,(x,z)=>{root.position.x+=x;root.position.z+=z;});
    car.yaw=s.yaw;root.rotation.y=s.yaw;car.curSpd=s.u;car.steerAngle=s.steer;
    animate(car,dt,i>=hz,i/hz);root.updateMatrixWorld(true);
    // near light can move with a fraction of the car's travel and still hit the baseline threshold
    for(const trial of [test,old].filter(Boolean)){
     const t=trial.env.hkNearSun.target.position;t.copy(root.position);
    }
    const frame={mirror:hz===60,visible:hz===60,heading:i*.11};
    if(test.frame(i/hz,frame))stale++;
    if(old?.frame(i/hz,frame))oldStale++;
    moveFrames++;
   }
  }
  assert.equal(stale,0,spec.kind+' stale moving image');if(old)assert(oldStale>0,'baseline reproduction required');
  // Freeze the entire rig. The same scene should retain one-in-two frame reuse.
  test.api.cadence.reset();let parked=0;
  for(let i=0;i<60;i++)if(test.frame(i/60))parked++;
  assert.equal(parked,30,spec.kind+' static reuse');idleSkips+=parked;
  // Force the candidate to reuse; a local moving wheel on a stationary car
  // must invalidate and then be able to reuse once that exact pose was rendered.
  test.api.cadence.reset();test.frame(0);
  u.frontSteer[0].rotation.y+=.09;assert.equal(test.frame(1/60),false);
  assert.equal(test.frame(2/60),true);
  test.api.cadence.reset();test.frame(0);
  u.wheels[0].rotation.x+=.05;assert.equal(test.frame(1/60),false);
  // Different same-lane car at unchanged anchor, old depth must not leak.
  const fake={mesh:new T.Group()};test.env.hkGTA.drivingCar=fake;assert.equal(test.frame(2/60),false);
  test.env.playerState.mode='outdoor';assert.equal(test.frame(3/60),false);assert.equal(test.frame(4/60),true);
  assert.equal(test.passCount[0]-test.passCount[1],32,'only actual reuse frames lose a shadow pass');
  revisions+=test.api.cadence.info().vehicleRefresh;activeDrivers++;baseStale+=oldStale;
  console.log(spec.kind,JSON.stringify({baselineStale:oldStale,fixedStale:stale,stationaryReuse:parked,castPoseChangedFrames:test.api.cadence.info().vehicleRefresh}));
  latestCar=car;
 }
 // Actual final-frame alignment: same light footprints, snapped against final
 // rendered car position, no rendering operation in the alignment helper.
 const cam=new T.PerspectiveCamera(68,16/9,.1,4000),lights=[new T.DirectionalLight(),new T.DirectionalLight(),new T.DirectionalLight()];
 for(const l of lights){l.position.set(100,180,-90);l.target.position.set(0,0,0);l.castShadow=true;}
 const [wide,near,mid]=lights,car=latestCar,playerState={mode:'driving_car',pos:car.mesh.position.clone()};
 const env={THREE:T,p1Frame:null,camera:cam,hkGTA:{drivingCar:car},playerState,renderer:{shadowMap:{enabled:true}},
  dirSunMoonLight:wide,hkNearSun:near,hkMidSun:mid,adaptive74:{range:104},graphicsConfig:{preset:'ultra'}};
 const align=Function(...Object.keys(env),slice(src,'const hkAxisX=','scene.add(dirSunMoonLight);')+'return {alignDrivingShadow08,hkAlignShadow}')(...Object.values(env));
 const dir=new T.Vector3().subVectors(wide.position,wide.target.position).normalize();
 const axisX=new T.Vector3(dir.z,0,-dir.x).normalize(),axisY=new T.Vector3().crossVectors(dir,axisX).normalize();
 for(let i=0;i<200;i++){
  car.mesh.position.add(new T.Vector3(.19,.005,-.29));align.alignDrivingShadow08();
  for(const [l,extent] of [[wide,104],[near,22],[mid,55]]){
   const pitch=extent*2/l.shadow.mapSize.x;
   const err=l.target.position.clone().sub(car.mesh.position);
   assert(Math.abs(err.dot(axisX))<=pitch/2+1e-10);assert(Math.abs(err.dot(axisY))<=pitch/2+1e-10);assert(Math.abs(err.dot(dir))<1e-8);
   assert.equal(l.shadow.camera.right,extent);assert(l.position.clone().sub(l.target.position).normalize().distanceTo(dir)<1e-10);
  }
 }
 // Execute the actual output pass setup and begin() with real Three camera and
 // actual model; ensure old world pose is transformed by the current camera.
 const outputPass=new OutputPass(),rt=()=>new T.WebGLRenderTarget(320,180),composer={renderTarget1:rt(),renderTarget2:rt()};
 const state={currViewProjMat:new T.Matrix4(),prevViewProjMat:new T.Matrix4(),prevViewProjValid:true,teleportResetFrames:0};
 const tEnv={THREE:T,composer,outputPass,duskClear10:{value:0},globalUniforms:{uDaylight:{value:.8},uSunsetGlow:{value:0}},sceneDepthTexture:new T.DepthTexture(),
  renderer:{shadowMap:{enabled:true},domElement:{addEventListener(){}}},nextGenPostState:state,camera:cam,hkGTA:{drivingCar:car},
  playerState,dirSunMoonLight:wide,lut74,grade74,cinemaLensPass:{},sceneMsaaRT:{samples:4},motionBlurPass:{enabled:true}};
 const extracted=slice(src,'const hkTemporal=(()=>{','\n    })();\n')+'\n})();\nreturn hkTemporal;';
 const temporal=Function(...Object.keys(tEnv),extracted)(...Object.values(tEnv));
 const cameraUpdate=()=>{cam.updateMatrixWorld(true);state.currViewProjMat.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);};
 car.mesh.updateMatrixWorld(true);cam.position.set(car.mesh.position.x+4,5,car.mesh.position.z+7);cam.lookAt(car.mesh.position);cameraUpdate();
 temporal.begin();const uu=outputPass.uniforms,oldWorld=new T.Vector3(0,.72,0).applyMatrix4(car.mesh.matrixWorld);
 assert.equal(uu.hkOldCarView08.value.w,0);assert.equal(uu.hkCarRay08.value.w,450);
 car.mesh.position.x+=.4;car.mesh.updateMatrixWorld(true);cam.position.x+=.3;cam.lookAt(car.mesh.position);cameraUpdate();temporal.begin();
 const expected=oldWorld.applyMatrix4(cam.matrixWorldInverse),oldView=uu.hkOldCarView08.value;
 assert(new T.Vector3(oldView.x,oldView.y,oldView.z).distanceTo(expected)<1e-8);
 assert.equal(uu.hkOldCarRay08.value.w,450);assert(outputPass.material.fragmentShader.includes('shadowFootprint08(point,hkOldCarView08,hkOldCarRay08)'));
 temporal.reset();temporal.begin();assert.equal(uu.hkOldCarView08.value.w,0);assert.equal(uu.hkHasPrevious.value,0);
 if(process.env.VH_SHADOW_GLSL)fs.writeFileSync(process.env.VH_SHADOW_GLSL,JSON.stringify({vertex:outputPass.material.vertexShader,fragment:outputPass.material.fragmentShader,chunk:T.ShaderChunk}));
 console.log('TOTAL',JSON.stringify({activeDrivers,moveFrames,baseStale,fixedStale:0,idleSkips,poseForcedUpdates:revisions,finalAlignedFrames:200,actualTemporalUniformsPassed:true,noGpuRendering:true}));
})().catch(e=>{console.error(e);process.exitCode=1});
