// Run from game/ with Node 22+, using the matching engine bundle.
import fs from 'node:fs'
import {strict as assert} from 'node:assert'
import {T} from './engine.mjs'
import {bridge74,landmarks74} from '../game/v7/landmarks74.js'
const nodes=new Map(),rows=landmarks74(T,nodes)
const zones=JSON.parse(fs.readFileSync('v7/index.json'))
const plots=['p2','p3'].flatMap(p=>JSON.parse(fs.readFileSync(p+'/manifest.json')).plots)
const game=fs.readFileSync('light/game.js','utf8')
const places=[...game.matchAll(/const d=(\{"poly":.*?\}), segs=\[\]/g)].map(m=>JSON.parse(m[1]))
const sites=JSON.parse(game.match(/const sites=(\[\{"id":37,.*?\]),byId=/)[1])
const keys={heritage:5,musea:7,taikwun:29,shuntak:18,market:19,times:34}
const ids={station:39,pacific:45,tower:51}
const kinds={icc:11,plus:12,palace:13,express:14,coliseum:15,hopewell:16,ifc:1,plaza:5,convention:6}
let total=0,bytes=0
const report=[]
function check(g){
 const {position,normal,uv,uv1,color}=g.attributes
 for(const attr of [position,normal,uv,uv1,color]){
  assert.equal(attr.count,position.count)
  assert(attr.array.every(Number.isFinite)); bytes+=attr.array.byteLength
 }
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone()
 const index=g.index.array;bytes+=index.byteLength
 for(let i=0;i<index.length;i+=3){
  a.fromBufferAttribute(position,index[i]);b.fromBufferAttribute(position,index[i+1]);c.fromBufferAttribute(position,index[i+2])
  n.fromBufferAttribute(normal,index[i]);assert(Math.abs(n.length()-1)<1e-5)
  b.sub(a).cross(c.sub(a));assert(b.length()>1e-8)
  assert(b.normalize().dot(n)>.995)
 }
 total+=index.length/3
 g.computeBoundingBox()
 return index.length/3
}
for(const [zone,items]of Object.entries(rows)){
 const [x0,z0,x1,z1]=zones.find(a=>a.id===zone).extent
 for(const [id,x,y,z,theta,s,sign,sx] of items){
  const key=id.split('_')[1]
  assert(x>=x0&&x<=x1&&z>=z0&&z<=z1)
  assert.equal(s*sx,1);assert.equal(sign,0)
  const g=nodes.get(id).geometry
  const tri=check(g)
  let ref
  if(key in kinds)ref=plots.find(p=>p.kind===kinds[key])
  else if(key in ids){ref=sites.find(p=>p.id===ids[key]);assert.equal(theta,ref.q*Math.PI/2)}
  else if(key in keys){
   const k=keys[key],a=places[k<18?0:1].places[k];ref={x:a[0],z:a[1]}
  }else if(key==='bauhinia'){
   const [u,v]=places[1].shifts[31];ref={x:164+u+24.5,z:-271+v+5.2-420}
   assert(game.includes('bauhiniaPlaza.position.set(24.5, 1.84, 5.2)'))
  }
  assert.equal(ref.x,x);assert.equal(ref.z,z);assert.equal(y,key==='bauhinia'?1.84:.75)
  const bounds=g.boundingBox
  assert(bounds.min.y+y>2.4||(key==='taikwun'&&bounds.max.z<22))
  report.push([zone,key,x,y,z,theta,tri,...[bounds.min.y+y,bounds.max.y+y].map(n=>n.toFixed(3))])
 }
}
assert.equal(nodes.size,19);assert.equal(report.length,19)
console.log('zone,key,x,y,z,theta,triangles,minY,maxY')
for(const r of report)console.log(r.join(','))
console.error({total,bytes})
const root=new T.Group()
bridge74(T,root,.75,plots)
assert.equal(root.children.length,2)
for(const mesh of root.children){
 const p=plots.find(a=>a.x===mesh.position.x&&a.z===mesh.position.z)
 const lo=p.kind===11?11.61:19.56
 const tri=check(mesh.geometry)
 const {min,max}=mesh.geometry.boundingBox
 assert(min.y<=lo&&min.y>=lo-.2&&max.y>=p.y)
 console.error(p.label,{tri,lo,hi:p.y,span:p.y-lo})
}
