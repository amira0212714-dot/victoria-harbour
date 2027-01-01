import assert from 'node:assert/strict';
import fs from 'node:fs';
import {T} from './engine.mjs';
const src=fs.readFileSync('light/game.js','utf8');
const collect=Function('THREE',src.slice(src.indexOf('function preloadTextures74('),src.indexOf('async function preload(report)'))+';return preloadTextures74')(T);
const scene=new T.Scene(),eye=new T.PerspectiveCamera(60,1,.1,100);
const make=()=>new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
const geometry=new T.BoxGeometry(1,1,1);
const items=[];
for(let i=0;i<6;i++){
 const t=make(),m=new T.MeshStandardMaterial({map:t}),o=new T.Mesh(geometry,m);
 scene.add(o);o.position.z=-4;items.push({m,o,t});
}
items[1].o.position.z=10;
items[2].m.visible=false;
items[3].o.visible=false;
items[4].o.layers.set(1);
items[5].o.count=0;
const extra=make(),rt=new T.WebGLRenderTarget(8,8);
items[0].o.material=[items[0].m,new T.ShaderMaterial({uniforms:{
 other:{value:extra},duplicate:{value:items[0].t},depth:{value:new T.DepthTexture(1,1)},
 target:{value:rt.texture}
}})];
scene.updateMatrixWorld();
const all=()=>new Set(collect(scene,eye,false));
assert.deepEqual(all(),new Set([...items.map(i=>i.t),extra]));
assert.deepEqual(collect(scene,eye,true),[items[0].t,extra]);
eye.rotation.y=Math.PI;
assert.deepEqual(collect(scene,eye,true),[items[1].t]);
assert.deepEqual(all(),new Set([...items.map(i=>i.t),extra]));
console.log('Pre-upload selection OK: hardware 7, software front 2, reverse 1, no disposals');
