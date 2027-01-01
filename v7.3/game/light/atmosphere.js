// Local solar time near the spring equinox, north = +Z. The game has no calendar.
const ease=(a,b,x)=>{const f=Math.min(1,Math.max(0,(x-a)/(b-a)));return f*f*(3-2*f)};
export function sun74(minutes,out){
 const hour=(minutes-720)*Math.PI/720,lat=22.3*Math.PI/180;
 // Fixed declination of +4.6 degrees gives a low visible sun at 06:00.
 const dec=4.6*Math.PI/180,x=Math.cos(dec)*Math.cos(hour),z=Math.sin(dec);
 return out.set(-Math.cos(dec)*Math.sin(hour),x*Math.cos(lat)+z*Math.sin(lat),z*Math.cos(lat)-x*Math.sin(lat));
}
export function illumination74(sun,cloud){
 const day=ease(-.158,.285,sun.y);
 const dusk=(1-ease(.018,.32,Math.abs(sun.y)))*(.97-.51*cloud);
 const dim=1-.67*ease(.31,1.,cloud);
 return {day,dusk,dim};
}
// Compare against the last *rendered* mirror, not the previous tick. This
// accumulates small changes even when the reflection cadence is reduced.
export function reflectionClimate74(sun,g){
 const prev=sun.clone();
 let day,dusk,cloud,flash,ready=false;
 return {
  changed(){
   return !ready||prev.distanceToSquared(sun)>.0016||
    Math.abs(day-g.uDaylight.value)>.045||Math.abs(dusk-g.uSunsetGlow.value)>.045||
    Math.abs(cloud-g.uCloudCover.value)>.05||Math.abs(flash-g.uLightning.value)>.065;
  },
  captured(){
   prev.copy(sun);day=g.uDaylight.value;dusk=g.uSunsetGlow.value;
   cloud=g.uCloudCover.value;flash=g.uLightning.value;ready=true;
  }
 };
}
export const vault74={value:null};
export const skyRead74=/* glsl */`
#ifndef VAULT_74
#define VAULT_74
uniform sampler2D vault74;
vec3 sky74(vec3 d){
 d=normalize(d);
 vec2 s=vec2(atan(d.z,d.x+1.e-7)*.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);
 return texture2D(vault74,s).rgb;
}
#endif
`;
export const cloudField74=/* glsl */`
uniform sampler2D weatherNoise74;
uniform vec2 drift74;
uniform vec3 solar74;
uniform float cover74;
float base74(vec2 p){
 vec2 uv=p*.000187+drift74;
 vec2 q=texture2D(weatherNoise74,uv).rg;
 return q.r+.155*(q.g-.5)+.26*(texture2D(weatherNoise74,uv*3.17-.4*drift74).r-.5);
}
float cloudShade74(vec3 p){
 vec2 projected=p.xz+solar74.xz*(max(0.,780.-p.y)/max(.19,solar74.y));
 float n=base74(projected);
 return smoothstep(.44,.66,n+.37*(cover74-.5))*smoothstep(-.01,.12,solar74.y);
}
`;
// Reuse the material's PBR specular and local street probes below the skyline.
export const breeze74={value:1},gust74={value:0};
export function advance74(last,target,dt){
 if(last==null)return target;
 const diff=(target-last+2160)%1440-720;
 return Math.abs(diff)<1.6?target:(last+diff*(1-Math.exp(-dt*2.65))+1440)%1440;
}
let active74;
export function weatherSurface74(sh,glass='0.'){
 if(!active74||sh.uniforms.drift74)return;
 Object.assign(sh.uniforms,active74);
 sh.fragmentShader=skyRead74+cloudField74+sh.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 w74=cameraPosition-vViewPosition*mat3(viewMatrix);
   outgoingLight-=.42*cloudShade74(w74)*(reflectedLight.directDiffuse+reflectedLight.directSpecular);
   float g74=${glass};
   if(g74>.001){
     vec3 r74=normalize(reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix));
     float fres74=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),4.);
     outgoingLight=mix(outgoingLight,sky74(r74),g74*smoothstep(-.08,.32,r74.y)*(.155+.49*fres74));
   }
   #include <opaque_fragment>`);
}
const source74=/* glsl */`
varying vec2 coord74;
uniform sampler2D history74;
uniform float retained74,day74,dusk74,flash74,phase74;
uniform vec3 horizon74,top74;
uniform vec2 origin74;
uniform int samples74;
`+cloudField74+/* glsl */`
void main(){
 vec2 a=(coord74-.5)*vec2(6.28318531,3.14159265);
 vec3 d=vec3(cos(a.y)*cos(a.x),sin(a.y),cos(a.y)*sin(a.x));
 float h=max(.0,d.y),s=max(.0,dot(d,solar74)),m=max(.0,dot(d,-solar74));
 float over=smoothstep(.43,.99,cover74);
 float rayleigh=1.-exp(-3.55*h);
 vec3 air=mix(horizon74,top74,rayleigh);
 air+=vec3(.69,.53,.32)*pow(s,10.)*(.15*day74+.52*dusk74);
 air+=dusk74*vec3(.68,.18,.029)*exp(-h*6.)*pow(s,2.);
 float direct=smoothstep(0.,.065,solar74.y)*(1.-.92*over);
 air+=mix(vec3(1.,.43,.19),vec3(1.,.93,.79),day74)*direct*(.29*pow(s,54.)+3.2*pow(s,5800.));
 float night=(1.-day74)*(1.-over);
 air+=night*(smoothstep(0.,.065,-solar74.y)*vec3(.37,.47,.68)*(pow(m,172.)*.29+pow(m,4350.)*2.4)+
            vec3(.035,.018,.008)*exp(-h*10.)*(1.-abs(d.x)));
 vec3 sky=air;
 if(h>0.){
   vec2 dir=d.xz/sqrt(.0064+h*h);
   vec2 hi=origin74*.000098+dir*vec2(.21,.63)+drift74*.45;
   float cirrus=smoothstep(.53,.72,texture2D(weatherNoise74,hi).r)*.34;
   float mid=smoothstep(.42,.68,texture2D(weatherNoise74,origin74*.00014+dir*.321+drift74*.77).r
            +.35*(cover74-.52))*.55;
   vec3 shade=mix(vec3(.018,.026,.049),vec3(.29,.338,.409),day74)*(1.-.64*over);
   vec3 sunlit=mix(vec3(.08,.101,.16),vec3(1.07,1.035,.99),day74);
   sunlit=mix(sunlit,vec3(1.05,.47,.224),dusk74*.81);
   sunlit=mix(sunlit,shade*1.75,over)+flash74*vec3(.56,.68,.88);
   sky=mix(sky,sunlit,(cirrus+mid*(1.-cirrus))*smoothstep(.014,.27,h));
   // Small alternating steps through a 430 m thick layer. The mobile
   // path evaluates the baked channels at one height without ray marching.
   float trans=1.;vec3 light=vec3(0.);
   for(int i=0;i<10;i++){
     if(i>=samples74||trans<.032)break;
     float t=(float(i)+phase74)/float(samples74);
     vec2 p=origin74+dir*(650.+430.*t);
     float n=base74(p)+.44*(cover74-.48);
     float shape=1.-pow(abs(t*2.-1.),3.);
     float mass=smoothstep(.47,.67,n-.15*(1.-shape));
     float b=exp(-mass*5.2/float(samples74));
     float optical=clamp(.16+.64*t+.42*(1.-mass)+.27*pow(s,12.),0.,1.);
     light+=trans*(1.-b)*mix(shade,sunlit,optical);
     trans*=b;
   }
   sky=mix(sky,sky*trans+light,smoothstep(.024,.19,h));
   sky+=vec3(.49,.57,.78)*flash74*(.3+over*.6);
 }
 gl_FragColor=vec4(mix(sky,texture2D(history74,coord74).rgb,retained74),1.);
}
`;
export const dome74=skyRead74+/* glsl */`
 varying vec3 vWorldPos;
 uniform float uDaylight,uCloudCover;
 uniform vec3 uSkyBounce;
 float grain74(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 void main(){
  vec3 dir=normalize(vWorldPos-cameraPosition);
  vec3 c=sky74(dir);
  float stars=smoothstep(.998,.9997,grain74(floor(dir.xz*602.+vec2(dir.y*258.))));
  c+=vec3(.45,.61,.91)*stars*(1.-uDaylight)*(1.-uCloudCover)*smoothstep(.08,.56,dir.y);
  c+=uSkyBounce*.094*(1.-uDaylight)*(1.-smoothstep(.04,.56,dir.y));
  gl_FragColor=vec4(c+(grain74(gl_FragCoord.xy)-.5)*.0019,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`;
