import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeRoadCar,resetRoadCar,advanceRoadCar,roadContact,SU7_ROAD,indexRoadSurfaces} from './su7-road.mjs';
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
  const s=makeRoadCar(opts.yaw||0,opts.speed||0);
  const car={kind:'xiaomi_su7_ultra',mesh:{position:{x:0,y:0,z:0},rotation:{}},yaw:s.yaw,curSpd:s.u,halfW:1.08,halfL:2.67,durability:100,_su7Integration:{state:s,synced:false}};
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
