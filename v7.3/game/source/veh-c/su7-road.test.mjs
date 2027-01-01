import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeRoadCar,resetRoadCar,advanceRoadCar,roadContact,SU7_ROAD,indexRoadSurfaces,roadViewYaw} from './su7-road.mjs';
const dt=1/120, near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<=e,`${x} ≠ ${y} within ${e}`);
const code=readFileSync(new URL('../../light/game.js',import.meta.url),'utf8');
// Extract the shipping game functions + unmodified keyboard/analogue aggregation + MODE BRANCH,
// including any accidental legacy accelerator. World services below are fixtures, not a WebGL test.
const slice=(start,end,from=0)=>{const a=code.indexOf(start,from);const b=code.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return code.slice(a,b);};
const adapter=slice('    function resetSu7Integration','    window.__cinemaReady');
const keys=slice('      let moveForward = touchMoveVec.z','      const rawInputMag',code.indexOf('    function updatePlayerAndNPCs('));
const branch=slice('        const car = hkGTA.drivingCar;','        animateHKVehicleParts(car, dt',code.indexOf('    function updatePlayerAndNPCs('));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function world(opts={}){
  let stats={gradeCalls:0,heightCalls:0,collisions:0,bollards:0,impact:[],left:[],toasts:[]};
  const s=makeRoadCar(opts.yaw||0,opts.speed||0,opts.kind);
  const car={kind:opts.kind||'xiaomi_su7_ultra',mesh:{position:{x:0,y:0,z:0},rotation:{}},yaw:s.yaw,curSpd:s.u,halfW:1.08,halfL:2.67,durability:100,_su7Integration:{state:s,synced:false}};
  const hkGTA={drivingCar:car},hkTube={car:opts.tunnel?car:null}, playerState={};
  const api={clamp,makeRoadCar,resetRoadCar,advanceRoadCar,roadContact,hkGTA,hkTube,playerState,
    hkRainLayer:{wetUniform:{value:opts.wet||0}},globalUniforms:{uIceFactor:{value:opts.ice||0},uRainIntensity:{value:0}},
    keysDown:{},touchMoveVec:{x:0,z:0},gamepadState:{moveX:0,moveZ:0},
    hkGrade:()=>{stats.gradeCalls++;return opts.grade||0;},hkCrossfall:()=>opts.crossfall||0,hkSetY:()=>{stats.heightCalls++;},
    resolveVehicleOBBCollisions:(c)=>{stats.collisions++;return opts.contact?.(c)||false;},hkPortal:()=>opts.portal,
    matchMedia:()=>({matches:false}),showToast:m=>stats.toasts.push(m),
    hkLeaveTunnel:(c,n)=>stats.left.push(n),window:{__hkGarage34:{registerImpact:(c,v)=>stats.impact.push(v)},
      __sweepCarBollardsSubstep:(c)=>{stats.bollards++;opts.bollard?.(c);}}};
  const run=Function(...Object.keys(api),'let __activeTransitionLock=false;'+adapter+'return (dt,lock=false,timeSec=0)=>{__activeTransitionLock=lock;'+keys+branch+'}')( ...Object.values(api));
  return {api,stats,s,car,run,go(seconds,hz=60){for(let i=0;i<Math.round(seconds*hz);i++)run(1/hz);}};
}
function scalar(u=0,pts={}){
  const s=makeRoadCar(0,u),log={x:0,z:0,t:0};
  return {s,log,go(input,seconds,done=()=>false){
    for(let i=0;i<Math.ceil(seconds/dt);i++){advanceRoadCar(s,input,pts,dt,(x,z)=>{log.x+=x;log.z+=z;});log.t+=dt;if(done(s))break;}
    return log;
  }};
}
test('Shipping controls: W moves toward -Z; right D steers toward +X and the inside wheel steers further',()=>{
 let g=world();g.api.keysDown.KeyW=true;g.go(.8);assert.ok(g.car.mesh.position.z<-.5);near(g.car.mesh.position.x,0);assert.ok(g.s.u>4&&g.s.u<9);
 g.api.keysDown.KeyD=true;g.go(.8);assert.ok(g.s.yaw<-.06&&g.car.mesh.position.x>.1);assert.ok(Math.abs(g.s.angles[1])>Math.abs(g.s.angles[0]));
 assert.equal(g.stats.bollards,g.s.steps);assert.ok(g.stats.heightCalls>0);assert.equal(g.car.mesh.rotation.y,g.s.yaw);
});
test('Shipping controls: 20/30/60/120/144Hz agree despite old arcade accel code still supporting legacy trams',()=>{
 const shots=[];for(const hz of [20,30,60,120,144]){const g=world();g.api.keysDown.ArrowUp=true;g.go(1,hz);g.api.touchMoveVec.x=.27;g.go(2,hz);shots.push([g.s.u,g.s.v,g.s.yaw,g.car.mesh.position.x,g.car.mesh.position.z,g.s.steps]);}
 for(const v of shots.slice(1))v.forEach((n,i)=>near(n,shots[0][i],2e-8));
});
test('Shipping controls: full S brakes a moving vehicle; shifts only after a stationary dwell, then reverse steering inverts yaw response',()=>{
 const g=world({speed:12});g.api.keysDown.KeyS=true;let t=0;while(g.s.u>.1&&t<4){assert.equal(g.s.gear,1);g.run(dt);t+=dt;}
 assert.ok(t<1.2&&g.s.u>=0);g.go(.15,120);assert.equal(g.s.gear,1);g.go(.35,120);assert.equal(g.s.gear,-1);
 g.api.keysDown.KeyA=true;g.go(.8,120);assert.ok(g.s.u<-.8&&g.s.yaw<0);
});
test('Shipping health, gamepad inputs, boost and wetness flow into the new solver',()=>{
 const a=world(),b=world(),c=world({wet:1});for(const g of [a,b,c]){g.api.gamepadState.moveZ=1;}
 b.api.gamepadState.sprintHeld=true;c.api.gamepadState.sprintHeld=true;
 for(const g of [a,b,c])g.go(1.8);assert.ok(b.s.u>a.s.u+2&&b.s.u>c.s.u+3);
 a.car.durability=0;a.car._tiresBlown=true;const before=a.s.u;a.go(.5);assert.ok(a.s.u-before<1);
});
test('Normal collision at -Z wall arrests normal velocity, respects positional constraint and registers impact; no full stop for a graze',()=>{
 const hit=world({speed:18,contact:c=>{const p=c.mesh.position;if(p.z<-3){p.z=-3;return true;}}});hit.go(.5);
 near(hit.car.mesh.position.z,-3,.001);assert.ok(Math.abs(hit.s.u)<.10);assert.ok(hit.stats.impact[0]>16);
 const s=makeRoadCar(Math.PI/4,10);near(roadContact(s,0,1),Math.sqrt(50));near(Math.hypot(s.u,s.v),Math.sqrt(50));
 near(-Math.cos(s.yaw)*s.u+Math.sin(s.yaw)*s.v,0);near(roadContact(s,0,1),0);
});
test('Bollard losses feed back once; crossing teleport clears old lateral velocity and 180° heading remaps W correctly',()=>{
 let first=true;const g=world({speed:10,bollard:c=>{if(first){c.curSpd*=.5;first=false;}}});g.run(dt);assert.ok(g.s.u>4.9&&g.s.u<5.01);
 g.car.mesh.position.x=200;g.car.yaw=Math.PI;g.car.curSpd=0;g.api.keysDown.KeyW=true;const start=g.car.mesh.position.z;g.go(.8);assert.ok(g.car.mesh.position.z>start+.8);near(g.car.mesh.position.x,200,.001);
});
test('Shipping tunnel branch uses same solver; no street collision/portal queries; fade/exit preserve correctly set pose',()=>{
 const g=world({tunnel:true,speed:14});const p=g.car.mesh.position;p.x=192;p.z=-730;g.go(.6);assert.equal(p.y,-20);assert.ok(g.stats.left.includes(false));
 assert.equal(g.stats.gradeCalls,0);assert.equal(g.stats.collisions,0);const old=p.z;g.run(.025,true);near(p.z,old);
 g.api.hkTube.car=null;g.car.curSpd=5;g.car.yaw=Math.PI;p.x=330;p.z=176;g.run(1/60);assert.ok(p.z>176);assert.equal(g.stats.gradeCalls,1);
});
test('Shipping portal/signal recovered; reverse not entered by coast; parking brake holds a stopped car on 10% grade',()=>{
 const g=world({portal:1,grade:.1});g.api.keysDown.Space=true;g.go(2);near(g.s.u,0);near(g.car.mesh.position.z,0);assert.equal(g.stats.toasts.length,1);
 g.api.keysDown.Space=false;g.go(2);assert.ok(g.s.u<-.5);assert.equal(g.s.gear,1);
 g.car.turnSignal=-1;g.api.keysDown.KeyA=true;g.go(.3);assert.ok(g.car._turnEntered);delete g.api.keysDown.KeyA;g.go(.5);assert.equal(g.car.turnSignal,0);
});
test('Integrated SI benchmarks (no rollout): ordinary/track launch, dry/wet/ice braking distance',()=>{
 for(const track of [false,true]){
   const run=scalar();run.go({drive:1,track},8,s=>s.u>=100/3.6);console.log('0→100 km/h',track?'peak':'road',run.log.t.toFixed(3),'s');assert.ok(run.log.t>(track?2.15:2.65)&&run.log.t<(track?2.6:3.2));
 }
 const d=[];for(const env of [{},{wet:1},{ice:1}]){const run=scalar(100/3.6,env);run.go({drive:-1},19,s=>s.u<.03);assert.ok(run.s.u>=0&&run.s.u<.03);d.push(-run.log.z);}
 console.log('100→stop dry/wet/ice [m]',d.map(v=>v.toFixed(2)).join('/'));assert.ok(d[0]>29&&d[0]<35&&d[1]>d[0]*1.25&&d[2]>d[1]*2);
});
test('Combined tyre demand respects per-wheel friction circles; weight shifts rearward accelerating, forward braking and outward turning',()=>{
 const g=scalar();g.go({drive:1},1);assert.ok(g.s.loads[2]>g.s.loads[0]);g.go({drive:.34,right:-.4},2);assert.ok(g.s.ay>1);
 assert.ok(g.s.loads[1]+g.s.loads[3]>g.s.loads[0]+g.s.loads[2]);assert.ok(g.s.pitch!==0&&g.s.roll<0);
 g.go({drive:-1},.42);assert.ok(g.s.loads[0]+g.s.loads[1]>g.s.loads[2]+g.s.loads[3]);
 for(let i=0;i<3000;i++){advanceRoadCar(g.s,{drive:Math.sin(i/207),right:Math.sin(i/99),park:i%680<60},{wet:.3,ice:.2,grade:.03},dt);assert.ok(Number.isFinite(g.s.yaw)&&g.s.budgetRatio<=1+1e-12&&g.s.loads.every(v=>v>0));}
});
test('Parking and reversal safety, parking-turn symmetry, coast drag, frame-pause bound, low speed steering recenter',()=>{
 const left=scalar(),right=scalar();left.go({drive:.18,right:-.7},3);right.go({drive:.18,right:.7},3);near(left.log.x,-right.log.x);near(left.log.z,right.log.z);assert.ok(left.log.x<0);
 const q=scalar(20);q.go({},1);assert.ok(q.s.u<20&&q.s.u>17);advanceRoadCar(q.s,{}, {},1);assert.equal(q.s.steps,132);
 resetRoadCar(q.s,Math.PI/2,0);q.go({right:1},1);near(q.s.yaw,Math.PI/2);q.go({},1);near(q.s.steer,0);near(q.s.u,0);
});
test('Street solver keeps engine velocity loss in addition to depenetration; brake lights release on reverse throttle',()=>{
 let first=true;const g=world({speed:20,contact:c=>{if(first){c.curSpd*=.6;first=false;}return false;}});
 g.run(dt);assert.ok(g.s.u>11.8&&g.s.u<12.1);g.api.keysDown.KeyS=true;g.go(.2);assert.equal(g.car._su7BrakeActive,true);
 g.go(3);assert.ok(g.s.u<-1);assert.equal(g.car._su7BrakeActive,false);
});
test('Actual four tyre road-height and cross-slope sampling orient root; suspension never writes absolute road height',()=>{
 const ground=(x,z)=>3+.09*x-.12*z;
 const create=Function('clamp','hkRoadY','hkSlopeEnd','GROUND_Y','k3','i4','indexRoadSurfaces',slice('    let su7PaintSupport=null;','    const hkTube=')+'return {hkGrade,hkSetY,hkCrossfall};');
 const {hkGrade,hkSetY,hkCrossfall}=create(clamp,ground,-1e4,3,{d:{paint:[]}},{d:{paint:[]}},indexRoadSurfaces);
 const car={yaw:0,_su7Integration:{},mesh:{position:{x:0,y:-4,z:0},rotation:{},userData:{_hkFootprint:{L:-.84,R:.84,F:-1.49,B:1.51}}}};
 near(hkGrade(car),.12);near(hkCrossfall(car),-.09);hkSetY(car);near(car.mesh.position.y,3);near(Math.tan(car.mesh.rotation.x),.12);near(Math.tan(car.mesh.rotation.z),.09);
 car.yaw=Math.PI;near(hkGrade(car),-.12);near(hkCrossfall(car),.09);
});
test('Normal keyboard at 108/180 km/h on dry or wet asphalt follows a sustained turn without spontaneous spin; handbrake still breaks rear traction',()=>{
 for(const u of [30,50])for(const wet of [0,1]){
   const s=makeRoadCar(0,u);let max=0;for(let i=0;i<600;i++){advanceRoadCar(s,{drive:clamp((u-s.u)*.22+.13,0,.8),right:1},{wet},dt);max=Math.max(max,Math.abs(s.r));}
   assert.ok(max<.45&&s.u>u*.96&&Math.abs(s.v)<3.4);
 }
 const a=scalar(18),b=scalar(18);a.go({right:.8},.65);b.go({right:.8,park:true},.65);assert.ok(Math.abs(b.s.r)>Math.abs(a.s.r)*1.4);
 const s=makeRoadCar(0,8);for(let i=0;i<600;i++)advanceRoadCar(s,{drive:clamp((8-s.u)*.22+.13,0,.8),right:.45},{},dt);
 const R=Math.hypot(s.u,s.v)/Math.abs(s.r);near(Math.abs(s.ay),Math.hypot(s.u,s.v)**2/R,.20);
 console.log('steady turn', (s.u*3.6).toFixed(1),'km/h, radius',R.toFixed(2),'m, lateral',Math.abs(s.ay).toFixed(2),'m/s²');
});
test('Actual two-shore surface meshes: asphalt, sidewalk, curb, nonpaint and elevated slope support',()=>{
 function bank(name){
  const start=code.indexOf('const d=',code.indexOf('const '+name+'='))+8;
  const line=code.slice(start,code.indexOf('\n',start));
  return {d:JSON.parse(line.slice(0,line.lastIndexOf('}')+1))};
 }
 const create=Function('clamp','hkRoadY','hkSlopeEnd','GROUND_Y','k3','i4','indexRoadSurfaces',slice('    let su7PaintSupport=null;','    const hkTube=')+'return {hkSu7SurfaceY,hkSetY};');
 const {hkSu7SurfaceY,hkSetY}=create(clamp,(x,z)=>x>1000?1.42:.75,-999,.75,bank('k3'),bank('i4'),indexRoadSurfaces);
 near(hkSu7SurfaceY(0,122),.781);near(hkSu7SurfaceY(0,110),.883);
 near(hkSu7SurfaceY(-550,-805),.781);near(hkSu7SurfaceY(-550,-811),.895);near(hkSu7SurfaceY(-550,-815),.883);
 near(hkSu7SurfaceY(-13.6,64.6),.75);near(hkSu7SurfaceY(1100,-1150),1.42);
 const c={yaw:0,_su7Integration:{},mesh:{position:{x:0,y:-4,z:122},rotation:{},userData:{_hkFootprint:{L:-.84,R:.84,F:-1.49,B:1.51}}}};
 hkSetY(c);near(c.mesh.position.y,.781);near(c.mesh.rotation.x,0);near(c.mesh.rotation.z,0);
 c.mesh.position.z=111;hkSetY(c);near(c.mesh.position.y,.883);
 c.mesh.position.x=-550;c.mesh.position.z=-810;hkSetY(c);assert.ok(c.mesh.position.y>.781&&c.mesh.position.y<.895&&c.mesh.rotation.x>0);
});

