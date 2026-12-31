import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const root=path.resolve(process.argv[2]||'../victoria-harbour/v7.3/game');
const read=f=>fs.readFileSync(path.join(root,f)),json=f=>JSON.parse(read(f));
const {MeshoptDecoder:decoder}=await import(pathToFileURL(path.join(root,'p1/lib/mesh.js')));
await decoder.ready;
const {min,max,abs,sin,cos,PI,round,hypot}=Math;
const areas=json('v7/index.json');
const plots=[],models=new Map();
for(const p of ['p2','p3']){
 const m=json(p+'/manifest.json'),buf=read(p+'/core.bin');
 plots.push(...m.plots);
 for(const {id,n,ic,stride,off,v,i} of m.chunks.core){
  if(!/^b\d+$/.test(id))continue;
  const verts=new Float32Array(n*stride),index=new Uint32Array(ic);
  decoder.decodeVertexBuffer(new Uint8Array(verts.buffer),n,stride*4,buf.subarray(off,off+v));
  decoder.decodeIndexBuffer(new Uint8Array(index.buffer),ic,4,buf.subarray(off+v,off+v+i));
  models.set(id,{verts,index,stride});
 }
}
const ledger=read('v7/frontages.csv').toString().trim().split(/\r?\n/).slice(1).map(line=>{
 const [id,area,x,z,old,shops,sides,upper,roof,coat]=line.split(',');
 const p=plots[+id],district=areas.find(a=>a.area===area);
 assert(hypot(p.x-x,p.z-z)<.00001&&district&&models.has(p.key));
 return {...p,id:+id,district,old:+old,shops:+shops,sides:+sides,roof:+roof,coat:+coat};
});
const fittings=JSON.parse(read('v7/harbour.js').toString().match(/const fittings=(\[.*?\])/)[1]);
const rows=[];
for(const {id,kit73} of areas){
 rows.push(...json('v7/'+id+'.json'));
 const b=read('v7/'+id+'.bin');
 assert.equal(b.length,kit73*16);
 for(let i=0;i<b.length;i+=16)rows.push([fittings[b[i]],b.readInt32LE(i+1)/1000,b.readUInt16LE(i+9)/100,b.readInt32LE(i+5)/1000,b.readInt16LE(i+11)/10000,b[i+13]/100,b[i+14],b[i+15]/100]);
}
function side(p,j){
 const a=j*PI/2,dx=round(sin(a)),dz=round(cos(a)),w=(j%2?p.d:p.w),d=(j%2?p.w:p.d);
 const pos=(u,v)=>[p.x+dx*v+dz*u,p.z+dz*v-dx*u];
 const uv=(x,z)=>[dz*(x-p.x)-dx*(z-p.z),dx*(x-p.x)+dz*(z-p.z)];
 const parts=p.local.filter(([name,x,y,z,t])=>{
  const [u,v]=uv(x,z);
  return /^(shop73|vitrine)/.test(name)&&cos(t-a)>.999&&abs(u)<w/2&&abs(v-d/2)<3.3;
 });
 return {a,j,w,d,pos,uv,parts};
}
const grid=new Map();function cell(x,z){return Math.floor(x/64)*1024+Math.floor(z/64)};for(const r of rows){const k=cell(r[1],r[3]);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(r)}
function nearby(x,z){const set=[]; for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)set.push(...grid.get(cell(x+i*64,z+j*64))||[]);return set}
for(const p of ledger){
 p.local=nearby(p.x,p.z).filter(([name,x,y,z])=>abs(x-p.x)<p.w/2+8&&abs(z-p.z)<p.d/2+8);
 p.faces=[0,1,2,3].map(j=>side(p,j));
}
// Use actual full-resolution mesh vertices, scaled and turned as in light/banks.js.
function triangles(p){
 const {verts:v,index:f,stride:s}=models.get(p.key),c=round(cos(p.turn*PI/2)),t=round(sin(p.turn*PI/2));
 const points=Array.from({length:v.length/s},(_,i)=>{
  const k=i*s;
  return [(v[k]*c+v[k+2]*t)*p.s,(-v[k]*t+v[k+2]*c)*p.s,v[k+1]*p.s];
 });
 const out=[];
 for(let k=0;k<f.length;k+=3){
  const a=points[f[k]],b=points[f[k+1]],c=points[f[k+2]],hi=max(a[2],b[2],c[2]);
  if(hi<(p.h-p.y)*.45)continue;
  const A=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
  out.push({a,b,c,A,hi,lo:min(a[2],b[2],c[2]),l:min(a[0],b[0],c[0]),r:max(a[0],b[0],c[0]),d:min(a[1],b[1],c[1]),u:max(a[1],b[1],c[1])});
 }
 return out.sort((a,b)=>b.hi-a.hi);
}
// Barycentric vertical rays on the visible upper envelope. Reject disconnected or uneven patches.
function support(tris,x,z,w,d,h,tilted=false){
 const region=[];
 for(const q of tris){
  if(q.hi<h-(tilted?.15:.016))break;
  if(q.l<=x+w&&q.r>=x-w&&q.d<=z+d&&q.u>=z-d)region.push(q);
 }
 let hi=-Infinity,lo=Infinity;
 const nx=Math.ceil(w/.045),nz=Math.ceil(d/.045);
 for(let i=-nx;i<=nx;i++)for(let j=-nz;j<=nz;j++){
  const u=x+w*i/nx,v=z+d*j/nz;
  let y=-Infinity;
  for(const q of region){
   if(q.hi<y)break;
   if(u<q.l||u>q.r||v<q.d||v>q.u||q.A<=1e-10)continue;
   const {a,b,c,A}=q;
   const s=((v-a[1])*(c[0]-a[0])-(u-a[0])*(c[1]-a[1]))/A;
   const t=((b[1]-a[1])*(u-a[0])-(b[0]-a[0])*(v-a[1]))/A;
   if(s>=-1e-8&&t>=-1e-8&&s+t<=1.00000001)y=max(y,a[2]+s*(b[2]-a[2])+t*(c[2]-a[2]));
  }
  if(!Number.isFinite(y)||abs(y-h)>(tilted?.15:.014))return;
  lo=min(lo,y);hi=max(hi,y);
  if(hi-lo>(tilted?.277:.012))return;
 }
 return {lo,hi};
}
function roof(p){
 const tris=triangles(p),top=tris[0].hi;
 const tilted=p.key==="b3443118089"; const cand=tris.filter(q=>q.A>.002&&(tilted||q.hi-q.lo<.03));
 for(const [name,w,d] of [['tank73',1.32,1.18],['roofVent74',.50,.40],['beacon74',.14,.14]]){
  if(tilted&&name!=="beacon74")continue; for(const {a,b,c,hi,lo} of cand){
   if(hi<top*.48)break;
   for(const [i,j] of [[1/3,1/3],[.2,.2],[.6,.2],[.2,.6]]){
    const point=k=>a[k]+i*(b[k]-a[k])+j*(c[k]-a[k]);
    const x=point(0),z=point(1),h=point(2);
    if(abs(x)+w>p.w/2||abs(z)+d>p.d/2)continue;
    const q=support(tris,x,z,w,d,h,tilted);
    if(q)return {name,x,z,...q,top};
   }
  }
 }
}
const extra=new Map(areas.map(a=>[a.id,[]])),placed=[],audit=[];
function add(p,name,x,y,z,a,sign=0,s=1,sx=1){
 const r=[name,x,y,z,a,s,sign,sx].map(v=>typeof v==='number'?+v.toFixed(6):v);
 extra.get(p.district.id).push(r);
 placed.push(r);
}
function envelope(name){
 if(/^(shop73|vitrine|housing|arcade|deli)/.test(name))return [2.06,2.29];
 if(/^(plate73|bladeSign)/.test(name))return name==='plate73'?[.84,.36]:[.1,.87];
 if(/^(drain73|cooler|lattice)/.test(name))return name==='lattice'?[1.07,.27]:name==='cooler'?[.72,.69]:[.27,.34];
 if(name==='lane74')return [1.38,.31];
 if(name==='gully')return [.36,.23];
 return [1.65,1.65];
}
// Decode podium and detailed shop shells, excluding old stock/sign triangles that banks.js removes.
const shells=new Map();
for(const p of ['p2','p3']){
 const m=json(p+'/manifest.json');
 for(const [key,chunk] of Object.entries(m.chunks)){
  const buf=read(p+'/'+key+'.bin');
  for(const {id,n,ic,stride,off,v,i} of chunk){
   if(!/^p\d+[ns]$/.test(id))continue;
   const verts=new Float32Array(n*stride),indices=new Uint32Array(ic);
   decoder.decodeVertexBuffer(new Uint8Array(verts.buffer),n,stride*4,buf.subarray(off,off+v));
   decoder.decodeIndexBuffer(new Uint8Array(indices.buffer),ic,4,buf.subarray(off+v,off+v+i));
   const pts=Array.from({length:n},(_,i)=>[verts[i*stride],verts[i*stride+1],verts[i*stride+2],verts[i*stride+11]]);
   const faces=[];
   for(let k=0;k<ic;k+=3){
    const tri=[pts[indices[k]],pts[indices[k+1]],pts[indices[k+2]]],kind=tri[0][3];
    if(id.endsWith('n')&&[1,4,6].includes(kind)&&tri.every(([x,y,z])=>{
     const r=max(abs(x),abs(z)),side=min(abs(x),abs(z));
     return kind===6?r>=13.001&&r<=13.27&&y>=1.14&&y<=3.41:side>=1.31&&side<=1.52&&y>=2.89&&y<=3.59;
    }))continue;
    if(tri.some(([x,y,z])=>y<6))faces.push(tri);
   }
   shells.set(id,faces);
  }
 }
}
function strip(p,j){
 const c=round(cos(j*PI/2)),s=round(sin(j*PI/2)),tris=[];
 for(const suffix of ['n','s']){
  for(const tri of shells.get('p'+p.style+suffix)||[]){
   const [a,b,e]=tri.map(([x,y,z])=>[(c*x*p.w-s*z*p.d)/28,y*p.y/9,(s*x*p.w+c*z*p.d)/28]);
   const depth=max(a[2],b[2],e[2]);
   if(depth>0)tris.push({l:min(a[0],b[0],e[0]),r:max(a[0],b[0],e[0]),bottom:min(a[1],b[1],e[1]),top:max(a[1],b[1],e[1]),depth});
  }
 }
 return tris.sort((a,b)=>b.depth-a.depth);
}
function lane(p,face){
 const {a,j,w,d,pos,uv}=face;
 const profile=strip(p,j);const nominal=d*.5;
 const other=plots.filter(q=>q!==plots[p.id]).map(q=>{
  const [u0,v0]=uv(q.x,q.z);
  return [u0,(j%2?q.d:q.w)/2,v0-(j%2?q.w:q.d)*.5,v0+(j%2?q.w:q.d)*.54,q,v0];
 }).filter(([u0,half,front,back])=>abs(u0)<w/2+half&&front<nominal+8&&back>nominal-1);
 for(const r of other)r.push(strip(r[4],(j+2)%4));
 const blocked=[];
 for(const [name,x,y,z,t,s,num,sx] of [...p.local,...placed]){
  if(y>3.95||name==='gully')continue;
  const [u0,v0]=uv(x,z);
  const [W,D]=envelope(name),c=abs(cos(t-a)),r=abs(sin(t-a));
  const extent=s*(W*sx*r+D*c);
  if(v0+extent<nominal-1.31||v0-extent>nominal+10)continue;
  blocked.push([u0,s*(W*sx*c+D*r),v0-extent]);
 }
 let best;
 for(let n=0;n<2;n++){
  const sx=n?.89:1;
  for(let i=Math.ceil(-w*5+19);i<=w*5-19;i++){
   const u=i/10;
   if(abs(u)<2.05+1.38*sx)continue;
   const pane=profile.find(q=>q.r>u-1.38*sx&&q.l<u+1.38*sx&&q.bottom<3.13&&q.top>.28);
   const v=max(nominal,pane?.depth||0)+.024;
   let gap=8;
   for(const [u0,half,front,back,q,v0,side] of other)if(abs(u0-u)<half+1.38*sx+.11){
    const facing=side.find(q=>q.r>u0-u-1.38*sx&&q.l<u0-u+1.38*sx&&q.bottom<3.13&&q.top>.28);
    gap=min(gap,v0-max(facing?.depth||0,v0-front)-v-.31);
   }
   for(const [u0,half,front] of blocked)if(abs(u0-u)<half+1.38*sx+.11)gap=min(gap,front-v-.31);
   if(gap<.96)continue;
   const score=min(gap,3)-.018*abs(abs(u)-.29*w)-n*.28;
   if(!best||best.score<score)best={u,v,sx,gap,score};
  }
 }
 return best;
}
for(const p of ledger){
 assert.equal(p.faces.filter(f=>f.parts.length).length,p.sides);
 assert.equal(p.faces.flatMap(f=>f.parts).length,p.old+p.shops);
 for(const face of p.faces.filter(f=>!f.parts.length)){
  const b=lane(p,face);
  if(!b){console.log('skip',p.id,face.j);continue}
  const [x,z]=face.pos(b.u,b.v);
  add(p,'lane74',x,.738,z,face.a,(p.coat*7+p.id+face.j*3)%48,1,b.sx);
  audit.push([p.id,p.district.id,'lane74',face.j,x,.738,z,b.gap]);
 }
}
console.log('lanes',audit.length);
assert.equal(ledger.filter(p=>p.sides<4).length,70);
assert.equal(audit.length,74);
for(const p of ledger.filter(p=>!p.roof)){
 const r=roof(p);
 assert(r,'Roof '+p.id);
 const x=p.x+r.x,z=p.z+r.z,y=.75+p.y+r.lo;
 assert(r.hi-r.lo<=(r.name==='beacon74'?.277:.012));
 add(p,r.name,x,y,z,0);
 audit.push([p.id,p.district.id,r.name,'',x,y,z,'',r.hi-r.lo,r.top-r.lo]);
}
assert.equal(audit.length,74+121);
// Dimensions verified on meshopt-decoded kit.glb. Keep each attachment in its original district.
for(const district of areas){
 for(const [k,x,y,z,a,s,sign,sx] of json('v7/'+district.id+'.json')){
  const name={gully:'grate74',gallerySpan:'soffit74',stoneBank:'coping74'}[k];
  if(!name)continue;
  if(name==='grate74'&&nearby(x,z).some(([id,u,h,v])=>id!=='gully'&&h<.95&&hypot(u-x,v-z)<1.2))continue;
  if(name==='soffit74'&&nearby(x,z).some(([id,u,h,v])=>id==='brace73'&&hypot(u-x,v-z)<1.27))continue;
  add({district},name,x,y,z,a,sign,s,sx);
 }
}
const output=path.resolve(process.argv[3]||'v7/extra74');
fs.mkdirSync(output,{recursive:true});
function save(file,data){
 const dst=path.join(output,file);
 if(process.argv.includes('--check'))assert.equal(fs.readFileSync(dst,'utf8'),data,file);
 else fs.writeFileSync(dst,data);
}
for(const [id,list] of extra){
 for(const [name,...numbers] of list)assert(name&&numbers.length===7&&numbers.every(Number.isFinite));
 save(id+'.json',JSON.stringify(list)+'\n');
}
save('audit.csv','plot,district,part,face,x,y,z,clearance_m,support_delta_m,below_peak_m\n'+audit.map(r=>r.map(v=>typeof v==='number'?+v.toFixed(6):v).join(',')).join('\n')+'\n');
console.log('plots',ledger.length,'parts',Object.fromEntries([...new Set(placed.map(x=>x[0]))].map(k=>[k,placed.filter(x=>x[0]===k).length])));
