// SI units. Three.js world: +Y up; local -Z = forward, local -X = left, +yaw turns left.
// Four planar tyre contacts; mass/inertia, tyre curve, CG, damping and motor maps are game estimates.
const G=9.80665, H=1/120;
const lim=(n,a,b)=>Math.max(a,Math.min(b,n));
const val=(n,d=0)=>Number.isFinite(n)?n:d;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const approach=(a,b,d)=>a+lim(b-a,-d,d);
export const SU7_ROAD=Object.freeze({mass:2360,L:3,lf:1.49,lr:1.51,track:1.68,height:.49,inertia:4580,
  power:1138000,wheelEfficiency:.93,top:350/3.6,reverseTop:8.33,mu:1.27,cdA:.67,cLiftA:.66,rr:.012});
export function makeRoadCar(yaw=0,u=0){
  return {yaw,u,v:0,r:0,steer:0,throttle:0,brake:0,ax:0,ay:0,roll:0,pitch:0,acc:0,gear:u<-.1?-1:1,
    heldDirection:0,dwell:0,loads:new Float64Array(4),angles:new Float64Array(4),
    wheelSpeeds:new Float64Array(4),budgetRatio:0,impact:0,steps:0};
}
export function resetRoadCar(s,yaw=0,u=0){
  Object.assign(s,makeRoadCar(val(yaw),val(u)));
}
function tick(s,input,e,contact){
  const c=SU7_ROAD, m=c.mass,t=c.track,u=s.u,v=s.v,r=s.r;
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
  s.throttle=approach(s.throttle,(brake||pb)?0:gas,H*((brake||pb)?22:gas>s.throttle?3.7:10));
  s.brake=approach(s.brake,brake,H*(brake>s.brake?14:16));
  const wet=lim(val(e.wet),0,1),ice=lim(val(e.ice),0,1),flat=e.flat?1:0;
  const mu=c.mu*(1-wet*.29)*(1-ice*.75)*(1-.58*flat);
  // A/D and the analogue stick command road-wheel angle. Use the full low-speed rack until
  // the requested curvature would exceed this surface's lateral budget. A faster rack and
  // reversal slew give city manoeuvres immediate bite without applying yaw directly.
  const abs=Math.abs(u),axis=-lim(val(input.right),-1,1),rack=.606;
  const available=mu*G,latTarget=(input.track?.98:.91)*available;
  const speedSq=u*u, envelope=Math.atan(c.L*latTarget/Math.max(1,speedSq))+.007*Math.min(1,32/Math.max(abs,1));
  const target=axis*Math.min(rack,pb?Math.max(envelope,.085+.52/(1+(abs/12)**1.8)):envelope);
  const returning=s.steer*target<0||Math.abs(target)<Math.abs(s.steer);
  s.steer=approach(s.steer,target,H*(returning?4.8:3.65));
  // Predict axle cornering demand (including actual tyre slip, below). AWD/traction control
  // must reserve lateral force before spending grip on motor torque; prioritising 1 MW of
  // drive first made a W+D turn power-spin even on dry pavement in the original integration.
  const rackTan=Math.tan(s.steer);
  const steerUtil=lim(Math.abs(rackTan)*speedSq/(c.L*available),0,.96);
  const grade=lim(val(e.grade),-.5,.5),bank=lim(val(e.crossfall),-.3,.3);
  const slope=1/Math.sqrt(1+grade*grade+bank*bank),weight=m*G*slope;
  const aero=.5*1.225*u*u,down=aero*c.cLiftA,weightTotal=weight+down;
  const front=lim(weight*c.lr/c.L+down*.43-m*s.ax*c.height/c.L,.10*weightTotal,.90*weightTotal);
  const rear=weightTotal-front,shift=m*s.ay*c.height/t;
  const fShift=lim(shift*.53,-.46*front,.46*front),rShift=lim(shift*.47,-.46*rear,.46*rear);
  s.loads[0]=front/2-fShift;s.loads[1]=front/2+fShift;
  s.loads[2]=rear/2-rShift;s.loads[3]=rear/2+rShift;
  const wear=lim(val(e.health,1),.12,1),driveMode=input.track?1:.68;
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
    Math.min((s.gear<0?8500:35500*driveMode),c.power*c.wheelEfficiency*driveMode/Math.max(abs,1));
  const gravity=-m*G*grade*slope,drag=-.5*1.225*c.cdA*u*abs;
  const sideGravity=-m*G*bank*slope;
  let sumX=gravity+drag,sumY=sideGravity,moment=0;
  let maxRatio=0;
  for(let i=0;i<4;i++){
    const f=i<2,left=(i&1)===0,X=f?c.lf:-c.lr,Y=(left?1:-1)*t*.5;
    const load=s.loads[i],limit=mu*load;
    // Ackermann: inside wheel steers farther, both front contact normals share a turn centre.
    const delta=f?Math.atan2(rackTan,1-Y*rackTan/c.L):0;
    s.angles[i]=delta;
    const co=Math.cos(delta),si=Math.sin(delta);
    const cx=u-r*Y,cy=v+r*X,wx=co*cx+si*cy,wy=-si*cx+co*cy;
    s.wheelSpeeds[i]=wx;
    // Load-aware AWD allocation. Rear e-brake doesn't lock the front tyres.
    const baseSplit=f?.31:.69;
    const drive=demand*(.55*baseSplit*(load/(f?front:rear))+.45*load/weightTotal);
    const service=s.brake*1.40*m*G*(.80*load/weightTotal+.20*(f?.65:.35)*.5);
    const park=f?0:pb*limit*.96;
    const regen=(1-s.throttle)*(1-s.brake)*Math.min(abs*.39,1)*m*1.05*load/weightTotal;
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
  s.pitch+=(lim(s.ax/G*.029,-.047,.047)-s.pitch)*.085;
  s.roll+=(lim(-s.ay/G*.041,-.068,.068)-s.roll)*.085;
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
