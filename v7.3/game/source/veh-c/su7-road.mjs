// SI units. Three.js world: +Y up; local -Z = forward, local -X = left, +yaw turns left.
// Four planar tyre contacts; mass/inertia, tyre curve, CG, damping and motor maps are game estimates.
const G=9.80665, H=1/120;
const lim=(n,a,b)=>Math.max(a,Math.min(b,n));
const val=(n,d=0)=>Number.isFinite(n)?n:d;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const approach=(a,b,d)=>a+lim(b-a,-d,d);
export const SU7_ROAD=Object.freeze({mass:2360,L:3,lf:1.49,lr:1.51,track:1.68,height:.49,inertia:4580,
  power:1138000,wheelEfficiency:.93,top:350/3.6,reverseTop:8.33,mu:1.27,cdA:.67,cLiftA:.66,rr:.012});
// For stock input values the INT-04 SU7 path retains its exact original arithmetic.
// Gear teeth, axle ratio, power/torque and wheelbase are specified by the manufacturers;
// CG, steering lock, tire friction, aerodynamic load and shift timing are game calibrations.
const manualRatios=(...v)=>Object.freeze(v);
export const AMG_ROAD=Object.freeze({mass:1640,L:2.635,lf:1.397,lr:1.238,track:1.657,height:.46,inertia:2360,
  power:537000,torque:800,frontDrive:0,wheelEfficiency:.91,top:325/3.6,reverseTop:11,mu:1.36,cdA:.78,cLiftA:.96,rr:.013,
  rack:.571,pitchCompliance:.021,rollCompliance:.029,coast:.31,roadPower:.76,
  gears:manualRatios(3.08,2.19,1.63,1.29,1.03,.84,.69),final:3.88,reverseRatio:2.79,wheelRadius:.3545,
  idle:900,torqueLo:2000,torqueHi:6000,peakRpm:6800,redline:7000,shiftTime:.075});
export const CAYENNE_ROAD=Object.freeze({mass:2220,L:2.895,lf:1.36,lr:1.535,track:1.6875,height:.62,inertia:3950,
  power:471000,torque:850,frontDrive:.40,wheelEfficiency:.85,top:300/3.6,reverseTop:10,mu:1.23,cdA:1.022,cLiftA:.27,rr:.014,
  rack:.588,pitchCompliance:.035,rollCompliance:.046,coast:.28,roadPower:.78,
  gears:manualRatios(4.71,3.14,2.11,1.67,1.29,1,.84,.67),final:2.95,reverseRatio:3.32,wheelRadius:.3739,
  idle:750,torqueLo:2300,torqueHi:4500,peakRpm:6000,redline:6800,shiftTime:.115});
// 992 911 GT3 RS; manufacturer 2022 EU technical data. Chassis, tyre and
// steering/PDK control approximations are for the game, not vehicle telemetry.
export const GT3_ROAD=Object.freeze({mass:1450,L:2.457,lf:1.5,lr:.957,track:1.587055,trackFront:1.60364,trackRear:1.57047,height:.43,inertia:1680,
  power:386000,torque:465,frontDrive:0,wheelEfficiency:.92,top:296/3.6,reverseTop:10.5,mu:1.39,cdA:.862,cLiftA:2.08,rr:.012,
  rack:.53,steeringRatio:14.1,pitchCompliance:.018,rollCompliance:.023,coast:.40,roadPower:.75,rearSteerLow:.15,rearSteerHigh:.08,
  gears:manualRatios(3.75,2.38,1.72,1.34,1.11,.96,.84),final:4.27,reverseRatio:3.42,wheelRadius:.3672,
  idle:950,torqueLo:6300,torqueHi:6300,peakRpm:8500,redline:9000,shiftTime:.065,launchRpm:5700});
