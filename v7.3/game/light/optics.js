// Harbour • one reduced-resolution light integral, resolved in the main HDR pass.
// No extra world render. r162 PCF shadows use RGBA-packed depth.
export const volumeFS=/* glsl */`
#include <packing>
varying vec2 vUv;
uniform sampler2D sceneZ;
uniform sampler2D sunZ;
uniform mat4 proj, world, shadowVP;
uniform vec3 toSun;
uniform float steps;
float viewZ(vec2 q){
  return proj[3][2]/(texture2D(sceneZ,q).r*2.-1.+proj[2][2]);
}
float inside(vec2 uv){
  vec2 m=min(uv,1.-uv);
  return smoothstep(0.,.055,min(m.x,m.y));
}
void main(){
  vec2 f=vec2(proj[0][0],proj[1][1]);
  vec3 ray=vec3((2.*vUv-1.)/f,-1.);
  float z=viewZ(vUv);
  float reach=min(z*length(ray),38.);
  vec3 dir=mat3(world)*normalize(ray);
  float mu=dot(dir,toSun);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float light=0.;
  if(steps>.5){
    vec3 start=(shadowVP*world[3]).xyz;
    vec3 along=(shadowVP*vec4(dir,0.)).xyz;
    float sum=0., available=0.;
    // Exponential sampling of the transmittance, finer near the camera.
    float extinction=1.-exp(-.088*reach);
    for(int i=0;i<32;i++){
      if(float(i)>=steps)break;
      float s=-log(1.-extinction*(float(i)+.22+.56*jitter)/steps)/.088;
      vec3 q=start+along*s;
      float w=inside(q.xy)*step(0.,q.z)*step(q.z,1.)*smoothstep(.3,1.8,s);
      float blocker=unpackRGBAToDepth(texture2D(sunZ,clamp(q.xy,0.,1.)));
      sum+=w*step(q.z-.000045,blocker);
      available+=w;
    }
    float fraction=sum/max(available,.01);
    // Keep broad areas of open air transparent. Shafts stand out under leaves.
    light=extinction*sum/steps*(.84+.16*fraction)*(.13+.24*pow(max(mu,0.),4.));
    light*=1.-.81*smoothstep(.84,1.,fraction)*(1.-smoothstep(.68,.99,mu));
  }else{
    // Mobile: integrate visible gaps along the projected direction to the sun.
    // Use the true view rotation even when the solar disc itself is offscreen.
    vec3 sun=toSun*mat3(world);
    vec2 march=(sun.xy+ray.xy*sun.z)*f*.5;
    float arc=length(march);
    vec2 span=march/max(arc,.0001)*min(.37,arc*.72);
    float lit=0., seen=0.;
    for(int i=0;i<12;i++){
      float t=(float(i)+.28+.44*jitter)/12.;
      vec2 q=vUv+span*t;
      float w=inside(q)*(1.-.58*t);
      lit+=w*smoothstep(90.,540.,viewZ(clamp(q,0.,1.)));
      seen+=w;
    }
    float fraction=lit/max(.001,seen);
    light=(.115+.16*pow(max(mu,0.),3.))*smoothstep(-.12,.54,mu)*
       (1.-exp(-.14*reach))*lit/8.52*(1.-.9*smoothstep(.78,1.,fraction));
  }
  gl_FragColor=vec4(clamp(light*3.,0.,1.),min(z/38.,1.),0.,1.);
}`;

export const opticsFS=/* glsl */`
uniform sampler2D vhVolume;
uniform vec3 vhBeam;
uniform vec4 vhFocus; // eye depth, max circle radius in pixels, inverse resolution
uniform int vhTaps;
vec3 vhLens(vec3 rgb,vec2 uv){
  if(vhFocus.x<=0. && vhBeam.r<=0.)return rgb;
  float z=-fastViewZ(readRawDepth(tDepth,uv),uProjMatrix);
  if(vhFocus.x>0.){
    // Keep the cornea, lashes and face sharp. Thin-lens CoC for the background.
    float back=z-vhFocus.x;
    float coc=max(0.,(back-.18)/max(.001,z))*smoothstep(.18,.60,back);
    float r=vhFocus.y*coc;
    if(r>.55){
      vec3 col=rgb;
      float count=1.;
      vec2 ring=vec2(.707107,.707107);
      mat2 spin=mat2(-.737369,.675490,-.675490,-.737369);
      for(int i=0;i<28;i++){
        if(i>=vhTaps)break;
        vec2 s=clamp(uv+ring*sqrt((float(i)+.8)/float(vhTaps))*r*vhFocus.zw,.0001,.9999);
        // Touch the same texel as the depth test. Bilinear filtering across
        // a subject boundary would otherwise carry skin colour into the sky.
        ivec2 p=clamp(ivec2(s*vec2(textureSize(tDepth,0))),ivec2(0),textureSize(tDepth,0)-1);
        float sampleZ=-fastViewZ(texelFetch(tDepth,p,0).r,uProjMatrix);
        // Reject sharp foreground pixels and samples far in front of this layer.
        float ok=smoothstep(.18,.62,sampleZ-vhFocus.x)*smoothstep(.32,.79,sampleZ/min(z,32.));
        col+=texelFetch(tSceneColor,p,0).rgb*ok;
        count+=ok; ring=spin*ring;
      }
      rgb=mix(rgb,col/count,smoothstep(.55,1.24,r));
    }
  }
  if(vhBeam.r>0.){
    vec2 fog=texture2D(vhVolume,uv).rg;
    // Clamp low-res light leaking onto close foreground silhouettes.
    float reject=clamp((z+.35)/max(fog.g*38.,.35),.0,1.);
    rgb+=vhBeam*(fog.r*(1./3.))*reject*smoothstep(.65,2.8,z);
  }
  return rgb;
}`;

