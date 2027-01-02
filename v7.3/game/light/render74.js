// r162. The two original lights retain their order (wide, near). Insert
// a third, unlit shadow caster between their footprints on desktop.
export function cascades74(T){
 const c=T.ShaderChunk,begin='#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
 const line=c.lights_fragment_begin.split('\n').find(s=>s.includes('getShadow( directionalShadowMap[ i ]'));
 if(!line||!c.lights_fragment_begin.includes(begin))throw Error('Unexpected directional light shader');
 c.shadowmap_pars_fragment+=`
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 3
 float soft74(sampler2D map74,vec2 size74,float bias74,vec4 clip74){
   vec3 p=clip74.xyz/clip74.w;
   if(p.z<=0.||p.z>=1.)return 1.;
   p.z+=bias74;
   vec2 pixel=1./size74;
   float blockers=0.,z=0.;
   vec2 dir=vec2(.866,.5);
   mat2 spin=mat2(-.73737,.67549,-.67549,-.73737);
   for(int j=0;j<6;j++){
     float h=unpackRGBAToDepth(texture2D(map74,p.xy+pixel*dir*(1.+float(j)*.56)));
     float b=step(h+.00001,p.z);
     blockers+=b;z+=b*h;dir=spin*dir;
   }
   float gap=max(0.,p.z-z/max(blockers,1.));
   float radius=blockers>0.?clamp(.91+gap*105.,1.,5.25):.94;
   float visibility=0.;
   for(int j=0;j<10;j++){
     vec2 uv=p.xy+pixel*dir*radius*sqrt((float(j)+.5)*.1);
     visibility+=texture2DCompare(map74,uv,p.z);dir=spin*dir;
   }
   return visibility*.1;
 }
 #endif
 `;
 c.lights_fragment_begin=c.lights_fragment_begin.replace(begin,begin+`
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS >= 2
    float visibility28=1.;
    if(receiveShadow){
      vec4 p0=vDirectionalShadowCoord[0],p1=vDirectionalShadowCoord[1];
      vec2 a0=abs(2.*p0.xy/p0.w-1.),a1=abs(2.*p1.xy/p1.w-1.);
      float edge0=max(a0.x,a0.y),edge1=max(a1.x,a1.y);
      DirectionalLightShadow d0=directionalLightShadows[0],d1=directionalLightShadows[1];
      float s0=getShadow(directionalShadowMap[0],d0.shadowMapSize,d0.shadowBias,d0.shadowRadius,p0);
      visibility28=mix(s0,1.,smoothstep(.81,.988,edge0));
      #if NUM_DIR_LIGHT_SHADOWS == 3
        vec4 p2=vDirectionalShadowCoord[2];
        vec2 a2=abs(2.*p2.xy/p2.w-1.);
        float edge2=max(a2.x,a2.y);
        DirectionalLightShadow d2=directionalLightShadows[2];
        if(edge2<.98&&edge1>.70){
          float s2=soft74(directionalShadowMap[2],d2.shadowMapSize,d2.shadowBias,p2);
          visibility28=mix(s2,visibility28,smoothstep(.71,.98,edge2));
        }
        if(edge1<.98){
          float s1=soft74(directionalShadowMap[1],d1.shadowMapSize,d1.shadowBias,p1);
          visibility28=mix(s1,visibility28,smoothstep(.70,.98,edge1));
        }
      #else
        float s1=getShadow(directionalShadowMap[1],d1.shadowMapSize,d1.shadowBias,d1.shadowRadius,p1);
        visibility28=mix(s1,visibility28,smoothstep(.69,.98,edge1));
      #endif
    }
  #endif
 `).replace(line,`
  #if NUM_DIR_LIGHT_SHADOWS >= 2
    directLight.color*=visibility28;
  #else
    ${line}
  #endif
 `);
}
// INT-10: separate grazing direct light from the much broader sky/ground
// irradiance. RGB values here are scene-linear, not recorded video pixels.
// The clear-sky correction is continuous in solar elevation and cloud mass;
// noon, deep night and fully overcast/rain still use the original rig.
const ease10=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const mix10=(a,b,w)=>a+(b-a)*w;
export function duskWindow10(y,cloud){
 return ease10(-.29,-.105,y)*(1-ease10(.135,.36,y))*(1-ease10(.40,.82,cloud));
}
export function shapeLight10(hemi,key,y,amount,flash){
 if(!amount)return;
 const lit=ease10(-.11,.15,y);
 // Face the sky for soft neutral fill; retain weaker, warmer ground bounce
 // on downward-facing geometry. Do not recolour mesh albedos or emissives.
 // Preserve texture separation under eaves: the recorded asphalt is dark,
 // not black. Only the key uses the full clear-dusk adjustment.
 const fill=amount*(.29+.10*(1.-lit));
 const upper=hemi.color,lower=hemi.groundColor;
 upper.setRGB(mix10(upper.r,.53+.17*lit,fill),mix10(upper.g,.50+.17*lit,fill),mix10(upper.b,.59+.10*lit,fill));
 lower.setRGB(mix10(lower.r,.16+.05*lit,fill),mix10(lower.g,.138+.05*lit,fill),mix10(lower.b,.15+.035*lit,fill));
 hemi.intensity=mix10(hemi.intensity,.45+.43*lit+1.4*flash,fill);
 if(y<0){
  // A low moon must not replace the just-set sun with a bright blue rim.
  key.intensity=mix10(key.intensity,.20+2.2*flash,amount);
 }else{
  // The key is warm, not the entire image. Cosine falloff on the real sun
  // vector lights vertical walls while a horizontal road remains in shade.
  key.color.setRGB(mix10(key.color.r,1.,amount),mix10(key.color.g,.68+.12*lit,amount),mix10(key.color.b,.45+.15*lit,amount));
  key.intensity=mix10(key.intensity,1.63+.88*lit+2.2*flash,amount);
 }
}
// r162 CubeUV: virtual roughness mips below level 4 occupy horizontal
// 3*16 face strips at y=height-64. Preserve glossy mips/reflection detail;
// only the broad lobes approach the lower directional-average sky energy.
// This runs inside the EXISTING infrequent PMREM blend, not a screen pass.
export const probeFalloff10=/* glsl */`
 uniform float broad10,atlasHeight10;
 float probeScale10(vec2 px){
   float strip=step(atlasHeight10-64.,px.y)*(1.-step(atlasHeight10-32.,px.y));
   float tile=floor(px.x/48.);
   return 1.-broad10*strip*smoothstep(1.,6.,tile);
 }`;
