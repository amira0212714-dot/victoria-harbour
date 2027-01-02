import assert from 'node:assert/strict';
import fs from 'node:fs';
import {T} from './engine.mjs';
import {shoreShader14} from '../game/light/map-view.mjs';
import {opticsFS} from '../game/light/optics.js';
import {cascades74,frameBudget74,bounce74,maskBloom74,lut74} from '../game/light/render74.js';
import {weatherSurface74,createSky74,skyRead74,cloudField74} from '../game/light/atmosphere.js';
const source=fs.readFileSync('light/game.js','utf8'),shader={};
const between=(start,end,str=source)=>{
 const i=str.indexOf(start),j=str.indexOf(end,i+start.length);
 assert(i>=0&&j>i,start);
 return str.slice(i+start.length,j);
};
for(const mobile of [false,true]){
 const q=frameBudget74(mobile);
 assert.equal(q.level,0);
 const changes=[];
 for(let i=0;i<620;i++)if(q.add(.052))changes.push([q.level,q.volume,q.mirrorDelay,q.range,q.scale]);
 assert.deepEqual(changes,[[1,false,0,104,1],[2,false,2,104,1],[3,false,2,79,1],[4,false,2,79,.88]]);
 for(let i=0;i<6200;i++)q.add(.012);
 assert.equal(q.level,0);
}
console.error('Ordered adaptation and recovery passed for 30/60 targets (synthetic timing)');
const header=`#define gl_FragColor frag
#define textureCube texture
#define texture2DLodEXT textureLod
#define textureCubeLodEXT textureLod
#define texture2DGradEXT textureGrad
uniform bool isOrthographic;
vec4 linearToOutputTexel(vec4 v){return v;}
`;
const common=between('const GLSL_DEPTH_RECONSTRUCT_COMMON = /* glsl */`','`');
shader.indirect=header+between('fragmentShader: /* glsl */`','`',source.slice(source.indexOf('const NextGenGtaoSsrCompositeShader'))).replace('${GLSL_DEPTH_RECONSTRUCT_COMMON}',common).replace('${opticsFS}',opticsFS).replace('${bounce74}',bounce74);
const {UnrealBloomPass}=Function(fs.readFileSync('assets/engine.js','utf8')+';return HKLIB')();
const pass=new UnrealBloomPass();
maskBloom74(pass,new T.Texture());
shader.mask=header+pass.materialHighPassFilter.fragmentShader;
shader.grade=header+lut74+'void main(){frag=vec4(grade74(vec3(.2)),1.);}';
cascades74(T);
T.ShaderChunk.opaque_fragment+=between('THREE.ShaderChunk.opaque_fragment+=`','`');
const resolve=s=>s.replace(/#include +<([\w_]+)>/g,(m,id)=>resolve(T.ShaderChunk[id]));
function expand(s,n){
 const counts={NUM_DIR_LIGHTS:n+1,NUM_DIR_LIGHT_SHADOWS:n};
 return resolve(s).replace(/\b(NUM_[A-Z_0-9]+|UNION_CLIPPING_PLANES)\b/g,k=>counts[k]??0)
 .replace(/#pragma unroll_loop_start\s+for\s*\(\s*int i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s*#pragma unroll_loop_end/g,
  (_,from,to,body)=>Array.from({length:to-from},(_,j)=>body.replace(/\[\s*i\s*\]/g,'[ '+(j+Number(from))+' ]').replace(/UNROLLED_LOOP_INDEX/g,j+Number(from))).join(''));
}
const sky=createSky74(T,{extensions:{has:()=>true},domElement:{addEventListener(){}}},{},new T.Texture(),false);
const standard=()=>({uniforms:{},defines:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader});
const wet=standard();
const hook=between('window.__aaaRoadShaderMats.push(mat);','return mat;');
Function('mat','globalUniforms','hkNightStrip','hkRainLayer','roadModeFlag','hkShelter','hkRoofGLSL','weatherSurface74',hook)(wet,{},{},{},1,{},between('const hkRoofGLSL=`','`'),weatherSurface74);
wet.onBeforeCompile(wet);
const dock=standard();
Function('pierWhiteMat','globalUniforms', 'pierWhiteMat.onBeforeCompile='+between('pierWhiteMat.onBeforeCompile=', 'const pierGreenRoofMat'))(dock,{});
dock.onBeforeCompile(dock);
const modes=Function('return '+between('const swellModes38=', 'function swell38'))();
const water=between('fragmentShader: /* glsl */`','`',source.slice(source.indexOf('const waterMat = new THREE.ShaderMaterial')));
const noise=between('const GLSL_COMMON_NOISE = /* glsl */`','`');
const shore=k=>({d:JSON.parse(source.match(new RegExp('const '+k+'=\\(\\(\\)=>\\{\\s*const d=(\\{.*?\\}), segs=','s'))[1])});
shader.harbour=header+expand(Function('DYNAMIC_LIGHT_COUNT','WAKE_NODES','GLSL_COMMON_NOISE','skyRead74','cloudField74','swellModes38','shoreShader14','k3','i4','return `'+water+'`')(4,16,noise,skyRead74,cloudField74,modes,shoreShader14,shore('k3'),shore('i4')),0);
const glass=standard();glass.fragmentShader=skyRead74+glass.fragmentShader;
weatherSurface74(glass,'1.');
for(const n of [0,2,3]){
 const flags=header+'#define OPAQUE\n'+(n?'#define USE_SHADOWMAP\n#define SHADOWMAP_TYPE_PCF\n':'');
 shader['dock'+n]=flags+expand(dock.fragmentShader,n);
 shader['glass'+n]=flags+expand(glass.fragmentShader,n);
 shader['street'+n]=flags+'#define HK_WET_ROAD\n'+expand(wet.fragmentShader,n);
}
console.log(JSON.stringify(shader));
