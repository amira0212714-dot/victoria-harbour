// Rebuild a small genuine map LOD from the game's authored map + HK LandsD/Open3Dhk
// meshes distributed with it. Coordinates in game metres, not survey WGS84.
// clip hulls at measured floor heights in decoded shipped far meshes (not stock skylines).
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {MeshoptDecoder as decoder} from '../game/p1/lib/mesh.js';
const {createCanvas,loadImage}=createRequire(import.meta.url)('@napi-rs/canvas');
const path=p=>new URL('../game/'+p,import.meta.url),read=p=>fs.readFileSync(path(p)),json=p=>JSON.parse(read(p));
const s=read('light/game.js').toString(),T=Function(read('assets/engine.js')+';return HKLIB.THREE')();
const chart=Function('THREE',s.slice(s.indexOf('const k3barriers=[];'),s.indexOf('    window.__kowRoadRows='))+`return {shores:[k3.d.poly,i4.d.poly],roads:[...k3.d.roads,...i4.d.roads],parks:hkMap.config.mapParks,towers:[...k3.d.towers,...i4.d.towers.map(([x,z,...a])=>[x,z-420,...a])],decks:[...hkMap.banks.map(b=>b.pier.deck),[hkSites5.byId[47].x-hkSites5.byId[47].w/2,hkSites5.byId[47].z-hkSites5.byId[47].d/2,hkSites5.byId[47].w,hkSites5.byId[47].d]]}`)(T);
await decoder.ready;
const rnd=n=>Math.round(n), rectRound=a=>a.map(rnd),key=(x,z)=>rnd(x)+','+rnd(z),cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(pts){
 const points=Array.from(new Map(pts.map(a=>[key(...a),a])).values()).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 if(points.length<3)return [];
 const half=ps=>{const q=[];for(const p of ps){while(q.length>=2&&cross(q.at(-2),q.at(-1),p)<=.01)q.pop();q.push(p)}q.pop();return q};
 const poly=[...half(points),...half(points.slice().reverse())];
 // Remove least significant corners only (with a metric error budget); preserve distinct floor shapes.
 while(poly.length>5){let j=0,err=Infinity;for(let i=0;i<poly.length;i++){const a=poly[(i+poly.length-1)%poly.length],b=poly[i],c=poly[(i+1)%poly.length],e=Math.abs(cross(a,b,c))/(Math.hypot(c[0]-a[0],c[1]-a[1])||1);if(e<err){j=i;err=e}}
 if(err>1.5&&poly.length<=8)break;poly.splice(j,1)}
 return poly.flat().map(n=>rnd(n*2)); // integer half-metres in unscaled local model space
}
const models=[],builds=new Map(),images=[],allIds={},atlasRows=16;
for(const p of ['p2','p3']){
 const m=json(p+'/manifest.json'),raw=read(p+'/core.bin'),chunks=m.chunks.core,ids={};
 for(const meta of m.models){
  if(!m.plots.some(b=>b.key===meta.key))continue;
  const id=meta.key,ch=chunks.find(q=>q.id===id+'f')||chunks.find(q=>q.id===id);
  if(!ch)continue;
  const vertices=new Uint8Array(ch.n*ch.stride*4),index=new Uint8Array(ch.ic*4);
  decoder.decodeVertexBuffer(vertices,ch.n,ch.stride*4,raw.subarray(ch.off,ch.off+ch.v));decoder.decodeIndexBuffer(index,ch.ic,4,raw.subarray(ch.off+ch.v,ch.off+ch.v+ch.i));
  const vs=new Float32Array(vertices.buffer),ix=new Uint32Array(index.buffer),st=ch.stride;
  let lo=Infinity,hi=-Infinity;for(let i=1;i<vs.length;i+=st){lo=Math.min(lo,vs[i]);hi=Math.max(hi,vs[i])}
  const bands=[];
  for(const [low,high,at] of [[0,.79,.24],[.79,.95,.83],[.95,1,.962]]){
   const h=lo+(hi-lo)*at,pts=[];
   for(let k=0;k<ix.length;k+=3)for(let j=0;j<3;j++){
    const a=ix[k+j]*st,b=ix[k+(j+1)%3]*st,y=vs[a+1],v=vs[b+1];
    if((y<=h&&v>h)||(y>h&&v<=h)){const t=(h-y)/(v-y);pts.push([vs[a]+(vs[b]-vs[a])*t,vs[a+2]+(vs[b+2]-vs[a+2])*t])}
   }
   const poly=hull(pts);if(poly.length>=6)bands.push([rnd(2*(lo+(hi-lo)*low)),rnd(2*(lo+(hi-lo)*high)),poly]);
  }
  if(!bands.length)continue;
  ids[id]=allIds[id]=models.length;models.push(bands);images.push([p,id]);
 }
 for(const q of m.plots){if(allIds[q.key]===undefined)continue;
  builds.set(key(q.x,q.z),[rnd(q.x),rnd(q.z),rnd(q.w),rnd(q.d),rnd(q.y),allIds[q.key],rnd(q.s*1000),q.turn||0])}
}
const blocks=json('v6/district/plan.json'),trees=new Map();
for(const c of blocks){
 for(const [type,x,z] of c.items||[])if(/^(tree|palm)/.test(type))trees.set(key(x,z),[rnd(x),rnd(z),type.startsWith('palm')?1:0]);
 for(const b of c.blocks||[])if(!builds.has(key(b.x,b.z)))builds.set(key(b.x,b.z),[rnd(b.x),rnd(b.z),rnd(b.w),rnd(b.d),rnd(b.h),-1,b.family||0,0])
}
for(const [x,z,w,d,h,p,style]of chart.towers)if(!builds.has(key(x,z)))builds.set(key(x,z),[rnd(x),rnd(z),rnd(w),rnd(d),rnd(h),-1,style||0,0]);
const stylePatch=new Map(),decoded=new Map();
// Landmark far-LOD source is different from the survey library: map the hand-authored district
// GLBs into world metres, take actual horizontal contour sections and their source material colour.
// Never insert an older proxy at a plot already occupied by a survey model.
function districtMesh(c){
 if(decoded.has(c.id))return decoded.get(c.id);
 const bytes=read('v6/district/'+c.id+'-3.glb'),len=bytes.readUInt32LE(12),g=JSON.parse(bytes.subarray(20,20+len)),bin=bytes.subarray(28+len),views=[];
 function view(id){if(views[id])return views[id];const src=g.bufferViews[id],e=src.extensions.EXT_meshopt_compression,b=new Uint8Array(e.count*e.byteStride);
  decoder.decodeGltfBuffer(b,e.count,e.byteStride,bin.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter||'NONE');return views[id]=new DataView(b.buffer)}
 const tris=[];for(const node of g.nodes){if(node.mesh==null)continue;const axis=node.scale||[1,1,1],t=node.translation||[0,0,0];
  for(const p of g.meshes[node.mesh].primitives){const a=g.accessors[p.attributes.POSITION],ix=g.accessors[p.indices],va=view(a.bufferView),vi=view(ix.bufferView),xs=g.bufferViews[a.bufferView].byteStride||6,sz=ix.componentType===5125?4:2,ixv=i=>sz===2?vi.getUint16((ix.byteOffset||0)+i*2,true):vi.getUint32((ix.byteOffset||0)+i*4,true);
   const vs=Array.from({length:a.count},(_,i)=>[0,1,2].map(k=>[c.x,.75,c.z][k]+t[k]+axis[k]*Math.max(-1,va.getInt16((a.byteOffset||0)+i*xs+2*k,true)/32767)));
   const mat=g.materials[p.material],col=(mat.pbrMetallicRoughness?.baseColorFactor||[.5,.5,.5]).slice(0,3).map(v=>Math.round(255*Math.pow(v,1/2.2)));
   for(let i=0;i<ix.count;i+=3)tris.push([vs[ixv(i)],vs[ixv(i+1)],vs[ixv(i+2)],col]);
  }}
 decoded.set(c.id,tris);return tris;
}
for(const c of blocks)for(const q of c.blocks||[]){
 const a=builds.get(key(q.x,q.z));if(!a||a[5]!==-1||a[1]<-500||a[1]>750)continue;
 const all=districtMesh(c),tri=all.filter(t=>t.slice(0,3).every(v=>Math.abs(v[0]-q.x)<=q.w*.60+2&&Math.abs(v[2]-q.z)<=q.d*.60+2&&v[1]>=-1));if(tri.length<12)continue;
 const top=Math.max(...tri.map(t=>Math.max(t[0][1],t[1][1],t[2][1])))-.75;
 if(top<=3)continue;
 const shape=[],colors=[];
 for(const [lo,hi,anchor] of [[0,.19,.11],[.19,.70,.43],[.70,.90,.76],[.90,1,.94]]){
  const y=.75+top*anchor,pts=[],weight=[0,0,0,0];
  for(const qtri of tri)for(let j=0;j<3;j++){const v=qtri[j],u=qtri[(j+1)%3];if((v[1]<=y&&u[1]>y)||(v[1]>y&&u[1]<=y)){const t=(y-v[1])/(u[1]-v[1]);pts.push([v[0]+t*(u[0]-v[0])-q.x,v[2]+t*(u[2]-v[2])-q.z]);const importance=Math.max(.05,Math.hypot(u[0]-v[0],u[2]-v[2]));weight[3]+=importance;for(let k=0;k<3;k++)weight[k]+=qtri[3][k]*importance}}
  const poly=hull(pts);if(poly.length>=6){shape.push([rnd(2*lo*top),rnd(2*hi*top),poly]);colors.push(weight.slice(0,3).map(v=>Math.round(v/weight[3])))}
 }
 if(!shape.length)continue;
 const id=models.length;models.push(shape);images.push(null);stylePatch.set(id,colors);a[4]=0;a[5]=id;a[6]=1000;
}