// A 256-entry independent RGB response curve for each reference light.
// The output pass samples the LUT in display space after the one ACES pass.
export function grade74(T){
 const bytes=new Uint8Array(256*4*4);
 for(const [row,gains] of [[0,[.975,1.005,1.046]],[1,[1.015,1.006,.994]],[2,[1.056,.993,.969]],[3,[1.004,1.,1.002]]]){
  for(let i=0;i<256;i++){
   const x=i/255,at=(row*256+i)*4;
   for(let k=0;k<3;k++)bytes[at+k]=Math.round(255*(x+(gains[k]-1)*x*(1-x)*1.9));
   bytes[at+3]=255;
  }
 }
 const t=new T.DataTexture(bytes,256,4);
 t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
export const bounce74=/* glsl */`
 if(indirect74>.5&&centerDist<42.&&cleanAO<.998){
   vec3 sum74=vec3(0.);
   vec2 d74=vec2(.89,.456);
   mat2 spin74=mat2(-.73737,.67549,-.67549,-.73737);
   for(int i=0;i<6;i++){
     vec2 uv74=clamp(vUv+d74*uHalfTexelSize*float(3+2*i),.001,.999);
     float dz74=-fastViewZ(readRawDepth(tDepth,uv74),uProjMatrix)-centerDist;
     float hit74=smoothstep(.018,.19,abs(dz74))*(1.-smoothstep(.66,2.75,abs(dz74)));
     sum74+=min(texture2D(tSceneColor,uv74).rgb,vec3(2.1))*hit74;
     d74=spin74*d74;
   }
   shadedCol+=approxAlbedo*sum74*(.065*(1.-cleanAO))*(1.-smoothstep(25.,42.,centerDist));
 }
`;

// Time-weighted windows keep the policy independent of the refresh rate.
// Ignore pauses and large, isolated loading stalls. Never change saved options.
export function frameBudget74(mobile){
 let level=0,sec=0,count=0,slow=0,fast=0;
 const limit=1/(mobile?30:60);
 return {
  get level(){return level},
  get scale(){return level>=4?.88:1},
  get range(){return level>=3?79:104},
  get mirrorDelay(){return level>=2?2:0},
  get volume(){return level===0},
  reset(){level=sec=count=slow=fast=0},
  add(dt){
   if(dt>.18||dt<=0)return false;
   sec+=dt;count++;
   if(sec<2.5)return false;
   const mean=sec/count,old=level;
   sec=count=0;
   slow=mean>limit*1.15?slow+1:0;
   fast=mean<limit*1.025?fast+1:0;
   if(slow>=2&&level<4){level++;slow=fast=0}
   if(fast>=6&&level>0){level--;slow=fast=0}
   return old!==level;
  }
 }
}
export function maskBloom74(pass,texture){
 const mat=pass.materialHighPassFilter;
 mat.uniforms.emitter74={value:texture};
 mat.fragmentShader='uniform sampler2D emitter74;\n'+mat.fragmentShader.replace(
  'float v = dot( texel.xyz, luma );',`
   float v=dot(texel.xyz,luma);
   float tag=texture2D(emitter74,vUv).a;
   v*=1.-smoothstep(.019,.052,abs(tag-.90));`);
}
export const lut74=/* glsl */`
 uniform sampler2D lut74;
 uniform float gradeDay74,gradeDusk74,gradeClear10;
 vec3 curve74(vec3 x,float row){
   vec3 u=(255.*clamp(x,0.,1.)+.5)/256.;
   return vec3(texture2D(lut74,vec2(u.r,row)).r,texture2D(lut74,vec2(u.g,row)).g,texture2D(lut74,vec2(u.b,row)).b);
 }
 vec3 grade74(vec3 display){
   vec3 c=curve74(display,(.5+gradeDay74)/4.);
   return mix(c,curve74(display,(2.5+gradeClear10)/4.),gradeDusk74);
 }
`;