// INT-04: use shipped DOM input assignment, renderer-frame subdivision, active car
// branch, steering camera and durability rules together. World geometry is a fixture
// with optional boxes fed to the game's actual 3-capsule/OBB solver. This is NOT a
// hardware, GPU pixel or full-map collision benchmark.
const degrees=180/Math.PI;
function driveBench(opts={}){
 const boxes=opts.boxes||[],hkIsl={},bank={},camera={yaw:opts.yaw||0,firstPerson:!!opts.cockpit};
 let solve,g=world({...opts,contact:car=>solve(car)});
 g.api.hkGTA.cars=[g.car];g.api.hkGTA.hp=100;g.api.hkGTA.armor=50;g.api.playerState.mode='driving_car';
 const scuffs=[];g.car.mesh.userData={scuffSu7Contact:(x,z,closing)=>scuffs.push([x,z,closing])};g.car.mesh.visible=true;
 solve=Function('hkMap','hkIsl','queryNearbyColliders','clamp','GROUND_Y','hkGTA',
   slice('    function resolveVehicleOBBCollisions','    function resolveYachtHullCollisions')+'return resolveVehicleOBBCollisions;')(
   {at:()=>bank,driveBounds:()=>false},hkIsl,()=>boxes,clamp,.75,g.api.hkGTA);
 const wk=Function('hkGTA','clamp','playerState','tpsCamera','wearSmoke71','roundHUD71',
   'const wear34={impactCD:0,recovery:0};'+slice('          const bounded71=', '          hkGTA.hp=bounded71')+
   slice('          function registerImpact','          window.__drawGarageMap34')+'return {registerImpact,updateWear34};')(
   g.api.hkGTA,clamp,g.api.playerState,camera,{visible:false,position:{copy(){}},rotation:{},children:[]},null);
 let damages=0;
 g.api.window.__hkGarage34.registerImpact=(...args)=>{g.stats.impact.push(args[1]);const before=g.car.durability;
   wk.registerImpact(...args);if(g.car.durability<before)damages++;};
 // These are the shipped focus/menu guards and the actual assignments for keyboard state,
 // not a simulated direction supplied directly to the solver.
 const down=slice("    window.addEventListener('keydown', (e) => {","      if (e.code === 'KeyV'",code.indexOf('    // 6) 完整鍵盤監聽'))+'});';
 const up=slice("    window.addEventListener('keyup', (e) => {","      if (e.code === keyBindings.slideCrouch",code.indexOf(down.slice(0,70)))+'});';
 const el=new EventTarget(),document={activeElement:{tagName:'CANVAS'}};
 Function('window','document','keysDown','hkGTA','let pendingRebindAction=null;'+down+up)(el,document,g.api.keysDown,g.api.hkGTA);
 const key=(code,on=true)=>{const e=new Event(on?'keydown':'keyup');e.code=code;el.dispatchEvent(e);};
 let free=false;
 const view=Function('isSU7U','car','tpsCamera','roadViewYaw','performance',
   'return (dt,yawBeforeDriveStep,isDraggingLook=false)=>{const lastFreeLookStamp=-1e7;'+
   slice('        const freeLookActive =','        const kmh =',code.indexOf('    function updatePlayerAndNPCs('))+'}')(true,g.car,camera,roadViewYaw,{now:()=>1e7});
 let maxSlip=0,maxCam=0,maxBudget=0,path=0,time=0;
 const update=(dt,t)=>{
   const yaw=g.car.yaw,{x,z}=g.car.mesh.position;
   g.run(dt,false,t);wk.updateWear34(dt,t);view(dt,yaw,free);
   path+=Math.hypot(g.car.mesh.position.x-x,g.car.mesh.position.z-z);
   if(Math.abs(g.s.u)>1)maxSlip=Math.max(maxSlip,Math.abs(Math.atan2(g.s.v-SU7_ROAD.lr*g.s.r,Math.abs(g.s.u)))*degrees);
   maxCam=Math.max(maxCam,Math.abs(Math.atan2(Math.sin(g.s.yaw-camera.yaw),Math.cos(g.s.yaw-camera.yaw)))*degrees);
   maxBudget=Math.max(maxBudget,g.s.budgetRatio);time=t;
 };
 const frame=Function('hkGTA','hkRuntime','simulateHKSubstep','let __simClockSec=0;'+
   slice('    function advanceHKFrame(elapsed)', '    // F8 samples the actual frame.')+'return advanceHKFrame;')(g.api.hkGTA,{},update);
 const go=(seconds,hz=60)=>{for(let i=0;i<Math.round(seconds*hz);i++)frame(1/hz);};
 return {...g,camera,key,go,frame,scuffs,get slip(){return maxSlip},get cameraLag(){return maxCam},get path(){return path},get time(){return time},
   get damage(){return damages},get budget(){return maxBudget},freeLook(on){free=on;}};
}
test('Real entry path: held W+A/D stable on dry/wet in both directions; 10, 30, 60 and 120Hz agree, no phantom damage',()=>{
 for(const speed of [5,10,70/3.6,110/3.6])for(const wet of [0,1])for(const dir of ['KeyA','KeyD']){
   const shots=[];for(const hz of [10,30,60,120]){
     const g=driveBench({speed,wet});g.key('KeyW');g.key(dir);g.go(2,hz);
     assert.ok(g.slip<7 && g.budget<=1+1e-11,'rear slip '+g.slip);assert.ok(Math.sign(g.s.r)===(dir==='KeyA'?1:-1));assert.ok(g.cameraLag<7);
     near(g.car.durability,100);assert.equal(g.damage,0);assert.equal(g.stats.impact.length,0);assert.equal(g.scuffs.length,0);
     shots.push([g.s.yaw,g.s.u,g.s.v,g.s.r,g.car.mesh.position.x,g.car.mesh.position.z,g.car.durability,g.s.steps]);
   }
   for(const shot of shots.slice(1))shot.forEach((n,i)=>near(n,shots[0][i],3e-8));
   if(speed===10&&dir==='KeyA')console.log('36km/h two seconds W+A',wet?'wet':'dry','max rear slip (deg)',
      (()=>{const h=driveBench({speed,wet});h.key('KeyW');h.key(dir);h.go(2,120);return h.slip.toFixed(2);})());
 }
});
test('Real entry: timing & distance to turn the velocity vector (not just the chassis) 90 degrees at 36 and 70 km/h; 5 km/h parking circle',()=>{
 const parking=driveBench({speed:5/3.6});parking.key('KeyA');let cruise=.07;
 for(let f=0;f<1200;f++){const error=5/3.6-parking.s.u;cruise=clamp(cruise+error*dt*.4,0,.7);
   parking.api.gamepadState.moveZ=clamp(error*.9+cruise,0,.7);parking.frame(dt);}
 assert.ok(Math.abs(parking.s.u*3.6-5)<.01);
 const rp=Math.hypot(parking.s.u,parking.s.v)/Math.abs(parking.s.r);assert.ok(rp>4.25&&rp<5.2);
 // Contact-centre circle and outside front tyre-centre swept radius are different quantities.
 const left=-parking.s.v/parking.s.r,side=parking.s.u/parking.s.r;
 const outerRadius=Math.hypot(SU7_ROAD.lf-left,-SU7_ROAD.track/2-side);
 console.log('parking', (parking.s.u*3.6).toFixed(2),'km/h; CG / outside-front tyre-centre radii',rp.toFixed(2),outerRadius.toFixed(2),'m');
 for(const [v,tmax,dmax] of [[36,2.1,23],[70,3.85,79]]){
   const g=driveBench({speed:v/3.6});g.key('KeyW');g.key('KeyA');let heading=0;
   while(g.time<8 && heading<Math.PI*.5){
     g.frame(dt);heading=g.s.yaw+Math.atan2(g.s.v,g.s.u);
   }
   console.log(v,'km/h entry, W+A to turn velocity 90°:',g.time.toFixed(3),'s,',g.path.toFixed(2),'m, exit', (g.s.u*3.6).toFixed(1),'km/h');
   assert.ok(heading>=Math.PI*.5&&g.time<tmax&&g.path<dmax&&g.path>v/3.6*.8&&g.car.mesh.position.x<0&&g.car.mesh.position.z<0);
 }
});
test('Entry step response, S-bend, key-up return and FPS-independent contact; no fictitious sideways force',()=>{
 const g=driveBench({speed:10});g.key('KeyW');g.key('KeyD');g.go(.15,120);
 assert.ok(Math.abs(g.s.steer)>.22&&g.s.r<-.45&&g.camera.yaw<0);
 g.go(.85,120);g.key('KeyD',false);g.go(.15,120);near(g.s.steer,0);g.go(.35,120);
 assert.ok(Math.abs(g.s.r)<.08);g.key('KeyA');g.go(.45,120);assert.ok(g.s.r>.35);
 g.key('KeyA',false);g.key('KeyW',false);g.go(.13,120);near(g.s.throttle,0);near(g.s.steer,0);g.go(.87,120);
 assert.ok(Math.abs(g.s.v)<.25&&Math.abs(g.s.r)<.03);assert.equal(g.car.durability,100);
 const noMove=driveBench();noMove.key('KeyA');noMove.go(1);near(noMove.s.yaw,0);near(noMove.path,0);
});
test('Actual keyboard + touch/gamepad axes clip independently; first-person inherits turn, orbit is preserved',()=>{
 const a=driveBench({speed:8,cockpit:true}),b=driveBench({speed:8,cockpit:true});b.api.gamepadState.moveZ=.85;b.api.touchMoveVec.x=.65;
 for(const g of [a,b]){g.key('KeyW');g.key('KeyD');g.go(.6);}
 near(a.s.yaw,b.s.yaw);near(a.s.u,b.s.u);near(a.car.mesh.position.x,b.car.mesh.position.x);
 near(a.camera.yaw,a.s.yaw,1e-8);a.camera.yaw=a.s.yaw+.45;a.freeLook(true);a.go(.5);near(a.camera.yaw-a.s.yaw,.45,1e-8);
 const c=driveBench({speed:7});c.freeLook(true);c.key('KeyW');c.key('KeyA');c.go(.4);near(c.camera.yaw,0);assert.ok(c.s.yaw>.1);
 // Identical state and bend, different analogue pedals: more pedal cannot
 // produce less longitudinal acceleration. Traction authority may plateau.
 for(const speed of [5,10,20,50])for(const wet of [0,1]){
   let last=-Infinity;for(const demand of [0,.1,.2,.35,.5,.65,.8,1]){
     const s=makeRoadCar(0,speed);s.throttle=demand;s.steer=.36;
     advanceRoadCar(s,{drive:demand,right:-1},{wet},dt);
     assert.ok(s.u+1e-10>=last,'turn throttle must be monotone');last=s.u;
   }
 }
 assert.ok(code.includes("hkGTA.drivingCar?._su7Integration)lastFreeLookStamp=performance.now();"),'right-stick free-look grace active');
});
test('Real brake turn retains steering; actual advanceHKFrame + collider + garage: scrape and dropped frames do not count as a crash',()=>{
 for(const wet of [0,1]){
   const g=driveBench({speed:70/3.6,wet});g.key('KeyS');g.key('KeyA');g.go(.7,120);
   assert.ok(g.s.u<18&&g.s.yaw>.11&&g.s.r>.21&&g.s.gear===1&&g.slip<10);
 }
 for(const hz of [10,30,60]){
  // Contact plane perpendicular to travel at z=-8: exactly one damaging impulse,
  // not one per simulation or render step, even if the driver keeps pushing.
  const h=driveBench({speed:18,boxes:[{minX:-15,maxX:15,minZ:-15,maxZ:-8}]});h.key('KeyW');h.go(2,hz);
  assert.equal(h.damage,1);assert.ok(h.car.durability<94&&h.car.durability>86);assert.ok(Math.abs(h.s.u)<.12);
  assert.equal(h.scuffs.length,1);near(h.scuffs[0][0],0,.01);near(h.scuffs[0][1],-1,.01);assert.ok(h.scuffs[0][2]>18);
  if(hz===10)console.log('one frontal hit at 10 Hz, durability',h.car.durability.toFixed(2));
  // Contact with a parallel wall at ~1m/s lateral closing speed but >23m/s along it.
  const skim=driveBench({speed:24,yaw:-.04,boxes:[{minX:1.28,maxX:5,minZ:-240,maxZ:30}]});skim.key('KeyW');skim.go(1,hz);
  assert.equal(skim.damage,0);assert.equal(skim.scuffs.length,0);near(skim.car.durability,100);
 }
 const back=driveBench({speed:-8,boxes:[{minX:-15,maxX:15,minZ:5,maxZ:15}]});back.key('KeyS');back.go(1);
 assert.equal(back.scuffs.length,1);assert.equal(back.damage,1);near(back.scuffs[0][0],0,.01);near(back.scuffs[0][1],1,.01);
 const h=driveBench({speed:12});h.key('KeyW');h.key('KeyD');for(const elapsed of [.016,.016,.11,.4,.024,.016,.008,.08,.02,.1,.1])h.frame(elapsed);
 assert.equal(h.damage,0);near(h.car.durability,100);assert.ok(h.budget<=1+1e-12&&h.slip<7);
});

