import {T} from './engine.mjs';
import {createShelter74,cover74} from '../game/light/shelter74.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const scene=new T.Scene(),c=createShelter74(T,scene,false),at=new T.Vector3(),read=path=>JSON.parse(fs.readFileSync(path));
let n=0,spans=0,zones=0;
for(const zone of read('v7/index.json')){
 const items=read('v7/'+zone.id+'.json');zones++;
 for(const [id,x,y,z,a,s,sign,sx] of items){
  if(!cover74(id))continue;
  if(id==='gallerySpan')spans++;
  n++;const o={id,x,y,z,a,s,sx,sign};
  c.set([o]);at.set(x,y,z);c.update(at,1,.02);
  const m=id==='gallerySpan'?0:.5*s,u=x+Math.sin(a)*m,v=z+Math.cos(a)*m;
  assert(c.covered(u,y+1.3*s,v),JSON.stringify(o));
  assert(!c.covered(u,y+8*s,v));assert(!c.covered(x+14,y,z+14));
 }
}
assert.equal(zones,16);assert.equal(spans,359);
for(let j=0;j<12;j++){
 const id='shop73'+j;
 for(const a of [0,.46,1.57,2.1]){
  c.set([{id,x:0,y:.7,z:0,a,s:1,sx:1}]);at.set(0,1.4,0);c.update(at,1,.05);
  const z=j===5?2.05:1.3;
  assert(c.covered(z*Math.sin(a),2,z*Math.cos(a)));
  assert(!c.covered(0,2,-5));
  assert(scene.children.some(l=>l.intensity>0));
  c.update(at,0,.05);assert(scene.children.every(l=>!l.intensity));
 }
}
const v=c.uniforms.roofAtlas74.value.version;c.update(at,0,.1);
assert.equal(v,c.uniforms.roofAtlas74.value.version);
c.set([]);c.update(at,0,.1);assert(!c.covered(0,1,0));
const other=new T.Scene();createShelter74(T,other,true);assert.equal(other.children.length,0);
console.log({zones,n,spans,rotatedShops:48,nightLights:scene.children.length,dayLights:0,lite:other.children.length});
