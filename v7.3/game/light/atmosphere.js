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
// HDR, linear sRGB. Keys are solar elevations (sine), not clock or scene
// tints. Columns: average horizon / solar horizon / luminous band / upper
// sky / unlit cloud interior / illuminated edge. Derived from the two
// reference *colour relationships*, not imagery. C1 interpolation plus
// independent smooth entry/exit preserves dawn, weather and deep night.
const horizonKeys10=[
 [-.29, .029,.044,.077,.033,.045,.078,.044,.053,.095,.021,.037,.076,.023,.029,.046,.037,.049,.081],
 [-.175,.047,.069,.113,.075,.079,.117,.077,.088,.143,.045,.067,.121,.035,.043,.067,.073,.087,.132],
 [-.10, .103,.137,.222,.218,.149,.232,.239,.200,.314,.107,.145,.263,.061,.072,.112,.176,.194,.298],
 [-.037,.160,.112,.157,.472,.137,.157,.550,.211,.180,.356,.186,.242,.084,.056,.082,.361,.176,.200],
 [ .055,.347,.179,.206,.533,.170,.152,1.472,.621,.322,.351,.251,.312,.135,.109,.146,.785,.418,.295]
];
function twilight10(y,storm,swatches){
 const weight=ease(-.345,-.274,y)*(1.-ease(.12,.31,y))*(1.-storm*.94);
 if(weight>.00001){
  let hi=1;while(hi<horizonKeys10.length-1&&y>horizonKeys10[hi][0])++hi;
  const a=horizonKeys10[hi-1],b=horizonKeys10[hi],t=ease(a[0],b[0],y);
  for(let i=0,p=1;i<swatches.length;++i,p+=3)swatches[i].setRGB(
    a[p]+(b[p]-a[p])*t,a[p+1]+(b[p+1]-a[p+1])*t,a[p+2]+(b[p+2]-a[p+2])*t);
 }
 return weight;
}
const source74=/* glsl */`
varying vec2 coord74;
uniform sampler2D history74;
uniform float retained74,day74,dusk74,flash74,phase74;
uniform vec3 horizon74,top74;
uniform vec3 horizonSun10,band10,upper10,core10,rim10;
uniform float twilight10;
uniform vec2 origin74;
uniform int samples74;
`+cloudField74+/* glsl */`
void main(){
 vec2 a=(coord74-.5)*vec2(6.28318531,3.14159265);
 vec3 d=vec3(cos(a.y)*cos(a.x),sin(a.y),cos(a.y)*sin(a.x));
 float h=max(.0,d.y),s=max(.0,dot(d,solar74)),m=max(.0,dot(d,-solar74));
 float over=smoothstep(.43,.99,cover74);
 // Open-air daylight: optical path length compresses the white humid
 // aerosol belt toward the horizon, while blue molecular scattering has
 // a longer vertical gradient. The scattering phase differs between
 // solar, cross-sun and antisolar viewpoints, not a flat blue tint.
 float daylight15=smoothstep(.285,.53,solar74.y)*(1.-over);
 float rayleigh=1.-exp(-3.55*h);
 float path15=(1.-exp(-6.0*h))*(.67+.33*h);
 vec3 air=mix(horizon74,top74,mix(rayleigh,path15,daylight15));
 float mu15=dot(d,solar74);
 air*=mix(1.,.84+.26*mu15*mu15,daylight15*smoothstep(.11,.59,h));
 air+=daylight15*vec3(.095,.132,.185)*pow(s,3.)*exp(-h*6.);
 air+=vec3(.69,.53,.32)*pow(s,10.)*(.15*day74*(1.-.76*daylight15)+.52*dusk74);
 air+=dusk74*vec3(.68,.18,.029)*exp(-h*6.)*pow(s,2.);
 // Low sun should illuminate a *direction*, not dye the whole hemisphere.
 // The air above the warm belt is mauve while the opposite side stays cool.
 float face=smoothstep(-.72,.97,dot(d.xz,solar74.xz));
 if(twilight10>.00001){
   vec3 foot=mix(horizon74,horizonSun10,.87*face);
   vec3 belt=mix(upper10*.88,band10,.13+.87*face*face);
   vec3 duskAir=mix(foot,belt,smoothstep(.005,.115,h));
   duskAir=mix(duskAir,upper10,smoothstep(.12,.49,h));
   duskAir=mix(duskAir,upper10*vec3(.60,.70,.84),smoothstep(.40,.91,h));
   air=mix(air,duskAir,twilight10);
 }
 float direct=smoothstep(0.,.065,solar74.y)*(1.-.92*over);
 air+=mix(vec3(1.,.43,.19),vec3(1.,.93,.79),day74)*direct*((.29-.19*twilight10)*pow(s,54.)+3.2*pow(s,5800.));
 float night=(1.-day74)*(1.-over)*(1.-.88*twilight10);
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
   // A broad, coherent, sun-facing density estimate gives thick bodies a
   // darker interior and the up-sun edge a silver/peach lining. This is
   // one reuse of the same tile in the existing vault, never an extra pass.
   float up10=.5;
   if(twilight10>.00001){
     up10=texture2D(weatherNoise74,(origin74+dir*815.+solar74.xz*140.)*.000187+drift74).r;
     shade=mix(shade,core10,twilight10);
     sunlit=mix(sunlit,mix(core10,rim10,.65+.35*face),twilight10);
   }
   // Thin veils must not recolour all of the open sky at dusk: keep
   // low-frequency haze distinct from the sharply resolved lower cloud deck.
   float veil10=(1.-twilight10*mix(.89,.55,smoothstep(.28,.88,cover74)))*
                 mix(1.,.42+.48*over,daylight15);
   sky=mix(sky,sunlit,(cirrus+mid*(1.-cirrus))*smoothstep(.014,.27,h)*veil10);
   // Small alternating steps through a 430 m thick layer. The mobile
   // path evaluates the baked channels at one height without ray marching.
   float carve10=(1.-over)*twilight10;
   float trans=1.;vec3 light=vec3(0.);
   for(int i=0;i<10;i++){
     if(i>=samples74||trans<.032)break;
     float t=(float(i)+phase74)/float(samples74);
     // Grazing rays through the 430 m daytime slab otherwise smear a
     // dozen separate clouds into one streak. At low light the opaque
     // stratocumulus core occupies the middle 235 m of that same layer.
     vec2 p=origin74+dir*(865.+(t-.5)*mix(430.,235.,carve10));
     float n=base74(p)+.44*(cover74-.48);
     float shape=1.-pow(abs(t*2.-1.),3.);
     float mass=smoothstep(.47+.096*carve10,.67-.027*carve10,n-.15*(1.-shape));
     float b=exp(-mass*5.2/float(samples74));
     float optical=clamp(.16+.64*t+.42*(1.-mass)+.27*pow(s,12.),0.,1.);
     if(twilight10>.00001){
       float slope=clamp(.44+(n-.44*(cover74-.48)-up10)*5.,0.,1.);
       float fringe=1.-mass;
       float edge10=clamp(.025+.17*t*t+.37*fringe*fringe+.48*slope*slope,0.,1.);
       optical=mix(optical,edge10,twilight10);
     }
     light+=trans*(1.-b)*mix(shade,sunlit,optical);
     trans*=b;
   }
   sky=mix(sky,sky*trans+light,smoothstep(mix(.024,.030,twilight10),mix(.19,.105,twilight10),h));
   sky+=vec3(.49,.57,.78)*flash74*(.3+over*.6);
 }
 gl_FragColor=vec4(mix(sky,texture2D(history74,coord74).rgb,retained74),1.);
}
`;
export const dome74=skyRead74+cloudField74+/* glsl */`
 varying vec3 vWorldPos;
 uniform float uDaylight,uCloudCover;
 uniform vec3 uSkyBounce;
 float grain74(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 float starHash15(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 // Urban naked-eye stars. Equal-solid-angle bins are only the deterministic
 // search structure: one independently jittered spherical point in ~1% of bins.
 // Stars remain fixed in the sky as the camera turns; no visible lattice,
 // screen-space noise field, white square pixels or automatic clear-sky galaxy.
 float urbanStars15(vec3 d,float pixel){
  float night=smoothstep(.20,.40,-solar74.y)*(1.-uDaylight);
  float clearNight=1.-smoothstep(.24,.72,uCloudCover);
  if(night*clearNight<.003 || d.y<.20)return 0.;
  vec2 a=vec2(fract(atan(d.z,d.x)*.159154943+.5),min(d.y,.999999))*vec2(96.,42.);
  vec2 cell=floor(a);
  float choose=starHash15(cell+vec2(12.7,47.3));
  if(choose>=.012)return 0.;
  vec2 uv=(cell+.14+.72*vec2(starHash15(cell+vec2(29.,1.7)),starHash15(cell+vec2(51.3,16.8))))/vec2(96.,42.);
  float az=(uv.x-.5)*6.283185307;
  float radial=sqrt(max(.0,1.-uv.y*uv.y));
  vec3 center=vec3(cos(az)*radial,uv.y,sin(az)*radial);
  float lum=starHash15(cell+vec2(4.3,71.2)),r=mix(.00064,.00146,lum*lum);
  float aa=max(.00026,pixel*.48),delta=length(center-d);
  float point=1.-smoothstep(max(.0,r-aa),r+aa,delta);
  if(point<.001)return 0.;
  // Sample the actual moving local cloud field only at an occupied point,
  // and dim against both city glow and the moon's glare.
  vec2 p=cameraPosition.xz+d.xz*(865./sqrt(.0064+d.y*d.y));
  float cloud=base74(p)+.44*(cover74-.48);
  float open=1.-smoothstep(.43,.62,cloud);
  float glare=1.-.92*smoothstep(.956,.999,dot(d,-solar74));
  float pollution=smoothstep(.24,.79,d.y);
  return point*min(1.,r*r/max(.00000001,aa*aa))*mix(.017,.19,pow(lum,2.2))*night*clearNight*open*glare*pollution;
 }
 void main(){
  vec3 dir=normalize(vWorldPos-cameraPosition);
  vec3 c=sky74(dir);
  float pixel=length(fwidth(dir));
  c+=vec3(.88,.94,1.0)*urbanStars15(dir,pixel);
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
 const swatches10=Array.from({length:6},()=>new T.Color());
 const target=()=>new T.WebGLRenderTarget(lite?512:768,lite?256:384,{
  type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
  wrapS:T.RepeatWrapping,depthBuffer:false,generateMipmaps:false});
 const buffers=[target(),target()];
 vault74.value=buffers[0].texture;
 const shared=active74={vault74,solar74:sun,cover74:uCloudCover,
    weatherNoise74:{value:noise},drift74:drift};
 const uniforms={...shared,history74:{value:buffers[1].texture},retained74:{value:0},
   phase74:{value:.5},day74:uDaylight,dusk74:uSunsetGlow,flash74:uLightning,
   horizonSun10:{value:swatches10[1]},band10:{value:swatches10[2]},upper10:{value:swatches10[3]},
   core10:{value:swatches10[4]},rim10:{value:swatches10[5]},twilight10:{value:0},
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
  // Keep the fog's horizon coherent with the same daylight vault sampled
  // by glass, ocean and street probes. Preserve the INT10 twilight swatches.
  const daylightDepth=ease(.285,.53,solar.y)*(1.-storm);
  clear.setRGB(.025,.045,.093).lerp(warm.setRGB(.354,.588,.866),day)
    .lerp(warm.setRGB(.235,.405,.72),daylightDepth);
  const amber=ease(.18,.36,solar.y)*(1-ease(.36,.68,solar.y))*ease(.35,.84,-solar.x)*(1.-storm);
  horizon.copy(clear).lerp(warm.setRGB(.79,.5,.29),.42*amber).lerp(warm.setRGB(.71,.278,.143),dusk*.77)
    .lerp(warm.setRGB(.029+.245*day,.037+.283*day,.061+.336*day),storm*.89);
  top.setRGB(.004,.012,.039).lerp(warm.setRGB(.025,.167,.575),day)
    .lerp(warm.setRGB(.009,.069,.335),daylightDepth)
    .lerp(warm.setRGB(.195,.272,.51),.24*amber).lerp(warm.setRGB(.105,.083,.219),dusk*.77)
    .lerp(warm.setRGB(.012+.142*day,.02+.18*day,.037+.227*day),storm*.9);
  // Same average horizon is consumed by fog, water aerial perspective and
  // the forward vault; the warm band itself remains directional.
  const twilight=twilight10(solar.y,storm,swatches10);
  uniforms.twilight10.value=twilight;
  if(twilight>0.)horizon.lerp(swatches10[0],twilight);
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
