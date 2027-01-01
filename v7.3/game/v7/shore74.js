// Work in the same shoreline coordinates as the seawalls and swimming exits.
// The remaining polygon edges close the inland map and are not promenades.
export function shoreRoutes(k3,i4) {
  const routes=[];
  for (const [bank,count,sign] of [[k3,18,1],[i4,16,-1]]) {
    for (const e of bank.ring.slice(0,count)) {
      const n=Math.max(1,Math.round(e.l/19)), pitch=e.l/n;
      for (let j=0;j<n;j++) {
        const t=(j+.5)*pitch;
        routes.push({bank,index:e.i,id:routes.length,x:e.x+t*e.u,z:e.z+t*e.v,
          u:e.u,v:e.v,nx:-sign*e.v,nz:sign*e.u,half:pitch*.41});
      }
    }
  }
  return routes;
}

function distance2(a,b) {
  return (a.x-b.x)**2+(a.z-b.z)**2;
}

// Stay clear of ferry boarding lanes even when the gates are open.
function clear(r,x,z,free) {
  if ((r.nz>0 && z>0 && Math.abs(x+36)<12 && z<60) ||
      (z< -660 && z> -736 && Math.abs(x+562)<12)) return false;
  return free(x,z) && !r.bank.road(x+.65,z) && !r.bank.road(x-.65,z)
                   && !r.bank.road(x,z+.65) && !r.bank.road(x,z-.65);
}

// Try several parallel lanes, shortening at the first obstruction on each side.
// k3FreePedestrian already pads static collider bounds by 65 cm.
function lane(r,free) {
  const offsets=[3.1,5.7,4.35,7.5];
  for(let j=0;j<offsets.length;j++){
    const h=offsets[(r.id+j)%offsets.length];
    const x=r.x+r.nx*h,z=r.z+r.nz*h;
    if(!clear(r,x,z,free))continue;
    // One 60 cm probe interval skipped a corner on the eastern island.
    // Work with integer indices to keep both endpoints on the 30 cm grid.
    const step=.3,last=Math.floor(r.half/step);
    const open=i=>clear(r,x+step*i*r.u,z+step*i*r.v,free);
    let left=0,right=0;
    while(left>-last&&open(left-1))left--;
    while(right<last&&open(right+1))right++;
    const lo=left*step,hi=right*step;
    if(hi-lo>=6)return {r,x,z,lo,hi,dir:r.id%2?1:-1};
  }
}

function goal(n) {
  const {x,z,r,lo,hi,dir}=n.shorePath;
  const t=dir>0?hi:lo;
  n.targetX=x+t*r.u;
  n.targetZ=z+t*r.v;
  n.state='walk';
  n.timer=18;
}

export function promenade(k3,i4,free,ground) {
  const routes=shoreRoutes(k3,i4);
  let lastX=Infinity,lastZ=Infinity,lastR=0;
  function place(pool,crowd,p,maxR) {
    // No route scans while standing still. Keep assigned walkers until beyond
    // the admission ring so a turn or a few steps cannot reshuffle the crowd.
    const radius=Math.min(153,maxR*.84);
    if((p.x-lastX)**2+(p.z-lastZ)**2<25 && lastR===radius)return;
    const jump=(p.x-lastX)**2+(p.z-lastZ)**2>85**2;
    lastX=p.x;lastZ=p.z;lastR=radius;
    const used=new Set(),idle=[];
    for(const n of pool){
      if(n.shorePath && ((n.combatState && n.combatState!=='normal') ||
          distance2(n.pos,p)<(radius+22)**2)){
        used.add(n.shorePath.r);
      }else{
        n.shorePath=null;
        n.rig.root.visible=false;
        idle.push(n);
      }
    }
    if(!idle.length)return;
    const nearby=routes.filter(r=>!used.has(r)&&distance2(p,r)<radius**2);
    nearby.sort((a,b)=>distance2(p,a)-distance2(p,b));
    for(const r of nearby){
      if(!idle.length)break;
      if(!jump && distance2(p,r)<Math.min(92,radius*.68)**2)continue;
      const s=lane(r,free);
      if(!s)continue;
      const t=(s.lo+s.hi)*.5+Math.sin(r.id*51.37)*(s.hi-s.lo)*.21;
      const point={x:s.x+t*r.u,z:s.z+t*r.v};
      if(distance2(p,point)<2.25 || !clear(r,point.x,point.z,free) ||
          crowd.some(m=>(m.shorePath||m.rig.root.visible)&&distance2(m.pos,point)<3.4**2))continue;
      const n=idle.pop();
      n.shorePath=s;
      n.pos.set(point.x,ground,point.z);
      n.homeBounds=null;
      n.fleeTimer=n.hitCount=n.bubbleTime=0;
      if(n.bubbleEl)n.bubbleEl.style.display='none';
      goal(n);
      if(r.id%4===1){
        n.state='watch';
        n.timer=2+r.id%5;
        n.yaw=Math.atan2(r.nx,r.nz);
      }else n.yaw=Math.atan2(-s.dir*r.u,-s.dir*r.v);
    }
  }

  // Use the original rig's walking, gaze, evasion, combat and swim animation.
  function target(n) {
    const s=n.shorePath;
    if(n.timer>0)return;
    if(n.state==='walk'){
      s.dir*=-1;
      if(!n.fleeTimer && Math.random()<.66){
        n.state='watch';
        n.timer=2.8+Math.random()*5;
        return;
      }
    }
    goal(n);
  }

  function check(n,x,z) {
    const s=n.shorePath;
    if(clear(s.r,n.pos.x,n.pos.z,free))return true;
    // After a shove outside the safe lane, allow a return step. The engine
    // still resolves the body against walls, vehicles and the seawall below.
    if(!clear(s.r,x,z,free) && distance2(n.pos,s)<(x-s.x)**2+(z-s.z)**2 &&
       !s.r.bank.road(n.pos.x,n.pos.z))return true;
    // A newly streamed obstacle, evasive step or road blocks this direction.
    n.pos.x=x;n.pos.z=z;
    s.dir*=-1;
    goal(n);
    n.state='watch';n.timer=1.2;
    return false;
  }
  return {place,target,check,goal};
}
