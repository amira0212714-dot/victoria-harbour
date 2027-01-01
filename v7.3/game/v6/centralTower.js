import {weatherSurface74} from '../light/atmosphere.js';
import {addRoom74} from '../light/interiors.js';
// HK-C3. Scale and alignment from the existing P1 / P2 plots. The skyline is
// independently streamable without fetching close geometry or its textures.
import { MeshoptDecoder } from '../p1/lib/mesh.js';
import { splitDeck, fade, coverage, fetchSet } from './quarter.js';
export const plot=Object.freeze({id:'HK-C3',x:-506.9,y:.75,z:-1297.6});
const files=name=>new URL(name,import.meta.url).href;
const at=(p,c)=>Math.hypot(Math.max(0,Math.abs(p.x-c.x)-c.w*.5),Math.max(0,Math.abs(p.z-c.z)-c.d*.5),Math.max(0,p.y-plot.y-c.h));
const source={...plot,w:33.8,d:33.8,h:235.267};
const names=['Metal009','SurfaceImperfections003','granite_tile_04','granite_tile'];
const lights={Rib:[0xe5f5ff,.025,1.85],Office:[0xc5e0ff,0,.44],Lantern:[0xffdfa9,.14,2.2],Marker:[0xff340f,.28,3.1]};
async function read(file,method='arrayBuffer'){
 const r=await fetch(files(file),{signal:AbortSignal.timeout?.(22000)});
 if(!r.ok)throw Error(file+' '+r.status);
 return r[method]();
}
export function finish(T,params,maps,range,key,far,probes,day){
 const [tex,rgb,metal,rough,bump]=params.get(key);
 const {base,normal,orm}=maps.get((far?'hkFar-':'')+tex);
 const glass=tex==='SurfaceImperfections003';
 const mat=new (key==='Lacquer'||key==='crystal'?T.MeshPhysicalMaterial:T.MeshStandardMaterial)({map:base,normalMap:normal,roughnessMap:orm,aoMap:orm,
   normalScale:new T.Vector2(bump,bump),metalness:metal,roughness:rough,
   color:new T.Color(...rgb),vertexColors:true,envMapIntensity:glass?1.48:1.02});
 mat.name='HK-C3 / '+key;mat.userData.pack31=true;
 if(key==='Garden')mat.side=T.DoubleSide;
 if(['Timepiece','Binding','Quayside','Page','Porcelain','Metal009','Metal027','Metal032'].includes(tex))mat.metalnessMap=orm;
 if(lights[key])mat.emissive.setHex(lights[key][0]);
 fade(mat,range);
 if(key==='crystal'){
  mat.transparent=true;mat.opacity=.137;mat.depthWrite=false;mat.envMapIntensity=1.87;mat.clearcoat=.84;mat.clearcoatRoughness=.104;
 }else if(key==='Lacquer'){
  mat.clearcoat=.36;mat.clearcoatRoughness=.31;mat.anisotropy=.72;mat.envMapIntensity=1.78;
  const prev=mat.onBeforeCompile;mat.customProgramCacheKey=()=>'vh-record-groove';
  mat.onBeforeCompile=(s,r)=>{prev(s,r);
    // Polar tangent in label-centred UV coordinates. Only the specular lobe rotates.
    const base=T.ShaderChunk.lights_physical_fragment.replace('vec2 anisotropyV = anisotropyVector;', 'vec2 az = normalize(vMapUv - vec2(.5)); vec2 anisotropyV = vec2(-az.y, az.x) * length(anisotropyVector);');
    s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',base);
  }
 }else if(glass&&probes&&!far){
   // Retain the measured roughness and normal. Change smoothly from the street
   // probe to the filtered harbour environment as the eye follows the tower up.
   const dither=mat.onBeforeCompile;
   const office74=key==='Office'||key==='Jade',lobby74=key==='Lobby';
   mat.customProgramCacheKey=()=>'hk.c3.glass.74.'+key;
   mat.onBeforeCompile=sh=>{
    dither(sh);Object.assign(sh.uniforms,probes.street,{courtDay:day});
    sh.fragmentShader=probes.glsl+'\nuniform float courtDay;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 eyeC3=normalize(vViewPosition);
      float hC3=cameraPosition.y-(vec4(vViewPosition,0.)*viewMatrix).y;
      vec3 rayC3=inverseTransformDirection(reflect(-eyeC3,normal),viewMatrix);
      vec3 localC3=hkStreetLight(rayC3,material.roughness,courtDay,hC3);
      float edgeC3=hkViewF(dot(eyeC3,normal));
      float fC3=(.19+.48*edgeC3)*(1.-smoothstep(9.,55.,hC3));
      outgoingLight+=fC3*(localC3-.45*reflectedLight.indirectSpecular);
      #include <opaque_fragment>`);
    if(lobby74||office74){
      addRoom74(sh,day,lobby74?'2.':'0.');
      weatherSurface74(sh,lobby74?'.59':'.92');
    }
   };
 }
 return mat;
}
function prepareModel(T,model,params,maps,far,probes,day){
 const range={value:new T.Vector2(0,1)},lamps=[],unused=new Set();
 model.traverse(o=>{
   if(!o.isMesh)return;
   const k=o.material.name;
   if(!o.geometry.attributes.color||!o.geometry.attributes.uv||!params.has(k))throw Error('invalid HK-C3 asset '+k);
   const m=finish(T,params,maps,range,k,far,probes,day);
   if(lights[k])lamps.push([m,...lights[k].slice(1)]);
   o.userData.p1Block=true;o.receiveShadow=true;
   unused.add(o.material);o.material=m;
 });
 unused.forEach(m=>m.dispose());
 model.visible=false;
 let shadow=false;
 return (low,high,day,cast,map=false)=>{
   model.visible=high>low;
   if(!model.visible)return;
   range.value.set(low,high);
   if(!map&&shadow!==cast){
    shadow=cast;
    model.traverse(o=>{if(o.isMesh)o.castShadow=cast});
   }
   for(const [m,min,gain]of lamps)m.emissiveIntensity=min+(1-day)*gain;
 };
}
export function installCentral({T,GLTFLoader,scene,renderer,city,central,deck,mobile,globals,wet,probes}){
 const b=central?.buildings.find(o=>o.key==='boc'&&o.x===plot.x&&o.z===plot.z);
 const west=['b3479515799','b3416316112'].map(key=>city?.buildings.find(q=>q.key===key&&q.c3Sill));
 if(!b||west.some(q=>!q?.c3Sill)||!city?.replaceCourt||!deck||!central?.replaceBOC)return;
 const state=window.__boc06={phase:'idle',cell:plot.id};
 const group=new T.Group();group.name='HK-C3 / Central';group.position.set(plot.x,plot.y,plot.z);
 const views=[[],[]],fileset=['boc','court'],loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 let pending,retry=0,base=false,near=false,last,params;
 async function level(k,i){
   const file=fileset[k]+'-'+i;
   const sc=(await loader.parseAsync(await read('geo/'+file+'.glb'),'')).scene;
   sc.name='HK-C3 / '+file;return {k,i,sc};
 }
 async function build(full){
   state.phase='streaming';
   const indices=full?(base?[0,1,2]:[0,1,2,3]):[3];
   const jobs=indices.flatMap(i=>fileset.map((_,k)=>level(k,i)));
   const [obj,list]=await Promise.all([params||read('boc-surfaces.json','json'),Promise.all(jobs)]);
   params=obj;
   const lookup=new Map(obj.map(([key,...arr])=>[key,arr]));
   const keys=full?[...names,'forest_leaves_02']:names.map(n=>'hkFar-'+n);
   const maps=await fetchSet(T,renderer,mobile,await city.loadK(),keys);
   const actions=list.map(({sc})=>prepareModel(T,sc,lookup,maps,!full,probes,globals.uDaylight));
   let rest,tile;
   if(full){
     // The island parent translates local Z by -420 m.
     const [plaza,outside]=splitDeck(T,deck.geometry,{x:plot.x,z:plot.z+420});
     const {base:map,normal,orm}=maps.get('granite_tile');
     const floor=new T.MeshStandardMaterial({map,normalMap:normal,normalScale:new T.Vector2(.36,.36),aoMap:orm,
       roughnessMap:orm,roughness:.93,metalness:0,color:0xc7cfd2});
     floor.name='HK-C3 / Granite paving';floor.userData.pack31=true;
     tile=new T.Mesh(plaza,wet(floor,false,.017,.108));
     tile.name='HK-C3 / Garden Road paving';tile.receiveShadow=true;
     tile.userData.k3base=tile.userData.p1Block=true;tile.material.polygonOffset=true;
     tile.material.polygonOffsetFactor=tile.material.polygonOffsetUnits=2;
     tile.position.copy(deck.position);tile.quaternion.copy(deck.quaternion);tile.scale.copy(deck.scale);
     rest=outside;
   }
   // Keep all existing plots until replacement geometry and maps have loaded.
   if(!deck.parent)throw Error('HK-C3 ground not attached');
   if(!base){
    city.replaceCourt(west);central.replaceBOC(b);scene.add(group);base=true;
   }
   for(let j=0;j<list.length;j++){
    const {k,i,sc}=list[j];views[k][i]=actions[j];group.add(sc);
   }
   group.updateMatrixWorld(true);
   if(tile){
    const old=deck.geometry;deck.geometry=rest;deck.parent.add(tile);tile.updateMatrixWorld(true);
    window.__harbourGroundSlabs.push(tile);old.dispose();near=true;
   }
   updateLevels(last);
   state.phase=near?'ready':'skyline';delete state.error;
 }
 function updateLevels(pos,map=false){
   const day=Math.max(0,Math.min(1,globals.uDaylight.value));
   for(let k=0;k<2;k++){
    const d=k?Math.min(at(pos,west[0]),at(pos,west[1])):at(pos,source);
    if(!near){views[k][3](0,1,day,false,map);continue}
    const w=coverage(d);
    let lower=0;
    for(let i=0;i<4;i++){
     const upper=lower+w[i];
     views[k][i](lower,upper,day,d<180&&(w[i]>.5||(w[i]===.5&&lower===0)),map);
     lower=upper;
    }
   }
 }
 function update(pos){
   last=pos;
   if(base)updateLevels(pos);
   if(near||pending||performance.now()<retry)return pending;
   const full=at(pos,source)<735;
   if(base&&!full)return;
   pending=build(full).catch(e=>{
    state.phase='fallback';state.error=String(e);retry=performance.now()+30000;console.warn('HK-C3',e);
   }).finally(()=>{pending=null});
   return pending;
 }
 return {update,mapView:pos=>{if(base&&(pos||last))updateLevels(pos||last,!!pos);}};
}
