// Run from v7.3/game. Evaluate the shipped update block on r162 lights,
// then optionally export actual shader programs/parameters for Mesa raster QA.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {T} from './engine.mjs';
import {illumination74,sun74} from '../game/light/atmosphere.js';
import {duskWindow10,shapeLight10,lut74,grade74,probeFalloff10} from '../game/light/render74.js';
const game=fs.readFileSync('light/game.js','utf8');
function cut(a,b){const i=game.indexOf(a),j=game.indexOf(b,i);assert(i>=0&&j>i,a);return game.slice(i,j)}
const rig=cut('ambientNight.intensity = 0.73','waterMat.uniforms.uHarbourLight.');
const update=Function('THREE','clamp','visualMinute74','climate74','globalUniforms','hkGTA','ambientNight','dirSunMoonLight','skySystem74','duskClear10','duskWindow10','shapeLight10',`
 const {day:daylightVal,dusk:sunsetVal,dim:overcastDim}=climate74;
 ${rig}
 return dirSunMoonLight.intensity;
`);
const camera=Function('THREE','clamp','daylightVal','overcastDim','shaded74','hkGTA','dusk10',cut('const exposure74=','renderer.toneMappingExposure+=')+'return exposure74');
const sun=new T.Vector3(),hemi=new T.HemisphereLight(),key=new T.DirectionalLight();
const clamp=T.MathUtils.clamp;
function sample(t,c,modern=true,shade=false,flash=0){
 sun74(t,sun);
 const state=illumination74(sun,c); state.lunar=sun.y<0;state.key=sun.clone().multiplyScalar(state.lunar?-1:1);
 state.strength=T.MathUtils.smoothstep(Math.abs(sun.y),0,.065)*(state.lunar?1-state.day:1);
 const amount={value:0};
 update(T,clamp,t,state,{uCloudCover:{value:c}},{lightningFlash:flash},hemi,key,{sun:{value:sun}},amount,modern?duskWindow10:()=>0,shapeLight10);
 const dusk=amount.value;
 const broad10=modern?(.145+.055*(1.-Math.round(state.day*160)/160))*T.MathUtils.smoothstep(Math.round(state.dusk*160)/160,.13,.74)*(1-T.MathUtils.smoothstep(Math.round(c*40)/40,.40,.80)):0;
 return {t,c,y:sun.y,day:state.day,dusk:state.dusk,clear:dusk,broad10,exp:camera(T,clamp,state.day,state.dim,shade,{lightningFlash:flash},dusk),
  sky:hemi.color.toArray().map(x=>x*hemi.intensity),ground:hemi.groundColor.toArray().map(x=>x*hemi.intensity),
  key:key.color.toArray().map(x=>x*key.intensity),dir:state.key.toArray(),bounce:(.34-.22*state.day)*(1-.48*dusk)};
}
const prior=new Map();let peak=0,maxFlip=0,n=0;
for(const cloud of [.22,.62,.74,.82,.94,.98])for(let tick=0;tick<=14400;tick++){
 const t=tick*.1,a=sample(t,cloud),b=sample(t,cloud,false);
 for(const k of ['exp','sky','ground','key','broad10'])assert([a[k]].flat().every(v=>v>=0&&Number.isFinite(v)));
 if(cloud>=.82||Math.abs(a.y)>.36){for(const k of ['exp','sky','ground','key','bounce','broad10'])assert.deepEqual(a[k],b[k]);}
 if(a.clear>0){assert(a.exp<=b.exp&&a.exp>=b.exp-.03600001);assert(a.sky[1]>0&&a.ground[1]>0);}
 if(tick){const last=prior.get(cloud);for(const k of ['exp','sky','ground','key','bounce'])peak=Math.max(peak,...[a[k]].flat().map((x,i)=>Math.abs(x-[last[k]].flat()[i])));
 if(Math.sign(a.y)!==Math.sign(last.y))maxFlip=Math.max(maxFlip,...a.key,...last.key);}
 prior.set(cloud,a);n++;
}
assert(peak<.040&&maxFlip<.001);
for(const t of [349,720,1070,1098,1115,1380]){const a=sample(t,.22),s=sample(t,.22,true,true),f=sample(t,.22,true,false,.9);assert(s.exp>a.exp&&f.exp<a.exp);}
assert(game.includes('shapeLight10(ambientNight,dirSunMoonLight,solarHeight10,dusk10,hkGTA.lightningFlash)'));
assert(game.includes('gradeClear10:duskClear10')&&game.includes('probeScale10(gl_FragCoord.xy)'));
const data=grade74(T).image.data;
assert.equal(data.length,4096);
for(let r=0;r<4;r++)for(let k=0;k<3;k++)for(let i=1;i<256;i++)assert(data[(r*256+i)*4+k]>=data[(r*256+i-1)*4+k]);
const samples=[349,720,1070,1098,1115,1380].flatMap(t=>[sample(t,.22,false),sample(t,.22)]);
console.error('PASS',n,'rig samples, max light-channel step/0.1 min',peak,'max key energy at sun/moon flip',maxFlip);
if(process.argv.includes('--gpu')){
 const C=T.ShaderChunk;
 const expand=s=>s.replace(/#include +<([\w_]+)>/g,(_,key)=>expand(C[key]));
 const counts={NUM_DIR_LIGHTS:2,NUM_HEMI_LIGHTS:1};
 const fs=expand(T.ShaderLib.standard.fragmentShader).replace(/\b(NUM_[A-Z_0-9]+|UNION_CLIPPING_PLANES)\b/g,k=>counts[k]??0)
  .replace(/#pragma unroll_loop_start\s+for\s*\(\s*int i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s*#pragma unroll_loop_end/g,(_,from,to,body)=>Array.from({length:to-from},(_,j)=>body.replace(/\[\s*i\s*\]/g,'[ '+(j+Number(from))+' ]').replace(/UNROLLED_LOOP_INDEX/g,j+Number(from))).join(''));
 const prefix=`#version 300 es
precision highp float;precision highp int;
#define varying in
#define texture2D texture
#define textureCube texture
#define USE_ENVMAP
#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_MAX_MIP 6.
#define CUBEUV_TEXEL_WIDTH (1./336.)
#define CUBEUV_TEXEL_HEIGHT (1./256.)
#define PHYSICAL
#define USE_CLEARCOAT
#define OPAQUE
#define gl_FragColor outCol
vec4 linearToOutputTexel(vec4 v){return v;}
out vec4 outCol;uniform vec3 cameraPosition;uniform mat4 viewMatrix;uniform bool isOrthographic;
`;
 console.log(JSON.stringify({samples,grade:Array.from(data),probe:probeFalloff10,fs:prefix+fs,output:C.tonemapping_pars_fragment+'\n'+C.colorspace_pars_fragment+'\n'+lut74}));
}
