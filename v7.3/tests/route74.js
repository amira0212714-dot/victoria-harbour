// Disposable loaded-game page only. Ground queries on copies, no teleport.
() => {
 const {frames,resolveWorldCollisions:walk,playerState:player}=lab;
 const points=[],bad=[];
 const probe=(x,z)=>{
  const y=window.__hkRoadY(x,z);
  const p=player.pos.clone().set(x,y,z);
  walk(p,.45,false,false);
  const d=Math.hypot(p.x-x,p.z-z);
  if(!Number.isFinite(d+y))throw Error('invalid ground result');
  return d;
 };
 for(const name of Object.keys(frames).filter(k=>k.startsWith('vh7'))){
  const [x,,z]=frames[name];
  // 12 m square, axial neighbours, verify the intervening 25 cm sample too.
  const seen=new Set(),q=[[0,0]],cache=new Map();
  const free=(i,j)=>{
   const k=i*100+j;
   if(!cache.has(k))cache.set(k,probe(x+i*.25,z+j*.25)<=.01);
   return cache.get(k);
  };
  const origin=probe(x,z);
  let radius=0;
  for(let n=0;n<q.length;n++){
   const [i,j]=q[n],key=i*100+j;
   if(seen.has(key)||!free(i,j))continue;
   seen.add(key);
   radius=Math.max(radius,Math.hypot(i,j)*.25);
   for(const [a,b]of [[1,0],[-1,0],[0,1],[0,-1]]){
    const u=i+2*a,v=j+2*b;
    if(Math.abs(u)>24||Math.abs(v)>24||seen.has(u*100+v))continue;
    if(free(i+a,j+b))q.push([u,v]);
   }
  }
  if(origin>.01||radius<2)bad.push(name);
  points.push({name,x,z,origin,count:cache.size,reachable:seen.size,radius});
 }
 const adjacent=Object.entries(frames).filter(([k])=>/^(walk|street|close)(.+)/.test(k)&&frames['vh7'+k.replace(/^(walk|street|close)/,'')])
  .map(([name,[x,,z]])=>({name,delta:probe(x,z)}));
 return {points,bad,adjacent,total:points.reduce((n,p)=>n+p.count,0)};
}
