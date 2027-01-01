// Test-only Playwright expression. Use a fresh disposable browser storage context.
// lab references the instance from tick in the harness. Never loaded by the game.
async () => {
 const {shoreRoutes,promenade}=await import('/v7/shore74.js');
 const {hkGTA:g,playerState:player,k3,i4,isHKWeatherSheltered:dry,k3FreePedestrian:free,resolveWorldCollisions:walk}=lab;
 const routes=shoreRoutes(k3,i4), points=new Map(),seen=new Set(),errors=[];
 const shore={probes:routes.length,count:0,min:Infinity,max:0,empty:0,placed:0,blocked:0,pushed:0,watch:0,wrongBank:0};
 for(const r of routes){
  const p={x:r.x+r.nx*6,z:r.z+r.nz*6};
  const rigs=lab.shorePool74.map(n=>({pos:n.pos.clone(),rig:{root:{visible:false}}}));
  promenade(k3,i4,free,.75).place(rigs,rigs,p,185);
  const active=rigs.filter(n=>n.shorePath);
  shore.min=Math.min(shore.min,active.length);shore.max=Math.max(shore.max,active.length);
  if(!active.length)shore.empty++;
  for(const n of active){
   const s=n.shorePath;
   if(n.state==='watch')shore.watch++;
   if(s.r.bank!==r.bank)shore.wrongBank++;
   shore.placed++;
   seen.add((s.r.bank===k3?'K':'I')+s.r.index);
   points.set(s.r.id,s);
  }
 }
 for(const [id,s] of points){
  for(let d=s.lo;d<=s.hi+.00001;d+=.3){
   const x=s.x+d*s.r.u,z=s.z+d*s.r.v;shore.count++;
   const p=player.pos.clone().set(x,.75,z);
   const blocked=!free(x,z)||s.r.bank.road(x,z);if(blocked)shore.blocked++;
   walk(p,.38,true,false);
   const dist=Math.hypot(p.x-x,p.z-z);
   if(dist>.01)shore.pushed++;
   if((blocked||dist>.01)&&errors.length<15)errors.push({id,x,z,blocked,dist});
  }
 }
 Object.assign(shore,{lanes:points.size,segments:seen.size,errors});
 const cover=[[-632,2.46,-712.3],[-632,10,-712.3],[-632,2.46,-719],[-710,2.46,-692]].map(p=>[p,dry(...p)]);
 lab.updateHKWet(1,1);const water=[lab.hkRainLayer.wet,lab.hkRainLayer.pool];
 lab.updateHKWet(18,0);water.push(lab.hkRainLayer.wet,lab.hkRainLayer.pool);
 const carCount=g.cars.length,rigs=lab.npcList.length;
 const cells={};
 for(const [name,frame]of Object.entries(lab.frames)){
  if(!/^(kcr|boc)[A-E][1-5]$|^vh7/.test(name))continue;
  const [x,y,z]=frame,p=player.pos.clone().set(x,.75,z);walk(p,.45,false,false);
  cells[name]={x,z,free:free(x,z),moved:+Math.hypot(p.x-x,p.z-z).toFixed(3)};
 }
 const builtin=window.__runHKRegressionSuite();
 const store='hk_victoria_harbour_p3_save_v1',old=localStorage.getItem(store),money=g.cash,time=g.clockMin;
 const save=lab.saveHKGameProgress(),d=JSON.parse(localStorage.getItem(store)||'{}');
 g.cash=91;g.clockMin=31;lab.loadHKGameProgress();
 const saved={cash:[money,d.cash,g.cash],minutes:[time,d.clockMin,g.clockMin],delta:Math.abs(time-g.clockMin)};
 const load=money===g.cash&&saved.delta<1e-8;
 g.cash=money;g.clockMin=time;
 if(old===null)localStorage.removeItem(store);else localStorage.setItem(store,old);
 return {shore,carCount,rigs,cover,water,builtin,save,load,saved,storedVersion:d.v,storedCars:d.cars?.length,cells};
}
