// Window volumes on existing glass. No per-window mesh, extra light or render target.
const atlases=new WeakMap(),leafCache=new WeakMap();
export function foliage(T,r,k){
 if(!leafCache.has(r))leafCache.set(r,(async()=>{
  async function read(n){
   const res=await fetch(new URL(n,import.meta.url).href,{signal:AbortSignal.timeout?.(23000)});
   if(!res.ok)throw Error(n+' '+res.status);return res.arrayBuffer()
  }
  const [t,coords]=await Promise.all([read('./leaves.ktx2').then(bytes=>k._createTexture(bytes)),read('./crown.bin')]);
  t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=Math.min(8,r.capabilities.getMaxAnisotropy?.()||1);t.needsUpdate=true;
  const uv={};let cursor=0;
  for(const [id,bytes]of Object.entries({palm0:65160,palm1:68200,potted0:26880,potted1:26880,shrub0:26880,shrub1:26880,tree0:110880,tree1:110880})){
   uv[id]=new T.Uint16BufferAttribute(new Uint16Array(coords,cursor,bytes/2),2,true);cursor+=bytes
  }
  if(cursor!==coords.byteLength)throw Error('Incompatible leaf UV set');
  return {t,uv}
 })().catch(e=>{leafCache.delete(r);console.warn('Leaf fallback',e);return null}));
 return leafCache.get(r)
}
export function rooms(T,r,k){
 if(!atlases.has(r))atlases.set(r,(async()=>{
  const res=await fetch(new URL('./rooms.ktx2',import.meta.url).href,{signal:AbortSignal.timeout?.(23000)});
  if(!res.ok)throw Error('Room atlas '+res.status);
  const t=await k._createTexture(await res.arrayBuffer());
  t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=Math.min(8,r.capabilities.getMaxAnisotropy?.()||1);
  t.needsUpdate=true;return t
 })().catch(e=>{atlases.delete(r);console.warn('Room reflections only',e);return null}));
 return atlases.get(r)
}
function extend(m,id,fn){
 const old=m.onBeforeCompile,tag=m.customProgramCacheKey();
 m.customProgramCacheKey=()=>tag+'-harbour-'+id;
 m.onBeforeCompile=(s,r)=>{old(s,r);fn(s)}
}
export function bindWindows(o,atlas,day){
 const m=o.material,lit=o.userData.window7;
 if(lit===undefined||m.userData.roomWindow)return;
 m.userData.roomWindow=true;
 extend(m,'box7'+lit,sh=>{
  sh.uniforms.roomDay7=day;sh.uniforms.roomSet7={value:atlas};
  sh.vertexShader='attribute vec4 aperture7; varying vec4 vPane7;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vPane7=aperture7;');
  sh.fragmentShader='uniform sampler2D roomSet7; uniform float roomDay7; varying vec4 vPane7;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
   if(vPane7.z>.001){
    float tile7=floor(vPane7.z*255.+.5)-1.;
    vec3 eye7=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    vec3 n7=inverseTransformDirection(normalize(vNormal),viewMatrix);
    float facing7=max(.08,dot(eye7,n7));
    vec2 uv7=clamp(vPane7.xy,0.,1.);
    // Trace through the opening to a wall or ceiling. Reproject the hit
    // into a finite-distance Cycles capture (camera 2.2 m, wall 4 m).
    vec2 p7=uv7-.5;
    vec2 ray7=-vec2(dot(cross(vec3(0.,1.,0.),n7),eye7),eye7.y)*vec2(.26,.144)/max(facing7,.34);
    vec2 sides7=(.5-sign(ray7)*p7)/max(abs(ray7),vec2(.0001));
    float hit7=min(1.,min(sides7.x,sides7.y));
    // Furnishings sit in front of the back wall. Blend their shallower
    // depth into the full box near the edges and allow for the lower spandrel.
    float focus7=mix(.28,.44,smoothstep(.29,.5,abs(p7.x)));
    vec2 st7=.5+(p7+hit7*ray7)/(1.+hit7*focus7*1.81818);
    st7.y-=.076*hit7;
    if(tile7>15.5){st7.x=1.-st7.x;tile7-=16.;}
    vec2 cell7=vec2(mod(tile7,4.),floor(tile7*.25));
    float dist7=length(vViewPosition);
    float guard7=clamp(.004+dist7*.00091,.006,.115);
    vec2 at7=(cell7+clamp(vec2(st7.x,1.-st7.y),guard7,1.-guard7))*.25;
    vec3 room7=textureLod(roomSet7,at7,clamp(log2(max(.001,dist7)*.167),0.,5.5)).rgb;
    float d7=clamp(roomDay7,0.,1.);
    float rim7=smoothstep(0.,.082,min(min(uv7.x,1.-uv7.x),min(uv7.y,1.-uv7.y)));
    float occ7=vPane7.w;
    float shine7=mix(.94,.082,d7)*mix(.49,1.,rim7)*mix(.35,1.,smoothstep(.075,.85,facing7));
    vec3 night7=mix(vec3(.48,.66,.88),vec3(1.,.982,.96),smoothstep(.06,.48,occ7));
    vec3 reflection7=${lit?'max(vec3(0.),outgoingLight-totalEmissiveRadiance)*vec3(.29,.47,.65)':'outgoingLight'};
    outgoingLight=reflection7*(1.-occ7*.55*(1.-d7)) + room7*night7*shine7*(occ7+.034);
   }
   #include <opaque_fragment>`)
 })
}
// Each indexed triangle spans both axes of a quad. Recover panel corners after
// meshopt decoding without unindexing or changing the shadow/LOD draw count.
export function dressWindows(T,model,atlas,terrace=false,level=0){
 if(!atlas||level>2)return 0;
 model.updateWorldMatrix(true,true);
 let count=0;
 const slices=[],starts=new Map();
 model.traverse(o=>{
  if(!o.isMesh)return;
  const k=o.material.name;
  if(!/^(silver|blue|green|smoke|gold|light)$/.test(k))return;
  if(level===2&&k!=='light')return;
  const g=o.geometry,index=g.index?.array,pos=g.attributes.position;
  const A=new T.Vector3(),B=A.clone(),C=A.clone(),e=A.clone(),n=A.clone();
  const corners=new Uint8Array(pos.count*4),rows=[];
  for(let i=0;i<(index?.length||pos.count);i+=3){
   const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2;
   A.fromBufferAttribute(pos,a).applyMatrix4(o.matrixWorld);
   B.fromBufferAttribute(pos,b).applyMatrix4(o.matrixWorld);
   C.fromBufferAttribute(pos,c).applyMatrix4(o.matrixWorld);
   const lo=Math.min(A.y,B.y,C.y),hi=Math.max(A.y,B.y,C.y),h=hi-lo;
   if(h<1.3||h>5.32||lo<3.9)continue;
   n.subVectors(B,A).cross(e.subVectors(C,A)).normalize();
   if(Math.abs(n.y)>.005||n.lengthSq()<.9)continue;
   const u=A.x*n.z-A.z*n.x,v=B.x*n.z-B.z*n.x,w=C.x*n.z-C.z*n.x;
   const left=Math.min(u,v,w),right=Math.max(u,v,w),width=right-left;
   if(width<.86||width>5.3)continue;
   const row=Math.round(n.dot(A)*10)*100+Math.round(n.x)*10+Math.round(n.z);
   if(terrace)starts.set(row,Math.min(starts.get(row)??Infinity,left));
   rows.push([row,left,lo,width,a,b,c,u,v,w,A.y,B.y,C.y])
  }
  if(rows.length)slices.push({o,rows,corners,lit:k==='light'||k==='silver'});
 });
 for(const {o,rows,corners,lit} of slices){
  for(const [row,left,y,width,a,b,c,u,v,w,ay,by,cy] of rows){
   const half=terrace?(Math.round((left-starts.get(row))/width)&1):0;
   const center=left-half*width;
   const seed=(Math.round(center*2)*73856093^Math.round(y*2)*19349663^Math.round(row/10)*83492791)>>>0;
   let bits=Math.imul(seed^(seed>>>15),0x7feb352d);bits=Math.imul(bits^(bits>>>15),0x846ca68b);bits=(bits^(bits>>>16))>>>0;
   const dice=bits%100,tile=1+((bits>>>8)&31);
   const bright=lit?167+(bits>>>16)%88:dice<13?91+(bits>>>15)%85:dice<34?14+(bits>>>17)%41:2+(bits>>>18)%9;
   const write=(j,t,h)=>{
    const uv=(t>left+width*.5?1:0)+half,off=j*4;
    corners[off]=terrace?128*uv-(uv===2?1:0):255*uv;
    corners[off+1]=h>y+.1?255:0;corners[off+2]=tile;corners[off+3]=bright
   };
   write(a,u,ay);write(b,v,by);write(c,w,cy);count++
  }
  o.geometry.setAttribute('aperture7',new T.Uint8BufferAttribute(corners,4,true));
  o.userData.window7=lit
 }
 return count/2
}