test('Shipped multi-car mode branch: 7-DCT RWD / 8-AT AWD; 4-wheel budget, matched input devices, load transfer, corners and stop',()=>{
 const profiles=['mercedes_amg_gt_black_series','porsche_cayenne_turbo_gt'];const numbers=[];
 for(const kind of profiles){
  const g=world({kind}),s=g.s;g.api.keysDown.KeyW=true;g.api.keysDown.ShiftLeft=true;
  let t=0;while(s.u<100/3.6&&t<8){g.run(dt);t+=dt;assert.ok(s.budgetRatio<=1+1e-12);}
  assert.ok(t>2.95&&t<3.65);assert.ok(s.forwardGear>=2&&s.rpm>3700);assert.equal(s.profile.gears.length,kind===profiles[0]?7:8);
  const launch=t,startZ=g.car.mesh.position.z;delete g.api.keysDown.KeyW;g.api.keysDown.KeyS=true;
  while(s.u>.035&&t<16){g.run(dt);t+=dt;}
  assert.ok(s.u>=0&&s.u<.035);const stop=startZ-g.car.mesh.position.z;assert.ok(stop>24&&stop<38);
  for(const wet of [0,1]){
   const a=world({kind,wet,speed:10}),b=world({kind,wet,speed:10});a.api.keysDown.KeyD=a.api.keysDown.KeyW=true;
   b.api.touchMoveVec.x=1;b.api.gamepadState.moveZ=1;
   a.go(1,30);b.go(1,120);near(a.s.yaw,b.s.yaw,2e-9);near(a.s.u,b.s.u,2e-9);
   assert.ok(a.s.yaw<-.45&&Math.abs(a.s.v-a.s.profile.lr*a.s.r)<1&&a.s.budgetRatio<=1+1e-12);
   const old=a.s.profile;resetRoadCar(a.s,Math.PI/2,0);assert.equal(a.s.profile,old);assert.equal(a.s.forwardGear,1);
  }
  const start=world({kind});start.api.gamepadState.moveZ=1;start.api.gamepadState.sprintHeld=true;start.go(1);numbers.push(start.s.u);
  console.log(kind,'peak 0–100 km/h', launch.toFixed(3),'s, 100–0',stop.toFixed(2),'m');
 }
 assert.ok(Math.abs(numbers[0]-numbers[1])>.2,'not a mass-scaled SU7 with the same launch');
});