// Both corneas in the high-resolution player mesh are bound to bone 54.
// These are the center coordinates of material HK_CORNEA in the bind pose.
export function eyeWorld(rig,out){
  const bone=rig.bones?.[54], inv=rig.skeleton?.boneInverses?.[54];
  if(!bone||!inv)return out.copy(rig.root.position).setY(rig.root.position.y+1.65);
  bone.updateWorldMatrix(true,false);
  return out.set(0,1.65556,.09579).applyMatrix4(inv).applyMatrix4(bone.matrixWorld);
}

export function makeOptics(T,composite,quad,screen,screenCam){
  const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
  target.texture.name='Sun / aerial integral';
  const vals={sceneZ:{value:null},sunZ:{value:null},proj:{value:null},world:{value:null},
              shadowVP:{value:new T.Matrix4()},toSun:{value:null},steps:{value:0}};
  const mat=new T.ShaderMaterial({uniforms:vals,vertexShader:composite.vertexShader,
      fragmentShader:volumeFS,depthTest:false,depthWrite:false,toneMapped:false});
  const beam=new T.Vector3(),focus=new T.Vector4(),eye=new T.Vector3(),look=new T.Vector3();
  const u=composite.uniforms;
  Object.assign(u,{vhBeam:{value:beam},vhVolume:{value:target.texture},vhFocus:{value:focus},vhTaps:{value:8}});
  const smooth=T.MathUtils.smoothstep;
  function portrait(cam,rig){
    eyeWorld(rig,eye);
    const a=rig.root.rotation.y+.24,d=cam.aspect<.74?1.92:1.46;
    cam.position.set(eye.x+Math.sin(a)*d,eye.y+.027,eye.z+Math.cos(a)*d);
    look.copy(eye);look.y-=cam.aspect<.74?.147:.101;
    cam.lookAt(look);cam.fov=32;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
  }
  function render(r,source,cam,sun,sunLight,day,cloud,dusk,quality,subject,closeup,allowLight){
    const high=quality==='high'||quality==='ultra',ultra=quality==='ultra';
    const width=source.width,height=source.height;
    focus.set(0,0,1/width,1/height);
    if(subject){
      eyeWorld(subject,eye).applyMatrix4(cam.matrixWorldInverse);
      const depth=-eye.z;
      eye.applyMatrix4(cam.projectionMatrix);
      const visible=1-smooth(Math.max(Math.abs(eye.x),Math.abs(eye.y)),.82,1.04);
      // Closeups use the largest aperture. The normal chase camera stops down
      // gradually, keeping the street legible when zoomed out.
      const amount=visible*(closeup?1:1-smooth(depth,4.6,7.6));
      if(depth>cam.near+.04&&amount>.025){
        const radius=closeup?Math.min(high?13:8,height*.012):
          Math.min(high?6:3.5,height*.015/Math.max(1,depth));
        if(radius*amount>.55){focus.x=depth;focus.y=radius*amount;}
      }
    }
    u.vhTaps.value=closeup?(high?28:16):(high?12:8);
    beam.set(0,0,0);
    const power=smooth(day,.05,.54)*(1-smooth(cloud,.25,.87));
    if(!allowLight||power<.01||cam.position.y>130)return;
    const hasMap=r.shadowMap.enabled&&sunLight.visible&&sunLight.castShadow&&sunLight.shadow.map?.texture;
    const map=hasMap?sunLight.shadow:null;
    if(!map&&cam.getWorldDirection(look).dot(sun)<-.70)return;
    const scale=Math.min(ultra?.5:high?1/3:.25,(ultra?920:high?680:420)/Math.max(width,height));
    const w=Math.max(1,Math.ceil(width*scale)),h=Math.max(1,Math.ceil(height*scale));
    if(w!==target.width||h!==target.height)target.setSize(w,h);
    vals.sceneZ.value=source.depthTexture;vals.proj.value=cam.projectionMatrix;
    vals.world.value=cam.matrixWorld;vals.toSun.value=sun;
    vals.sunZ.value=map?map.map.texture:null;vals.steps.value=map?(ultra?32:22):0;
    if(map)vals.shadowVP.value.copy(map.matrix);
    const old=quad.material,rt=r.getRenderTarget();
    try{
      quad.material=mat;
      r.setRenderTarget(target);r.render(screen,screenCam);
      beam.set(1.,.933-.19*dusk,.785-.29*dusk).multiplyScalar(power*(1-smooth(cam.position.y,52,130)));
    }finally{quad.material=old;r.setRenderTarget(rt);}
  }
  return {render,portrait};
}