export function createSky74(T,renderer,g,noise,lite){
 const {uDaylight,uSunsetGlow,uCloudCover,uLightning}=g;
 const sun={value:new T.Vector3(0,1,0)},drift={value:new T.Vector2()},wave={value:1};
 const horizon=new T.Color(),top=new T.Color(),clear=new T.Color(),warm=new T.Color();
 const moon=new T.Vector3(),key=new T.Vector3();
 const target=()=>new T.WebGLRenderTarget(lite?512:768,lite?256:384,{
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
  wrapS:T.RepeatWrapping,depthBuffer:false,generateMipmaps:false});
 const buffers=[target(),target()];
 vault74.value=buffers[0].texture;
 const shared=active74={vault74,solar74:sun,cover74:uCloudCover,
    weatherNoise74:{value:noise},drift74:drift};
 const uniforms={...shared,history74:{value:buffers[1].texture},retained74:{value:0},
   phase74:{value:.5},day74:uDaylight,dusk74:uSunsetGlow,flash74:uLightning,
   horizon74:{value:horizon},top74:{value:top},origin74:{value:new T.Vector2()},samples74:{value:1}};
 const pass=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,
  toneMapped:false,depthWrite:false,depthTest:false,
  vertexShader:'varying vec2 coord74;void main(){coord74=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:source74}));
 quad.frustumCulled=false;pass.add(quad);
 let frame=0,wind=1,last=new T.Vector3(99,99,99),flash=0,seed=0,lastCloud=0;
 renderer.domElement.addEventListener('webglcontextrestored',()=>{frame=0});
 function climate(minutes,dt,weather){
  const c=uCloudCover.value,solar=sun74(minutes,sun.value);
  const {day,dusk,dim}=illumination74(solar,c);
  uDaylight.value=day;uSunsetGlow.value=dusk;
  moon.copy(solar).negate();
  key.copy(solar.y<0?moon:solar);
  const storm=ease(.46,.995,c);
  wind+=((weather==='typhoon'?8:weather==='storm'?3.4:1)-wind)*(1-Math.exp(-dt*.55));
  breeze74.value=wind;gust74.value+=dt*(1+.12*(wind-1));
  wave.value=1+.19*storm+.12*(wind-1);
  drift.value.x+=dt*.00095*wind;drift.value.y+=dt*.00038*wind;
  clear.setRGB(.025,.045,.093).lerp(warm.setRGB(.354,.588,.866),day);
  const amber=ease(.18,.36,solar.y)*(1-ease(.36,.68,solar.y))*ease(.35,.84,-solar.x)*(1.-storm);
  horizon.copy(clear).lerp(warm.setRGB(.79,.5,.29),.42*amber).lerp(warm.setRGB(.71,.278,.143),dusk*.77)
    .lerp(warm.setRGB(.029+.245*day,.037+.283*day,.061+.336*day),storm*.89);
  top.setRGB(.004,.012,.039).lerp(warm.setRGB(.025,.167,.575),day)
    .lerp(warm.setRGB(.195,.272,.51),.24*amber).lerp(warm.setRGB(.105,.083,.219),dusk*.77)
    .lerp(warm.setRGB(.012+.142*day,.02+.18*day,.037+.227*day),storm*.9);
  // Fade to zero before reversing the light. The setting sun must not
  // reappear across the bay as a warm, full-strength moon at civil dusk.
  const lunar=solar.y<0;
  const strength=ease(0,.065,Math.abs(solar.y))*(lunar?1-day:1);
  return {day,dusk,dim,key,strength,lunar};
 }
 function render(eye,quality){
  const cloud=uCloudCover.value,bolt=uLightning.value,change=sun.value.distanceTo(last)+Math.abs(lastCloud-cloud);
  const old=uniforms.origin74.value,cut=change>.06||Math.abs(bolt-flash)>.14||Math.hypot(old.x-eye.x,old.y-eye.z)>65;
  const steps=lite||quality==='low'?1:quality==='medium'?4:quality==='ultra'?10:7;
  if(!cut&&change<.01&&frame&&steps===1&&++seed%3)return;
  old.set(eye.x,eye.z);
  uniforms.samples74.value=steps;
  uniforms.phase74.value=steps===1?.5:(frame*.61803399+.5)%1;
  uniforms.retained74.value=frame&&!cut&&steps>1?.78*(1.-ease(.002,.06,change)):0;
  const write=frame%2,prev=renderer.getRenderTarget();
  uniforms.history74.value=buffers[1-write].texture;
  try{
    renderer.setRenderTarget(buffers[write]);renderer.render(pass,lens);
    shared.vault74.value=buffers[write].texture;
    frame++;last.copy(sun.value);lastCloud=cloud;flash=bolt;
  }finally{renderer.setRenderTarget(prev)}
 }
 return {shared,sun,wave,horizon,top,climate,render,get wind(){return wind}};
}
