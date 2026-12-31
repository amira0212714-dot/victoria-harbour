// node test.mjs path/to/game/light/game.js
// Exercise actual map geometry and roads. Static boxes are represented by
// an injected obstacle. Full scene collisions require a live game run.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {promenade,shoreRoutes} from '../game/v7/shore74.js';
const src=readFileSync(process.argv[2],'utf8');
function readBank(name){
  const start=src.indexOf('const '+name+'=(()=>{');
  assert(start>=0);
  const end=src.indexOf('    })();',start);
  return Function(src.slice(start,end+9)+';return '+name)();
}
const k3=readBank('k3'),i4=readBank('i4');
const routes=shoreRoutes(k3,i4);
const pool=Array.from({length:18},()=>({pos:{set(x,y,z){Object.assign(this,{x,y,z})}},
  rig:{root:{visible:false}}}));
const blockers=[];
const free=(x,z)=>{
  const b=z< -175?i4:k3;
  return b.inside(x,z)&&!b.road(x,z)&&b.edge(x,z).dist>=1.4 &&
    !blockers.some(o=>Math.abs(o.x-x)<.8&&Math.abs(o.z-z)<.8);
};
let total=0,min=Infinity,max=0,watch=0,closest=0;
const segments=new Set();
for(const r of routes){
  const walk=promenade(k3,i4,free,.7);
  pool.forEach(n=>n.shorePath=null);
  const p={x:r.x+r.nx*6,z:r.z+r.nz*6};
  walk.place(pool,pool,p,205);
  const active=pool.filter(n=>n.shorePath);
  min=Math.min(min,active.length);max=Math.max(max,active.length);
  total+=active.length;
  const near=Math.min(...active.map(n=>Math.hypot(n.pos.x-p.x,n.pos.z-p.z)));
  closest=Math.max(closest,near);
  assert(near<50,JSON.stringify({id:r.id,near}));
  for(const n of active){
    const s=n.shorePath;
    assert.equal(s.r.bank,r.bank);
    segments.add((r.bank===k3?'K':'I')+s.r.index);
    if(n.state==='watch')watch++;
    assert(free(n.pos.x,n.pos.z));
    for(let offset=s.lo;offset<=s.hi;offset+=.25){
      assert(free(s.x+s.r.u*offset,s.z+s.r.v*offset));
    }
  }
}
assert.equal(segments.size,34);
assert(watch>0&&watch<total);
const walk=promenade(k3,i4,free,.7);
walk.place(pool,pool,{x:64,z:12},205);
const n=pool.find(n=>n.shorePath);
assert(n);
const {x,z}=n.pos;
n.timer=0;n.state='watch';walk.target(n);
assert.equal(n.state,'walk');
blockers.push({x:n.targetX,z:n.targetZ});
n.pos.set(n.targetX,.7,n.targetZ);
assert.equal(walk.check(n,x,z),false);
assert.equal(n.pos.x,x);
assert.equal(n.pos.z,z);
assert.equal(n.state,'watch');
n.combatState='swimming';
walk.place(pool,pool,{x:-600,z:-718},205);
assert.equal(n.pos.x,x);
assert.equal(n.pos.z,z);
assert(pool.some(m=>m.shorePath?.r.bank===i4));
console.log({segments:segments.size,samples:routes.length,min,max,average:total/routes.length,watch,closest});
blockers.length=0;
n.combatState='normal';
const s=n.shorePath;
n.pos.set(s.r.x+s.r.nx*1.1,.7,s.r.z+s.r.nz*1.1);
walk.goal(n);
assert.equal(walk.check(n,s.r.x+s.r.nx*1.05,s.r.z+s.r.nz*1.05),true);
let steps=0,pauses=0;
for(const m of pool.filter(m=>m.shorePath)){
  for(let i=0;i<2400;i++){
    m.timer-=1/30;
    walk.target(m);
    if(m.state==='watch'){pauses++;continue;}
    const {x,z}=m.pos,dx=m.targetX-x,dz=m.targetZ-z,d=Math.hypot(dx,dz);
    if(d<=.5){m.timer=0;continue;}
    m.pos.set(x+dx*.05/d,.7,z+dz*.05/d);
    assert(walk.check(m,x,z));
    assert(!m.shorePath.r.bank.road(m.pos.x,m.pos.z));
    steps++;
  }
}
assert(steps>1000 && pauses>0);
console.log({steps,pauses});
