// Run on an integrated build, or with .txt fragments beside this test for preflight.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]||'../victoria-harbour/v7.3/game');
const output=path.resolve(process.argv[3]||'v7/extra74');
const read=f=>fs.readFileSync(path.join(root,'v7',f),'utf8');
let js=read('joinery.js');
for(const [name,file] of [['lane74','joinery-extra.txt'],['grate74','street-extra.txt']]){
 if(!js.includes("'"+name+"'")){
  const anchor='for(const [name,spans]of Object.entries(civic)){';
  assert(js.includes(anchor));
  js=js.replace(anchor,fs.readFileSync(new URL(file,import.meta.url),'utf8')+'\n '+anchor);
 }
}
const {joinery}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
class Geometry{
 attributes={};
 setAttribute(k,v){this.attributes[k]=v}
 setIndex(v){this.index=v}
 computeBoundingSphere(){}
}
class Attribute{constructor(v,d){this.values=v;this.count=v.length/d}}
const nodes=new Map();
joinery({BufferGeometry:Geometry,Matrix4:class{},Float32BufferAttribute:Attribute,Color:class{toArray(){return [1,1,1]}}},nodes,{});
const names=new Map(),addresses=new Set();
for(const {id} of JSON.parse(read('index.json'))){
 const base=JSON.parse(read(id+'.json'));
 for(const [name,x,y,z,a,s,n,t] of JSON.parse(fs.readFileSync(path.join(output,id+'.json')))){
  const key=[name,x,y,z].join('/');
  assert(!addresses.has(key)); addresses.add(key);
  assert(nodes.has(name)&&[x,y,z,a,s,n,t].every(Number.isFinite));
  const source={grate74:'gully',coping74:'stoneBank',soffit74:'gallerySpan'}[name];
  if(source)assert(base.some(([k,u,h,v,b,r,sign,w])=>k===source&&x===u&&y===h&&z===v&&a===b&&s===r&&n===sign&&w===t));
  names.set(name,(names.get(name)||0)+1);
 }
}
for(const [name,n] of names){
 const {attributes:m,index}=nodes.get(name).geometry;
 assert(index.length%3===0&&index.every(i=>i>=0&&i<m.position.count));
 for(const a of Object.values(m))assert(a.count===m.position.count&&a.values.every(Number.isFinite));
 console.log(name,n,'instances',index.length/3,'triangles each');
}
assert.equal(names.get('lane74'),74);
assert.equal(names.get('roofVent74')+names.get('beacon74'),121);