test('New GT3 RS, conceptual Mission X and Phantom use the shipped control path, distinct power/gear behavior and four-wheel limits',()=>{
 const cases=[
  ['porsche_911_gt3_rs',2.7,3.6,7,27,34],
  ['porsche_mission_x',1.8,2.6,1,27,34],
  ['rolls_royce_phantom_extended',4.9,6.1,8,35,44],
 ];
 for(const [kind,min,max,gears,minStop,maxStop]of cases){
  const g=world({kind}),s=g.s;g.api.keysDown.KeyW=true;g.api.keysDown.ShiftLeft=true;
  let t=0;while(s.u<100/3.6&&t<10){g.run(dt);t+=dt;assert.ok(s.budgetRatio<=1+1e-12);}
  assert.ok(t>min&&t<max);assert.equal(s.profile.gears.length,gears);
  assert.ok(gears===1?s.forwardGear===1&&s.shiftLeft===0:s.forwardGear>=2);
  const launch=t,startZ=g.car.mesh.position.z;
  delete g.api.keysDown.KeyW;g.api.keysDown.KeyS=true;
  while(s.u>.035&&t<20){g.run(dt);t+=dt;assert.equal(s.gear,1);}
  assert.ok(s.u>=0&&s.u<.035);
  const stop=startZ-g.car.mesh.position.z;assert.ok(stop>minStop&&stop<maxStop);
  console.log(kind,'0–100 km/h',launch.toFixed(3),'s; 100–0',stop.toFixed(2),'m; gearCount',gears);
  // Reverse must be deliberate after a stop, not an automatic flip at speed.
  g.go(.45,120);assert.equal(s.gear,-1);g.go(.8,120);assert.ok(s.u<-.2);
  if(gears===1){assert.equal(s.rpm>0,true);assert.equal(s.forwardGear,1);assert.equal(s.shiftLeft,0);}
  for(const wet of [0,1])for(const right of [-1,1]){
   const vals=[];
   for(const hz of [30,60,120]){
    const h=world({kind,wet,speed:10});h.api.keysDown.KeyW=true;h.api.keysDown[right>0?'KeyD':'KeyA']=true;
    for(let i=0;i<hz*2;i++){h.run(1/hz);assert.ok(h.s.budgetRatio<=1+1e-12&&h.s.loads.every(v=>v>0));}
    assert.ok(h.s.yaw*right<-.6&&Math.abs(h.s.v-h.s.profile.lr*h.s.r)<1.6);
    vals.push([h.s.yaw,h.s.u,h.s.v,h.s.r,h.car.mesh.position.x,h.car.mesh.position.z]);
   }
   for(const v of vals.slice(1))v.forEach((n,i)=>near(n,vals[0][i],1e-8));
  }
 }
});

test('New rear-wheel-steer tracks the actual road-wheel angle; conceptual direct drive never fakes gear shifts',()=>{
 for(const kind of ['porsche_911_gt3_rs','rolls_royce_phantom_extended']){
   const p=makeRoadCar(0,4,kind),h=makeRoadCar(0,30,kind);
   for(let i=0;i<40;i++){advanceRoadCar(p,{right:-1},{},dt);advanceRoadCar(h,{right:-1},{},dt);}
   assert.ok(p.angles[0]>0&&p.angles[1]>0&&p.angles[2]<0&&p.angles[3]<0);
   assert.ok(h.angles[0]>0&&h.angles[1]>0&&h.angles[2]>0&&h.angles[3]>0);
   const old=p.profile;resetRoadCar(p,0,0);assert.equal(p.profile,old);
 }
 const m=makeRoadCar(0,0,'porsche_mission_x');
 for(let i=0;i<3600;i++){
   advanceRoadCar(m,{drive:1,track:true},{},dt);assert.equal(m.forwardGear,1);assert.equal(m.shiftLeft,0);
   assert.ok(m.u<m.profile.top+.1&&m.rpm>=0);
 }
 assert.ok(m.u>250/3.6);assert.ok(m.rpm>10_000);
});
