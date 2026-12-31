import {T} from '../engine.mjs'
import {unplaced74} from './unplaced74.js'
import {strict as assert} from 'node:assert'
const nodes=new Map()
unplaced74(T,nodes)
assert.equal(nodes.size,3)
for(const [id,{geometry:g}] of nodes){
 const {position:p,normal:n}=g.attributes;
 for(const a of Object.values(g.attributes))assert(a.count===p.count&&a.array.every(Number.isFinite))
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),v=a.clone()
 const ix=g.index.array
 for(let i=0;i<ix.length;i+=3){
  a.fromBufferAttribute(p,ix[i]);b.fromBufferAttribute(p,ix[i+1]);c.fromBufferAttribute(p,ix[i+2]);v.fromBufferAttribute(n,ix[i])
  assert(b.sub(a).cross(c.sub(a)).normalize().dot(v)>.98)
 }
 g.computeBoundingBox();console.log(id,ix.length/3,g.boundingBox.getSize(a).toArray().map(x=>+x.toFixed(2)))
}
