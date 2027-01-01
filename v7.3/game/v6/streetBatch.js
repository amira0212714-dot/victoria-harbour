// The glTF primitives have different meshopt decode matrices, even on one sign.
// Resolve those transforms once. Preserve linear vertex colour, metric UV, lacquer,
// metal and lamp response in one indexed draw per design.
export function groupFinish(T,lib,source){
 const parts=[],metal=[],P=[],N=[],C=[],A=[],U=[],I=[];
 source.traverse(o=>{
  if(!o.isMesh)return;
  const k=o.material.name;
  (lib.get(k)[0]==='Metal009'||k==='light'?metal:parts).push(o);
 });
 if(metal.length<2)return parts.concat(metal);
 const v=new T.Vector3();
 for(const o of metal){
  const lamp=o.material.name==='light',g=o.geometry,b=g.attributes;
  const [,col,iron,satin]=lib.get(o.material.name);
  const mat=new T.Matrix3().getNormalMatrix(o.matrixWorld),base=P.length/3;
  for(let j=0;j<b.position.count;j++){
   v.fromBufferAttribute(b.position,j).applyMatrix4(o.matrixWorld);P.push(v.x,v.y,v.z);
   v.fromBufferAttribute(b.normal,j).applyNormalMatrix(mat);N.push(v.x,v.y,v.z);
   U.push(b.uv.getX(j),b.uv.getY(j));
   v.fromBufferAttribute(b.color,j);
   C.push(v.x*col[0],v.y*col[1],v.z*col[2]);
   A.push(iron,satin,lamp?1:0);
  }
  for(let j=0;j<(g.index?.count??b.position.count);j++)I.push(base+(g.index?g.index.getX(j):j));
 }
 const g=new T.BufferGeometry();
 for(const [name,a] of Object.entries({position:P,normal:N,uv:U,color:C,enamel6:A}))
  g.setAttribute(name,new T.Float32BufferAttribute(a,name==='uv'?2:3));
 g.setIndex(I);
 parts.push({geometry:g,material:{name:'frame'},matrixWorld:new T.Matrix4(),sharedCoat:true});
 return parts;
}
export function streetFinish(m,part,display,day){
 const combined=!!part.sharedCoat;
 if(display&&part.material.name==='silver'){
  m.transparent=true;m.opacity=.127;m.depthWrite=false;m.roughness=.32;m.envMapIntensity=1.51;
  const glass=m.onBeforeCompile;
  m.customProgramCacheKey=()=>'vh-display-glass';
  m.onBeforeCompile=(s,r)=>{glass(s,r);
   s.uniforms.displayDay74=day;
   s.fragmentShader='uniform float displayDay74;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    float cosDisplay74=clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);
    float edgeDisplay74=pow(1.-cosDisplay74,4.);
    float veil74=.13*displayDay74+.065*smoothstep(7.,53.,length(vViewPosition));
    diffuseColor.a=min(.83,diffuseColor.a+veil74+.48*edgeDisplay74);
    #include <opaque_fragment>`);
  };
  return m;
 }
 if(!combined&&!display)return m;
 if(combined){m.metalness=1;m.roughness=1;m.color.setRGB(1,1,1)}
 const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>key+'-shop-'+combined+'-'+display+'-'+part.material.name;
 m.onBeforeCompile=(s,r)=>{
  previous(s,r);s.uniforms.shopDay6=day;
  s.fragmentShader='uniform float shopDay6;\n'+s.fragmentShader;
  if(combined){
   s.vertexShader='attribute vec3 enamel6; varying vec3 vFinish6;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vFinish6=enamel6;');
   s.fragmentShader='varying vec3 vFinish6;\n'+s.fragmentShader
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor*=vFinish6.y;')
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor*=vFinish6.x;')
    .replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),vFinish6.z);');
  }
  const scan=['Patisserie','Timepiece','Binding','Page','Artwork','Lacquer','Porcelain','skinHide'].includes(part.material.name);
  const stock=scan?'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.898,.799)*mix(.415,.092,shopDay6);':display?'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.88,.74)*mix(.742,.292,shopDay6);':'';
  const lamp=combined?'totalEmissiveRadiance+=vColor.rgb*vFinish6.z*mix(2.21,.18,shopDay6);':'';
  s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+stock+lamp);
 };
 return m;
}