// Mission X is a concept. Porsche's 2023 target of ~1 PS/kg and dimensions
// inform these hypothetical 1,500 kg, fixed-reduction AWD game-only values.
export const MISSION_X_ROAD=Object.freeze({mass:1500,L:2.73,lf:1.48,lr:1.25,track:1.663405,trackFront:1.63421,trackRear:1.69260,height:.43,inertia:1950,
  power:1500*735.49875,torque:1060,frontDrive:.40,wheelEfficiency:.94,top:330/3.6,reverseTop:8.33,mu:1.41,cdA:.80,cLiftA:2.45,rr:.012,
  rack:.53,pitchCompliance:.017,rollCompliance:.022,coast:.85,roadPower:.62,
  electric:true,gears:manualRatios(1),final:9.3,reverseRatio:1,wheelRadius:.3764,
  idle:0,redline:24000});
// Phantom VIII Extended: reference manufacturer's China market brochure, 2017
// architecture with 2022 Series II body; ZF-like 8AT ratios and chassis are game
// models, not factory calibration. Give the separate car long wheelbase,
// softer response and road-biased grip, not a mass-scaled sports car.
export const PHANTOM_ROAD=Object.freeze({mass:2745,L:3.772,lf:1.86,lr:1.912,track:1.657,height:.65,inertia:6850,
  power:420000,torque:900,frontDrive:0,wheelEfficiency:.85,top:250/3.6,reverseTop:9.3,mu:1.04,cdA:.93,cLiftA:0,rr:.014,
  rack:.62,pitchCompliance:.042,rollCompliance:.059,coast:.20,roadPower:.75,rearSteerLow:.15,rearSteerHigh:.06,
  gears:manualRatios(5,3.20,2.14,1.72,1.31,1,.82,.64),final:2.81,reverseRatio:3.46,wheelRadius:.3958,
  idle:650,torqueLo:1700,torqueHi:4000,peakRpm:5000,redline:5900,shiftTime:.19,throttleRate:2.6});
export const ROAD_PHYSICS=Object.freeze({xiaomi_su7_ultra:SU7_ROAD,mercedes_amg_gt_black_series:AMG_ROAD,porsche_cayenne_turbo_gt:CAYENNE_ROAD,
 porsche_911_gt3_rs:GT3_ROAD,porsche_mission_x:MISSION_X_ROAD,rolls_royce_phantom_extended:PHANTOM_ROAD});
