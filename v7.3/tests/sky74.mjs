import fs from "node:fs";
assert(!/Float48Array/.test(fs.readFileSync("light/game.js","utf8")));
import assert from 'node:assert/strict';
import {T} from './engine.mjs';
import {advance74,sun74,illumination74,createSky74,dome74,weatherSurface74} from '../game/light/atmosphere.js';
import {cascades74,grade74} from '../game/light/render74.js';
const sun=new T.Vector3(),eye=new T.Vector3(0,1,0);
let worst=0;
for(const c of [.22,.62,.74,.82,.94,.98]){
 let prev;
 for(let i=0;i<=1440;i++){
  sun74(i,sun);
  assert(Math.abs(sun.length()-1)<1e-6);
  const light=illumination74(sun,c);
  for(const n of Object.values(light))assert(n>=0&&n<=1);
  if(prev)worst=Math.max(worst,...Object.keys(light).map(k=>Math.abs(prev[k]-light[k])));
  prev=light;
 }
}
assert(worst<.025);
assert(sun74(0,sun).y<-.88&&sun74(720,sun).y>.9);
assert(sun74(360,sun).y>0&&sun.y<.05);
assert(sun74(360,sun).x>.99&&sun74(1080,sun).x<-.99);
assert(advance74(1438,3,.05)>1438&&advance74(600,1065,.016)<625);
let cur=600;for(let i=0;i<300;i++)cur=advance74(cur,1065,.016);assert.equal(cur,1065);
const g=Object.fromEntries(['uDaylight','uSunsetGlow','uCloudCover','uLightning'].map(k=>[k,{value:0}]));
const original={},feedback=[],passes=[];let active=original,source;
const r={extensions:{has:()=>true},domElement:{addEventListener(){}},getRenderTarget:()=>active,setRenderTarget:t=>{active=t},
 render(scene){
  const m=scene.children[0].material,u=m.uniforms;source=m.fragmentShader;
  assert(active.texture!==u.history74.value);
  passes.push([u.samples74.value,u.retained74.value]);
 }};
g.uCloudCover.value=.22;
const sky=createSky74(T,r,g,new T.Texture(),false);
sky.climate(600,.016,'clear');sky.render(eye,'high');sky.render(eye,'high');
sky.climate(840,.016,'clear');sky.render(eye,'ultra');
assert.equal(passes[1][1],.78);assert.equal(passes[2][1],0);
g.uCloudCover.value=.98;sky.climate(900,10,'typhoon');sky.render(eye,'medium');assert(sky.wave.value>1.9);
const lite=createSky74(T,r,g,new T.Texture(),true);lite.climate(0,.016,'typhoon');
for(let i=0;i<4;i++)lite.render(eye,'ultra');
assert.deepEqual(passes.map(x=>x[0]),[7,7,10,4,1,1]);assert.equal(active,original);
cascades74(T);assert(T.ShaderChunk.lights_fragment_begin.includes('soft74'));
const data=grade74(T).image.data;for(let i=4;i<data.length;i++)if(i%1024>=4)assert(data[i]>=data[i-4]);
const sh={uniforms:{},fragmentShader:`in vec3 vViewPosition;struct Light{vec3 directDiffuse;vec3 directSpecular;};
void main(){Light reflectedLight=Light(vec3(.2),vec3(.5));vec3 normal=vec3(0.,1.,0.),outgoingLight=vec3(.2);
#include <opaque_fragment>
}`};
weatherSurface74(sh,'1.');
const glass=sh.fragmentShader.replace('#include <opaque_fragment>','frag=vec4(outgoingLight,1.);');
console.error('6 x 1441 solar samples, max minute delta',worst,'passes [steps, retained]',JSON.stringify(passes),'wind/wave, history, cut, LUT OK');
if(process.argv.includes('--glsl'))console.log(JSON.stringify({source,dome:dome74,glass}));

// Track temporal changes independently from the frame cadence or camera.
const {reflectionClimate74}=await import('../game/light/atmosphere.js');
const mirror=reflectionClimate74(sky.sun.value,g);
g.uCloudCover.value=.22;
sky.climate(600,.016,'clear');
assert(mirror.changed());mirror.captured();assert(!mirror.changed());
sky.climate(601,.016,'clear');assert(!mirror.changed());
sky.climate(615,.016,'clear');assert(mirror.changed());mirror.captured();
for(const [name,delta] of [['uCloudCover',.061],['uSunsetGlow',.07],['uLightning',.22],['uDaylight',-.078]]){
 assert(!mirror.changed());g[name].value+=delta;assert(mirror.changed());mirror.captured();
 g[name].value-=delta;assert(mirror.changed());mirror.captured();
}
g.uLightning.value=0;
let peak=0,flip=0,turns=0;
const old=new T.Vector3(),scaled=new T.Vector3();
for(const c of [.22,.62,.74,.82,.94,.98]){
 g.uCloudCover.value=c;
 let moon=null;
 for(let i=0;i<=14400;i++){
  const state=sky.climate(i*.1,0,'clear');
  const power=state.strength*(.32+.68*state.dim);
  assert(power>=0&&power<=1);
  scaled.copy(state.key).multiplyScalar(power);
  if(i)peak=Math.max(peak,scaled.distanceTo(old));
  if(i&&moon!==state.lunar){turns++;flip=Math.max(flip,scaled.distanceTo(old))}
  old.copy(scaled);moon=state.lunar;
 }
}
assert.equal(turns,12);assert(peak<.011);assert(flip<.0002);
console.error('Mirror clock/cloud/dusk/flash and 6 x 14401 power samples: turns',turns,'max step',peak,'at horizon',flip);
