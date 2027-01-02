// Run from v7.3/game. Dump actual production shader + per-case climate, no texture downloads.
import fs from 'node:fs';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import assert from 'node:assert/strict';
const {THREE:T}=Function(fs.readFileSync('assets/engine.js','utf8')+';return HKLIB')();
const {createSky74,dome74,skyRead74}=await import(pathToFileURL(resolve(process.argv[2]||'light/atmosphere.js')));
const tone=T.ShaderChunk.tonemapping_pars_fragment;
const aces=tone.slice(tone.indexOf('vec3 RRTAndODTFit'),tone.indexOf('const mat3 LINEAR_REC2020'));
const names=['uDaylight','uCloudCover','uSunsetGlow','uLightning'];
const g=Object.fromEntries(names.map(k=>[k,{value:0}]));
const eye=new T.Vector3(-33,2.4,54);
const cases=[];
let fs74;const r={extensions:{has:()=>true},domElement:{addEventListener(){}},getRenderTarget:()=>null,setRenderTarget(){},
 render(world){const {uniforms:u,fragmentShader}=world.children[0].material;fs74=fragmentShader;
 const row={};for(const [name,{value:v}] of Object.entries(u))if(typeof v==='number')row[name]=v;else if(v?.toArray)row[name]=v.toArray();
 Object.assign(row,Object.fromEntries(names.map(k=>[k,g[k].value])));cases.push(row);
 }};
for(const [time,c] of [[340,.22],[720,.22],[1065,.22],[1097,.22],[1097,.62],[1113,.22],[1140,.22],[1320,.22],[1097,.94]]){
 for(const [lite,q] of [[false,'high'],[true,'low']]){
  const sky=createSky74(T,r,g,new T.Texture(),lite);g.uCloudCover.value=c;sky.climate(time,0,c>.9?'rain':'clear');sky.render(eye,q);
  Object.assign(cases.at(-1),{minutes:time,quality:q,exposure:time===1065?.92:.95});
 }
}
// Scan entire clock with sub-minute increments to catch palette discontinuities.
for(const c of [.22,.62,.94]){
 const sky=createSky74(T,r,g,new T.Texture(),false);g.uCloudCover.value=c;let prev,maxDelta=0;
 for(let t=0;t<=1440;t+=.25){sky.climate(t,0,'clear');const a=sky.horizon.toArray();if(prev)maxDelta=Math.max(maxDelta,...a.map((x,i)=>Math.abs(x-prev[i])));prev=a}
 assert(maxDelta<.012, 'abrupt atmospheric fog '+maxDelta);
}
const game=fs.readFileSync('light/game.js','utf8');
const water=game.match(/vec3 harbourSky\(vec3 dir,float lod\)\{[^}]+\}/)[0];
const street=game.slice(game.indexOf('uniform sampler2D hkLaneN,hkLaneD;'),game.indexOf('float hkViewF('));
assert(water.includes('sky74(dir)')&&street.includes('sky74(ray)')&&game.includes('vec3 sky30=sky74(R30);'));
assert(dome74.includes('c=sky74(dir);'));
console.log(JSON.stringify({source:fs74,dome:dome74,water,street,skyRead74,aces,cases}));
