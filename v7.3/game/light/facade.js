import {weatherSurface74} from './atmosphere.js';
// Reuse the city's linear PBR generator. XY = tangent normal, Z = perceptual
// roughness, W = exposed metal. One shared texture, no new material batches.
export function steelMap(T,set){
  const {normal:n,rough:r,metal:m,size}=set, pixels=new Uint8Array(size*size*4);
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=n.u8[i]; pixels[i+1]=n.u8[i+1]; pixels[i+2]=r.u8[i+1]; pixels[i+3]=m.u8[i+2];
  }
  const tex=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  tex.name='Harbour / brushed steel • NRm';
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.flipY=true; tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
  tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
}

const haze=/* glsl */`
  // Applies in linear radiance, including in the actual reflected camera.
  // Preserve window detail and protect emission after dusk.
  float vhRange=length(vViewPosition);
  float vhAir=smoothstep(135.,2050.,vhRange);
  float vhDay=clamp(pSun,0.,1.);
  float vhY=dot(outgoingLight,vec3(.2126,.7152,.0722));
  vec3 vhSky=mix(vec3(.020,.045,.092),vec3(.405,.574,.758),vhDay);
  vhSky+=vec3(.134,.044,.006)*pDusk;
  outgoingLight=mix(outgoingLight,vec3(vhY),vhAir*(.038+.118*vhDay));
  outgoingLight=mix(outgoingLight,vhSky,vhAir*(.021+.074*vhDay));
  #include <opaque_fragment>
`;

const relief=/* glsl */`
  // The far atlas has no per-fragment wear work. The material transition
  // happens on the existing 276-300m fade, without an extra geometry LOD.
  float vhNear=1.-smoothstep(276.,300.,pDistance);
  vec3 vhAbs=abs(pn);
  vec2 vhPlane=vhAbs.y>max(vhAbs.x,vhAbs.z)?ps.xz:vec2(vhAbs.x>vhAbs.z?ps.z:ps.x,ps.y);
  vec2 vhStoneUV=vhTower?vhPlane*.253:pt*.22;
  vec2 vhSheet=vhPlane*vec2(.57,1.4);
  float vhKind=pf.w;
  float vhMatte=vhTower?smoothstep(.27,.51,pR):float(vhKind<.5||abs(vhKind-5.)<.5);
  float vhMetal=vhTower?smoothstep(.43,.68,pM):max(float(abs(vhKind-1.)<.5||vhKind>6.5),smoothstep(.56,.78,pM));
  vec2 vhUV=mix(vhStoneUV,vhSheet,vhMetal);
  vec2 vhDu=dFdx(vhUV),vhDv=dFdy(vhUV);
  vec3 vhX=dFdx(-vViewPosition),vhYv=dFdy(-vViewPosition);
  vec2 vhSlope=vec2(0.);
  float vhDetail=vhNear*(1.-smoothstep(.05,.53,max(length(vhDu),length(vhDv))));
  if(vhDetail>.001){
    if(vhMetal>.01){
      vec4 coat=textureGrad(vhSteel,vhUV,vhDu,vhDv);
      float wear=vhMetal*vhDetail;
      vhSlope=(2.*coat.rg-1.)*.23*wear;
      pR=mix(pR,clamp(coat.b-.04*pWeather,.17,.78),wear);
      pM=mix(pM,coat.a,wear);
      pCol*=1.-wear*(.11*(1.-coat.a)+.055*(coat.b-.29));
    }else if(vhMatte>.01){
      float grain=textureGrad(pRough,vhUV,vhDu,vhDv).g;
      float wear=vhDetail*vhMatte;
      vhSlope=(textureGrad(vhStoneN,vhUV,vhDu,vhDv).rg*2.-1.)*(.40*wear);
      pR=mix(pR,clamp(.36+.53*grain-.095*pWeather,.34,.96),.53*wear);
      pM=mix(pM,0.,wear);
      pCol*=1.+wear*.089*(grain-.61);
    }
  }
`;
const normalPass=/* glsl */`
  #include <normal_fragment_maps>
  vec3 vhA=cross(vhYv,normal),vhB=cross(normal,vhX);
  vec3 vhT=vhA*vhDu.x+vhB*vhDv.x;
  vec3 vhV=vhA*vhDu.y+vhB*vhDv.y;
  float vhInv=inversesqrt(max(1.e-14,max(dot(vhT,vhT),dot(vhV,vhV))));
  normal=normalize(normal+(vhT*vhSlope.x+vhV*vhSlope.y)*vhInv);
`;
export function finish(shader,maps,kind){
  let f=shader.fragmentShader.replace('#include <opaque_fragment>',haze);
  if(kind!=='far'){
    shader.uniforms.vhStoneN={value:maps.wornN};
    shader.uniforms.vhSteel={value:maps.steel};
    f='uniform sampler2D vhStoneN;\nuniform sampler2D vhSteel;\n'+f
      .replace('diffuseColor.rgb=pCol;', 'bool vhTower='+(kind==='tower'?'true':'false')+';\n'+relief+'\ndiffuseColor.rgb=pCol;')
      .replace('#include <normal_fragment_maps>',normalPass);
  }
  shader.fragmentShader=f;
  weatherSurface74(shader,'(1.-smoothstep(.15,.36,pR))*.74');
}