export function makeRoadCar(yaw=0,u=0,profile=SU7_ROAD){
  if(typeof profile==='string')profile=ROAD_PHYSICS[profile];
  if(!profile)throw Error('Unknown road vehicle profile');
  return {profile,forwardGear:1,rpm:profile.idle||0,shiftLeft:0,yaw,u,v:0,r:0,steer:0,throttle:0,brake:0,ax:0,ay:0,roll:0,pitch:0,acc:0,gear:u<-.1?-1:1,
    heldDirection:0,dwell:0,loads:new Float64Array(4),angles:new Float64Array(4),
    wheelSpeeds:new Float64Array(4),budgetRatio:0,impact:0,steps:0};
}
export function resetRoadCar(s,yaw=0,u=0){
  Object.assign(s,makeRoadCar(val(yaw),val(u),s.profile));
}
// Locked driveline speed + slipping launch clutch/converter. Select one physical ratio at a
// time, cut torque during shifts, and cap tractive power at the engine rating. No added boost.
function gearedForce(s,c,abs,track){
  if(c.electric){
    // Fixed ratio, constant torque then rated-power envelope; no idling ICE,
    // simulated clutch slip or phantom gear shifts for the concept BEV.
    s.rpm=abs*c.final/c.wheelRadius*(60/(2*Math.PI));s.forwardGear=1;s.shiftLeft=0;
    const torqueLimit=c.torque*c.final*c.wheelEfficiency/c.wheelRadius;
    return Math.min(torqueLimit,c.power*c.wheelEfficiency/Math.max(abs,.1))*lim((c.redline*1.045-s.rpm)/(.045*c.redline),0,1);
  }
  const rpmAt=(ratio)=>abs*ratio*c.final/c.wheelRadius*(60/(2*Math.PI));
  let i=s.forwardGear-1;
  if(s.gear>0 && s.shiftLeft<=0){
    const up=(track?.988:.92)*c.redline,down=(track?.54:.45)*c.redline;
    if(i<c.gears.length-1 && rpmAt(c.gears[i])>up){i++;s.shiftLeft=c.shiftTime;}
    else if(i>0 && rpmAt(c.gears[i])<down && rpmAt(c.gears[i-1])<up*.95){i--;s.shiftLeft=c.shiftTime;}
  }
  if(s.gear<0)i=0;s.forwardGear=i+1;
  const ratio=s.gear<0?c.reverseRatio:c.gears[i],locked=rpmAt(ratio);
  const rpm=Math.max(c.idle+(Math.min(1,s.throttle*1.6))*((c.launchRpm??c.torqueLo)-c.idle),locked);
  s.rpm=Math.min(rpm,c.redline);
  const torque=c.torque*Math.min(1,.55+.45*rpm/c.torqueLo);
  const rated=c.power/Math.max(1,rpm*(Math.PI/30));
  const limiter=lim((c.redline*1.045-rpm)/(.045*c.redline),0,1);
  const fade=rpm>c.peakRpm?1-.13*lim((rpm-c.peakRpm)/(c.redline-c.peakRpm),0,1):1;
  const shift=s.shiftLeft>0?.26:1;s.shiftLeft=Math.max(0,s.shiftLeft-H);
  return Math.min(torque,rated)*fade*ratio*c.final*c.wheelEfficiency/c.wheelRadius*shift*limiter;
}
function tick(s,input,e,contact){
  const c=s.profile||SU7_ROAD, m=c.mass,t=c.track,u=s.u,v=s.v,r=s.r;
  const pedal=lim(val(input.drive),-1,1),dir=Math.abs(pedal)>.06?Math.sign(pedal):0;
  const pb=input.park?1:0;
  // Opposite pedal brakes BEFORE shifting; wait at standstill to avoid a reversal during a normal stop.
  let gas=0,brake=0;
  if(dir===s.gear && dir*u>=-.12){gas=Math.abs(pedal);s.dwell=0;}
  else if(dir){
    brake=Math.abs(pedal);
    if(Math.abs(u)<.10 && Math.abs(v)<.22 && !pb){
      s.dwell=(s.heldDirection===dir?s.dwell:0)+H;
      if(s.dwell>=.32){s.gear=dir;s.dwell=0;s.throttle=0;}
    }else s.dwell=0;
  } else s.dwell=0;
  s.heldDirection=dir;
  // Rear parking brake is independent. Driver override cuts motor torque when both pedals are active.
  s.throttle=approach(s.throttle,(brake||pb)?0:gas,H*((brake||pb)?22:gas>s.throttle?(c.throttleRate??3.7):10));
  s.brake=approach(s.brake,brake,H*(brake>s.brake?14:16));
  const wet=lim(val(e.wet),0,1),ice=lim(val(e.ice),0,1),flat=e.flat?1:0;
  const mu=c.mu*(1-wet*.29)*(1-ice*.75)*(1-.58*flat);
  // A/D and the analogue stick command road-wheel angle. Use the full low-speed rack until
  // the requested curvature would exceed this surface's lateral budget. A faster rack and
  // reversal slew give city manoeuvres immediate bite without applying yaw directly.
  const abs=Math.abs(u),axis=-lim(val(input.right),-1,1),rack=c.rack??.606;
  const available=mu*G,latTarget=(input.track?.98:.91)*available;
  const speedSq=u*u, envelope=Math.atan(c.L*latTarget/Math.max(1,speedSq))+.007*Math.min(1,32/Math.max(abs,1));
  const target=axis*Math.min(rack,pb?Math.max(envelope,.085+.52/(1+(abs/12)**1.8)):envelope);
  const returning=s.steer*target<0||Math.abs(target)<Math.abs(s.steer);
  s.steer=approach(s.steer,target,H*(returning?4.8:3.65));
  // Predict axle cornering demand (including actual tyre slip, below). AWD/traction control
  // must reserve lateral force before spending grip on motor torque; prioritising 1 MW of
  // drive first made a W+D turn power-spin even on dry pavement in the original integration.
  const rackTan=Math.tan(s.steer);
  // Low-speed opposite steering shrinks the swept turn; high-speed parallel
  // steering stabilises it. These new-car rear-steer ratios are approximations.
  const rearTan=c.rearSteerLow?Math.tan(s.steer*(-c.rearSteerLow+(c.rearSteerLow+c.rearSteerHigh)*lim((abs-5)/15,0,1))):0;
  const steerUtil=lim(Math.abs(c.rearSteerLow?rackTan-rearTan:rackTan)*speedSq/(c.L*available),0,.96);
  const grade=lim(val(e.grade),-.5,.5),bank=lim(val(e.crossfall),-.3,.3);
  const slope=1/Math.sqrt(1+grade*grade+bank*bank),weight=m*G*slope;
  const aero=.5*1.225*u*u,down=aero*c.cLiftA,weightTotal=weight+down;
  const front=lim(weight*c.lr/c.L+down*.43-m*s.ax*c.height/c.L,.10*weightTotal,.90*weightTotal);
  const rear=weightTotal-front,shift=m*s.ay*c.height/t;
  const fShift=lim(shift*.53,-.46*front,.46*front),rShift=lim(shift*.47,-.46*rear,.46*rear);
  s.loads[0]=front/2-fShift;s.loads[1]=front/2+fShift;
  s.loads[2]=rear/2-rShift;s.loads[3]=rear/2+rShift;
  const wear=lim(val(e.health,1),.12,1),driveMode=input.track?1:(c.roadPower??.68);
  const vmax=s.gear<0?c.reverseTop:c.top;
  // In road mode a held binary accelerator means 'continue through the bend', not
  // 'unwind the rack by accelerating into a wider and wider arc'. When the steering
  // already requests most of the lateral budget, prioritise line over propulsion.
  // The actuator is motor torque only. This does not brake, clamp speed, or create grip;
  // a gentle analogue pedal and peak mode still operate their full available envelopes.
  const corner=lim((steerUtil-.45)/.48,0,1);
  const roadCeiling=input.track?1:1-(.86-.10*lim((abs-16)/25,0,1))*corner*corner*(3-2*corner);
  const motorCommand=Math.min(s.throttle,roadCeiling); // monotone in pedal at any fixed steering/speed.
  const demand=s.gear*motorCommand*wear*(1-.55*flat)*lim((vmax-abs)/(s.gear<0?1:2.5),0,1)*
    (c.gears?gearedForce(s,c,abs,input.track)*driveMode:Math.min((s.gear<0?8500:35500*driveMode),c.power*c.wheelEfficiency*driveMode/Math.max(abs,1)));
  const gravity=-m*G*grade*slope,drag=-.5*1.225*c.cdA*u*abs;
  const sideGravity=-m*G*bank*slope;
  let sumX=gravity+drag,sumY=sideGravity,moment=0;
  let maxRatio=0;
  for(let i=0;i<4;i++){
    const f=i<2,left=(i&1)===0,X=f?c.lf:-c.lr,Y=(left?1:-1)*(f?(c.trackFront??t):(c.trackRear??t))*.5;
    const load=s.loads[i],limit=mu*load;
    // Ackermann: inside wheel steers farther, both front contact normals share a turn centre.
    const delta=f?Math.atan2(rackTan,1-Y*(c.rearSteerLow?rackTan-rearTan:rackTan)/c.L):c.rearSteerLow?Math.atan2(rearTan,1-Y*(rackTan-rearTan)/c.L):0;
    s.angles[i]=delta;
    const co=Math.cos(delta),si=Math.sin(delta);
    const cx=u-r*Y,cy=v+r*X,wx=co*cx+si*cy,wy=-si*cx+co*cy;
    s.wheelSpeeds[i]=wx;
    // Load-aware AWD allocation. Rear e-brake doesn't lock the front tyres.
    const baseSplit=c.frontDrive===undefined?(f?.31:.69):(f?c.frontDrive:1-c.frontDrive);
    const drive=c.frontDrive===0?demand*baseSplit*(load/(f?front:rear)):demand*(.55*baseSplit*(load/(f?front:rear))+.45*load/weightTotal);
    const service=s.brake*1.40*m*G*(.80*load/weightTotal+.20*(f?.65:.35)*.5);
    const park=f?0:pb*limit*.96;
    const regen=(1-s.throttle)*(1-s.brake)*Math.min(abs*.39,1)*m*(c.coast??1.05)*load/weightTotal;
    const rolling=c.rr*(1+3*flat)*load;
    // Dissipative tyre forces reach zero at rest; do not inject reverse velocity when braking.
    const alpha=Math.atan2(wy,Math.max(Math.abs(wx),1.7));
    const stiffness=load*(f?16.9:22.5);
    const needFy=Math.abs(Math.tanh(stiffness*alpha/limit));
    // Longitudinal and lateral tyre forces still share ONE friction circle. On throttle,
    // reserve the larger of the measured side-force demand and a feed-forward corner budget.
    // This only limits motor torque; service brake, traction-limited slides and rear handbrake
    // remain independent. No heading interpolation, velocity alignment, or sideways teleport.
    const reserve=pb?0:lim(Math.max(steerUtil*(f?.99:1.04),needFy*(f?1:1.09)),0,.998);
    const motorLimit=limit*Math.sqrt(Math.max(0,1-reserve*reserve));
    // ABS contacts retain steering under a pressed brake. Rear park still deliberately
    // defeats this reserve on its axle; straight-line stopping power is unchanged.
    const brakeReserve=(f||!pb)?Math.min(.86,Math.max(steerUtil,needFy)*.83):0;
    const absLimit=limit*Math.sqrt(Math.max(0,1-brakeReserve*brakeReserve));
    const braking=Math.min(service+rolling+regen,absLimit)+park;
    const brakeForce=lim(wx*m*.23/H,-braking,braking);
    const netLong=drive-brakeForce,netLimit=drive*netLong>0?motorLimit:limit;
    const Fx=lim(netLong,-netLimit,netLimit);
    const latLimit=Math.sqrt(Math.max(0,limit*limit-Fx*Fx))*(f?1:1-.62*pb);
    const Fy=latLimit>1e-6?-latLimit*Math.tanh(stiffness*alpha/latLimit):0;
    const fx=co*Fx-si*Fy,fy=si*Fx+co*Fy;
    sumX+=fx;sumY+=fy;moment+=X*fy-Y*fx;
    maxRatio=Math.max(maxRatio,Math.hypot(Fx,Fy)/limit);
  }
  // Static brake holds a stopped car on a slope if available grip is sufficient.
  const hold=(s.brake*.95+pb*rear/weightTotal*.9)*mu*weight;
  if(Math.abs(u)<.095 && Math.abs(v)<.085 && Math.abs(r)<.035 && Math.hypot(gravity+demand,sideGravity)<hold){
    sumX=0;sumY=0;moment=0;s.u=0;s.v=0;s.r=0;
  }else{
    // Apply resultant in the old body frame, then rotate velocities into the new body frame;
    // this removes the energy gain of explicit Euler Coriolis terms during fast turns.
    const r1=r+H*moment/c.inertia,dh=H*(r+r1)*.5,co=Math.cos(dh),si=Math.sin(dh);
    const ua=u+sumX*H/m,va=v+sumY*H/m;
    s.u=co*ua+si*va;s.v=-si*ua+co*va;s.r=r1;
  }
  const mid=s.yaw+(r+s.r)*H*.25,du=(u+s.u)*.5,dv=(v+s.v)*.5;
  const dx=(-Math.sin(mid)*du-Math.cos(mid)*dv)*H,dz=(-Math.cos(mid)*du+Math.sin(mid)*dv)*H;
  s.yaw=wrap(s.yaw+(r+s.r)*H*.5);
  s.ax+=(sumX/m-gravity/m-s.ax)*.11;s.ay+=((sumY-sideGravity)/m-s.ay)*.11;
  s.pitch+=(lim(s.ax/G*(c.pitchCompliance??.029),-.047,.047)-s.pitch)*.085;
  s.roll+=(lim(-s.ay/G*(c.rollCompliance??.041),-.068,.068)-s.roll)*.085;
  s.budgetRatio=maxRatio;s.steps++;
  if(contact)contact(dx,dz,s);
}
// Collision normal points OUT of the obstacle in world XZ. Remove only compressive velocity,
// retaining tangential motion and not accelerating a car already separating from the surface.
export function roadContact(s,nx,nz){
  const d=Math.hypot(nx,nz);if(d<1e-8)return 0;
  nx/=d;nz/=d;
  const si=Math.sin(s.yaw),co=Math.cos(s.yaw);
  const nf=-si*nx-co*nz,nl=-co*nx+si*nz;
  const closing=-(s.u*nf+s.v*nl);
  if(closing<=0)return 0;
  s.u+=closing*nf;s.v+=closing*nl;
  s.r*=1/(1+closing*.18);
  return closing;
}
export function advanceRoadCar(s,input,env,dt,contact){
  if(!Number.isFinite(dt)||dt<=0)return;
  s.impact=0;s.acc+=Math.min(dt,.10);
  while(s.acc+1e-11>=H){s.acc=Math.max(0,s.acc-H);tick(s,input,env,contact);}
}