// Weight motion by distance to the real branch crown, not by global altitude.
// The identical displacement is used on the shadow map.
const shadows=new WeakMap();
function breeze(m,time,foliage,day){
 if(m.userData.breeze7)return;
 m.userData.breeze7=true;
 extend(m,'wind7'+foliage,sh=>{
  sh.uniforms.windClock7=time;
  sh.vertexShader='attribute vec2 flex7; uniform float windClock7; varying float leafTone7;\n'+sh.vertexShader.replace('#include <project_vertex>',`
   vec4 plant7=modelMatrix*instanceMatrix*vec4(transformed,1.);
   float t7=windClock7;
   float front7=dot(plant7.xz,vec2(.231,.112));
   float ripple7=dot(plant7.xyz,vec3(1.31,.87,1.56));
   float gust7=sin(t7*1.62-front7)+.41*sin(2.45*t7+front7*.69);
   float flap7=sin(t7*3.24-ripple7)+.39*sin(6.52*t7+ripple7*2.1);
   plant7.xyz+=vec3(.145,.013,.064)*gust7*flex7.x+vec3(.046,.082,.041)*flap7*flex7.y;
   leafTone7=.5+.5*sin(ripple7*.88+front7*2.);
   vec4 mvPosition=viewMatrix*plant7;
   gl_Position=projectionMatrix*mvPosition;`);
  if(!foliage)return;
  sh.uniforms.foliageDay7=day;
  sh.fragmentShader='uniform float foliageDay7; varying float leafTone7;\n'+sh.fragmentShader
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=max(roughnessFactor,.76);')
   .replace('#include <color_fragment>',`#include <color_fragment>
    float value7=dot(diffuseColor.rgb,vec3(.26,.6,.14));
    diffuseColor.rgb=mix(diffuseColor.rgb,value7*mix(vec3(.45,1.12,.76),vec3(.94,1.26,.51),leafTone7),.54);
    vec3 frond7=mix(vec3(.020,.050,.027),vec3(.129,.194,.048),leafTone7*leafTone7);
    diffuseColor.rgb=diffuseColor.rgb*.82+frond7*.42;
   `)
   .replace('#include <opaque_fragment>',`
    float scatter7=.16+.28*max(0.,-dot(normal,normalize(vec3(.2,.79,.45))));
    outgoingLight+=diffuseColor.rgb*scatter7*(irradiance*.27+vec3(.08,.075,.064));
    outgoingLight+=frond7*mix(.033,.28,foliageDay7)*(.57+.43*abs(normal.y));
    #include <opaque_fragment>`)
 })
}
export function plant(T,mesh,id,base,clock,day,garden){
 const mat=mesh.material,leaf=/\/ (canopy|leaf)$/.test(mat.name);
 if(!clock||!(/^(palm|tree|shrub|potted)/.test(id))||(!leaf&&!mat.name.endsWith('/ bark')))return;
 const g=mesh.geometry;
 if(!g.attributes.flex7){
  const p=g.attributes.position,weight=new Uint8Array(p.count*2),v=new T.Vector3();
  const palm=id.startsWith('palm'),tree=id.startsWith('tree'),b=id.endsWith('1');
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(base);
   const r=Math.hypot(v.x-(palm?(b?.49:-.31):0),v.z);
   const tip=palm?r/4.2:tree?Math.max(0,(v.y-2.3)*.13+r*.18)*Math.min(1,Math.max(0,v.y*.51)):Math.max(0,v.y-(id.startsWith('potted')?.6:0))*.31;
   const bend=palm?Math.pow(Math.max(0,v.y)/(b?10.09:8.82),2)*.34+Math.max(0,tip-.11)*.69:tip;
   weight[2*i]=Math.round(255*Math.min(1,Math.max(0,bend)));
   weight[2*i+1]=leaf?Math.round(255*Math.min(1,tip)):0
  }
  g.setAttribute('flex7',new T.Uint8BufferAttribute(weight,2,true));
  if(!g.boundingSphere)g.computeBoundingSphere();g.boundingSphere.radius+=.42
 }
 const mapped=leaf&&garden?.uv[id]?.count===g.attributes.position.count;
 if(leaf){
  mat.side=T.DoubleSide;mat.color.setRGB(.79,1.17,.57);mat.envMapIntensity=.49;mat.normalScale.set(.085,.085);
  if(mapped){
   g.setAttribute('uv',garden.uv[id]);mat.map=garden.t;mat.alphaTest=.28;
   mat.aoMap=null;mat.roughnessMap=null;mat.normalMap=null;mat.roughness=.87;
   mat.color.setRGB(.91,1.30,.83);
  }
 }
 breeze(mat,clock,leaf,day);
 const shadowKey=mapped?garden:clock;
 if(!shadows.has(shadowKey)){
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  if(mapped){depth.map=garden.t;depth.alphaTest=.28}
  breeze(depth,clock,false);shadows.set(shadowKey,depth)
 }
 mesh.customDepthMaterial=shadows.get(shadowKey)
}