// Actual measured model planes as a small packed Int16 geometry catalog. This compact base64 text
// travels in the module's HTTP cache, with no runtime decompression or source-city downloads.
const flat=[],rows=arr=>{flat.push(arr.length);for(const r of arr)flat.push(r.length,...r)};
rows(chart.shores.map(a=>a.flat().map(rnd)));rows(chart.roads.map(r=>[rnd(r[1]),...r[2].flat().map(rnd)]));rows(chart.parks.map(rectRound));rows(chart.decks.map(rectRound));rows([...builds.values()]);rows([...trees.values()]);flat.push(models.length);for(const m of models)rows(m.map(([a,b,r])=>[a,b,...r]));
const bytes=Buffer.alloc(flat.length*2);flat.forEach((v,i)=>bytes.writeInt16LE(v,i*2));
fs.writeFileSync(path('light/arrival-geometry13.mjs'),"// Generated by tests/bake-arrival13.mjs. Game-scale Hong Kong geometry; Open3Dhk data: Hong Kong SAR Government / Lands Department.\nexport default '"+bytes.toString('base64')+"';\n");
const size=24,atlas=createCanvas(atlasRows*size,Math.ceil(images.length/atlasRows)*size),g=atlas.getContext('2d');
for(let i=0;i<images.length;i++){if(!images[i]){let colors=stylePatch.get(i),x=i%atlasRows*size,y=(i/atlasRows|0)*size;for(let j=0;j<size;j++){let color=colors[Math.min(colors.length-1,(1-j/size)*colors.length|0)];g.fillStyle='rgb('+color.map(v=>Math.round(v*(j%4===0?.72:.98))).join(',')+')';g.fillRect(x,y+j,size,1)}continue}const [p,id]=images[i];const im=await loadImage(read(p+'/fallback/'+id+'.webp'));g.drawImage(im,im.width*.12,im.height*.18,im.width*.64,im.height*.62,i%atlasRows*size,(i/atlasRows|0)*size,size,size)}
fs.writeFileSync(path('light/arrival-surfaces13.webp'),atlas.toBuffer('image/webp',55));
console.log({buildings:builds.size,hulls:models.length,roads:chart.roads.length,parks:chart.parks.length,trees:trees.size,bytes:bytes.length,atlas:fs.statSync(path('light/arrival-surfaces13.webp')).size});