// Actual rendered non-indexed paint mesh triangles [x,z,u,v] per vertex.
// Lazy-build by 32m cell so four-wheel support queries avoid scanning the city.
export function indexRoadSurfaces(layers){
  const cells=new Map(),size=32;
  for(const {vertices,height} of layers){
    if(!Number.isFinite(height)||!vertices)continue;
    for(let i=0;i+11<vertices.length;i+=12){
      const ax=vertices[i],az=vertices[i+1],bx=vertices[i+4],bz=vertices[i+5],cx=vertices[i+8],cz=vertices[i+9];
      const area=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      if(Math.abs(area)<1e-8)continue;
      const item={ax,az,bx,bz,cx,cz,area,height};
      for(let ix=Math.floor(Math.min(ax,bx,cx)/size);ix<=Math.floor(Math.max(ax,bx,cx)/size);ix++)
      for(let iz=Math.floor(Math.min(az,bz,cz)/size);iz<=Math.floor(Math.max(az,bz,cz)/size);iz++){
        const key=ix+iz*256;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(item);
      }
    }
  }
  return (x,z,base)=>{
    let best=base;
    const list=cells.get(Math.floor(x/size)+Math.floor(z/size)*256);
    if(!list)return best;
    for(const q of list){
      if(q.height<=best)continue;
      const u=((q.cx-q.bx)*(z-q.bz)-(q.cz-q.bz)*(x-q.bx))/q.area;
      const v=((q.ax-q.cx)*(z-q.cz)-(q.az-q.cz)*(x-q.cx))/q.area;
      if(u>=-1e-7&&v>=-1e-7&&1-u-v>=-1e-7)best=q.height;
    }
    return best;
  };
}

// Cockpit orientation is body-relative. A free look must not leave the driver's head
// pointing at a fixed place in the world while the cabin turns underneath it.
// Chase view still allows a world-space free orbit. Off input it follows the majority
// of the actual heading delta immediately, smoothing only the remainder.
export function roadViewYaw(view,before,after,speed,dt,cockpit,freeLook){
  const turn=wrap(after-before);
  if(Math.abs(turn)>.70)return freeLook?view:after; // portal/camera cut, not one simulation substep.
  let yaw=view+turn*(cockpit?1:freeLook?0:.60);
  if(!freeLook && Math.abs(speed)>.35)
    yaw+=wrap(after-yaw)*(-Math.expm1(-(cockpit?7:5.8)*Math.max(0,dt)));
  return wrap(yaw);
}