// One transparent instanced pass on the horizontal district pavement only. Coordinates
// come from the GLB footprints in metres, not screen-space darkening or shadow maps.
export function sidewalkLight(T,by,day){
 const rows=[],tones=[];
 const shapes={vitrine:[2.57,3.46,1],bistro:[1.54,1.54,2],menuBoard:[.73,.55,3],potted:[.87,.87,0],bench:[1.58,.91,3],bar:[.43,.43,0],phone:[1.03,.93,3],bin:[.65,.65,0],news:[2.29,1.43,3],lamp:[.51,.51,0],hydrant:[.45,.45,0],guideboard:[1.8,.66,3]};
 for(const [k,list] of by){
  const form=shapes[k.slice(0,-1)];if(!form)continue;
  const [u,v,mode]=form,id=Number(k.slice(-1));
  for(const o of list){
   if(Math.abs(o.matrix.elements[13]-.715)>.025)continue;
   const matrix=o.matrix.clone();
   matrix.elements[13]=.721;
   if(mode===1)matrix.multiply(new T.Matrix4().makeTranslation(0,0,1.545));
   matrix.scale(new T.Vector3(u,1,v));
   rows.push({x:o.x,z:o.z,owner:o.owner,matrix});
   tones.push(new T.Color(mode,id,0));
  }
 }
 const geo=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-1,
  uniforms:{dawn:{value:day.value}},
  vertexShader:`
   varying vec2 stamp; varying vec2 type6; varying float strength;
   void main(){
    stamp=position.xz;type6=instanceColor.xy;
    vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
    float d=distance(world.xyz,cameraPosition);
    strength=1.-smoothstep(32.,51.,d);
    gl_Position=projectionMatrix*viewMatrix*world;
   }`,
  fragmentShader:`
   varying vec2 stamp; varying vec2 type6; varying float strength; uniform float dawn;
   float foot(vec2 v){float q=dot(v,v);return .32*(1.-smoothstep(.002,.064,q));}
   void main(){
    vec2 p=stamp; vec2 profile6=floor(type6+vec2(.5));
    float k=dot(p,p),a=.38*(1.-smoothstep(.02,.86,k));
    vec3 tint=vec3(.008,.009,.013);
    if(profile6.x==1.){
     float edge=1.-smoothstep(.563,.895,abs(p.x));
     float base=1.-smoothstep(.121,.293,abs(p.y+.303));
     float dusk=1.-smoothstep(.11,.8,dawn);
     float glow=dusk*(1.-smoothstep(.06,1.,dot(p*vec2(.89,1.05),p*vec2(.89,1.05))))*smoothstep(-.22,.09,p.y);
     vec3 lamp=profile6.y==4.?vec3(.38,.741,.92):vec3(.987,.516,.239);
     a=.48*base*edge+.225*glow;
     tint=mix(tint,lamp,clamp(glow*1.9,0.,1.));
    }else if(profile6.x==2.){
     a=.166*(1.-smoothstep(.027,.89,k))+.403*(1.-smoothstep(.033,.119,k));
     a+=foot(p-vec2(.500,-.065))+foot(p-vec2(-.475,.167));
     if(profile6.y!=1.)a+=foot(p-vec2(-.172,-.474));
    }else if(profile6.x==3.)a=.344*(1.-smoothstep(.236,.977,max(abs(p.x),abs(p.y))));
    gl_FragColor=vec4(tint,strength*a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 mat.uniforms.dawn=day;
 const mesh=new T.InstancedMesh(geo,mat,rows.length);
 mesh.name='V6 / contact and shop spill';mesh.setColorAt(0,tones[0]);mesh.count=0;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
 return {items:rows,tones,list:[{mesh,matrices:rows.map(r=>r.matrix)}],near:0,far:54,pad:3.75,shown:[]};
}
