// Node 22+. Compare the actual world-space slab triangles exported by visual74.cjs.
// node tests/auditVisual74.cjs <complete v7.3> <evidence>
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const [root,out]=process.argv.slice(2);
const read=(p)=>JSON.parse(fs.readFileSync(p,'utf8'));
const get=p=>read(path.join(root,'game',p)), data=p=>read(path.join(out,p+'.json'));
const zones=get('v7/index.json'), legacy=get('v6/district/plan.json');
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const area=P=>Math.abs(P.slice(2).reduce((sum,c,i)=>sum+cross(P[0],P[i+1],c)*.5,0));
function clip(P,A,B,sign){
 const result=[];
 for(let i=0;i<P.length;i++){
  const a=P[i],b=P[(i+1)%P.length],u=sign*cross(A,B,a),v=sign*cross(A,B,b);
  if(u>=0)result.push(a);
  if((u>=0)!==(v>=0))result.push(a.map((val,j)=>val+(b[j]-val)*u/(u-v)));
 }
 return result;
}
function overlap(A,B){
 let p=A;
 for(let i=0;i<3&&p.length;i++)p=clip(p,B[i],B[(i+1)%3],Math.sign(cross(...B)));
 return area(p);
}
const sample=[[0,0],[1,0],[0,1]];
assert.equal(overlap(sample,sample),.5);
assert.equal(overlap(sample,[[1,0],[1,1],[0,1]]),0);
assert.equal(overlap(sample,[[.5,0],[1.5,0],[.5,1]]),.125);
function analyse(ground){
 const faces=[],overlaps=[],offHeight=[],slabs=[];
 for(const [index,o]of ground.slabs.entries()){
  let m2=0;
  for(let i=0;i<o.points.length;i+=3){
   const tri=o.points.slice(i,i+3);
   if(tri.some(p=>Math.abs(p[1]-.715)>.00001))offHeight.push([index,i]);
   const p=tri.map(([x,y,z])=>[x,z]);
   if(area(p)<=1e-9)continue;
   faces.push({p,index,i});m2+=area(p);
  }
  slabs.push({...o,points:undefined,m2,triangles:o.points.length/3});
 }
 let maxArea=0;
 for(const [n,a]of faces.entries())for(let j=0;j<n;j++){
  const b=faces[j],m2=overlap(a.p,b.p);
  maxArea=Math.max(maxArea,m2);
  if(m2>.001)overlaps.push([a.index,a.i/3,b.index,b.i/3,m2]);
 }
 function lookup(x,z){
  const owners=new Set();
  for(const {p,index}of faces)if(p.every((a,k)=>Math.sign(cross(...p))*cross(a,p[(k+1)%3],[x,z])>=-1e-6))owners.add(index);
  return [...owners].map(i=>slabs[i].rule||slabs[i].material||slabs[i].finish||slabs[i].name);
 }
 const covered=(key,id)=>['concrete_pavement_02','granite_tile','KCR / Piazza','HK-C3 / Granite paving','V6 / Paving','V6 / Granite'].includes(key);
 const areas=zones.map(c=>{
   const keys=['vh7','street','walk','close'].map(k=>k+c.id);
   const probes=keys.map(k=>{
     const [x,z,y]=ground.points[k]||[];
     return {k,x,z,y,finishes:x==null?[]:lookup(x,z)};
   });
   const ok=probes.every(p=>p.finishes.length&&p.finishes.every(k=>covered(k,c.id)));
   return {id:c.id,ok,probes}
 });
 return {slabs,areaM2:slabs.reduce((n,o)=>n+o.m2,0),overlaps,maxArea,offHeight,areas,ok:areas.filter(z=>z.ok).length};
}
const before=analyse(data('before/ground')),after=analyse(data('after/ground'));
const entries=['before','after'].map(label=>data(label+'/entry'));
const list=zones.map((c,i)=>{
 const items=get('v7/'+c.id+'.json'),extra=get('v7/extra74/'+c.id+'.json');
 const kit=fs.statSync(path.join(root,'game/v7',c.id+'.bin')).size;
 const count=r=>items.filter(a=>r.test(a[0])).length;
 assert.equal(kit,16*c.kit73);assert.equal(items.length,c.items);
 const extras={};
 for(const [k]of extra)extras[k]=(extras[k]||0)+1;
 return {id:c.id,area:c.area,style:c.style,plots:c.plots,base:items.length,kit:c.kit73,extra:extra.length,
   trees:count(/^(tree|palm)/),shrubs:count(/^shrub/),pots:count(/^potted/),displays:count(/^vitrine/),
   faces:c.metrics73.sides,windows:c.metrics73.windows,extras,
   started:entries[1].harbour.preload74?.order.includes(c.id),before:before.areas[i].ok,after:after.areas[i].ok};
});
const table=list.map(({extras,...r})=>r);
fs.writeFileSync(path.join(out,'areas.csv'),'\uFEFF'+[Object.keys(table[0]),...table.map(r=>Object.values(r))].map(r=>r.join(',')).join('\r\n'));
const frames=data('before/frames'),post=data('after/frames');
const fixed=['id','frame','pos','minute','weather','preset','canvas'];
const mismatch=frames.filter((f,i)=>fixed.some(k=>JSON.stringify(f[k])!==JSON.stringify(post[i]?.[k]))).map(f=>f.id);
const summary={before,after,list,cells:legacy.map(c=>({id:c.id,buildings:c.blocks.length,items:c.items.length,streetKit:c.streetKit?.length??0})),mismatch};
fs.writeFileSync(path.join(out,'audit.json'),JSON.stringify(summary,null,1));
console.log('Deck rules',before.ok,after.ok,'of',zones.length,'overlap',before.overlaps.length,after.overlaps.length,'max m²',before.maxArea,after.maxArea,'area',before.areaM2,after.areaM2,'paired frame mismatches',mismatch);
const bad=after.areas.filter(q=>!q.ok);
if(bad.length)console.log(JSON.stringify(bad).slice(0,900));
assert.equal(zones.length,16);assert.equal(after.ok,zones.length);assert.equal(after.overlaps.length,0);
assert.equal(after.offHeight.length,0);assert.ok(Math.abs(after.areaM2-before.areaM2)/before.areaM2<1e-6);
assert.ok(after.slabs.every(o=>o.wet&&o.shadow&&o.offset===2));
const sidewalks=data('after/ground').raised;
assert.equal(sidewalks.length,2);
assert.ok(sidewalks.every(o=>o.shadow&&o.wet&&o.map&&o.normal&&o.matchingBase&&Math.abs(o.y-.883)<.0001));
assert.equal(sidewalks.reduce((n,s)=>n+s.count,0),7943);
assert.ok(list.every(c=>c.started&&c.extra>0&&c.trees+c.shrubs+c.pots>0&&c.displays>0));
assert.equal(entries[1].harbour.preload74.files,zones.length*3);
assert.equal(entries[1].status,'ready');
assert.equal(frames.length,post.length);assert.equal(mismatch.length,0);
for(const label of ['before','after']){
 assert.deepEqual(data(label+'/routes').bad,[]);
 assert.equal(data(label+'/timing').lost,0);
 assert.equal(data(label+'/checks').load,true);
}
