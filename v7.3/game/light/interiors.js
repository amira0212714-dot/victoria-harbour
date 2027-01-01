// Virtual rooms behind sealed glass. Horizontal distances, floor levels, fittings
// and ray travel are in metres. No part of a room depends on the window UV.
export const rooms74 = /* glsl */ `
float noise74(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float edge74(float x,float w,float aa){
  return 1.-smoothstep(w,w+aa,abs(x));
}
// The viewpoint and the geometric, unperturbed normal are in world space.
// A building floor has one rear wall, not a set of boxes cut to pane width.
// mode 0 offices, 1 street retail, 2 public atrium.
vec3 space74(vec3 pos,vec3 eye,vec3 n,float y,float height,float mode,float day){
  vec2 norm=n.xz/max(.0001,length(n.xz));
  vec2 axis=vec2(norm.y,-norm.x);
  float u=dot(pos.xz,axis);
  // Stable across panes on one floor. Index the wall and floor separately:
  // two shopfronts on the same plane can have different finishes and displays.
  float plane74=floor(dot(pos.xz,norm)*.5+.03);
  float level74=floor(pos.y-y+.2);
  float key=plane74+level74*7.;
  float scheme74=floor(noise74(vec2(plane74+mode*19.,level74+dot(norm,vec2(37.,71.))))*6.);
  float seed=noise74(vec2(key,2.));
  float facing=max(.055,dot(eye.xz,norm));
  vec2 ray=-vec2(dot(eye.xz,axis),eye.y)/facing;
  float atrium=step(1.5,mode);
  float depth=mix(5.4+1.6*seed,12.4,atrium);
  float wall=clamp(y,.01,height-.01);
  float endZ=min(depth,(ray.y>0.?height-wall:wall)/max(.00001,abs(ray.y)));
  vec2 hit=vec2(u,wall)+ray*endZ;
  float aa=clamp(.0018*(length(pos-cameraPosition)+endZ)/facing,.007,.21);
  float aisle=mix(3.28+.32*mod(scheme74,3.),6.2,atrium);
  float offset=seed*4.;
  float rearX=mod(hit.x+offset,aisle)-.5*aisle;
  float section=noise74(vec2(floor((hit.x+offset)/aisle),key));
  vec3 brass=vec3(.52,.295,.11),ink=vec3(.026,.038,.048);
  vec3 timber=mix(vec3(.29,.105,.045),vec3(.47,.302,.14),seed);
  vec3 trim=mix(timber,brass,atrium);
  vec3 wallTint=mix(vec3(.32,.41,.43),vec3(.71,.612,.455),seed);
  // Oak, slate, sage, clay, pale stone and blue-grey. Vary the room
  // proportions, ceiling fixtures, wall finish and cabinetry together.
  vec3 finish74=scheme74<1.?vec3(.68,.50,.33):scheme74<2.?vec3(.24,.34,.41):
    scheme74<3.?vec3(.31,.48,.39):scheme74<4.?vec3(.64,.36,.25):
    scheme74<5.?vec3(.72,.69,.61):vec3(.34,.42,.56);
  wallTint=mix(wallTint,finish74,.64);
  trim=mix(trim,finish74,.28);
  vec3 col;
  if(endZ<depth){
    vec2 p=vec2(hit.x,endZ);
    vec2 seam=abs(fract(p/.9+.5)-.5)*.9;
    float grout=edge74(min(seam.x,seam.y),.005,aa);
    if(ray.y>0.){
      vec2 cell74=vec2(aisle,2.34+.29*mod(scheme74,3.));
      vec2 grid=abs(mod(p+vec2(.7,.27),cell74)-cell74*.5);
      float panel=edge74(grid.x,.74,aa)*edge74(grid.y,.061,aa);
      if(scheme74==1.||scheme74==4.)panel=edge74(length(grid),.19,aa);
      if(scheme74==2.||scheme74==5.)panel=edge74(grid.y,.51,aa)*edge74(abs(grid.x)-.38,.045,aa);
      col=wallTint*(.64-.17*grout)+vec3(2.85,2.37,1.76)*panel;
      col+=.25*exp(-1.7*length(grid));
    }else{
      float occlusion=smoothstep(0.,1.5,depth-endZ);
      float reflection=exp(-2.8*abs(rearX))*.19;
      col=(mix(vec3(.20,.174,.14),vec3(.405,.437,.41),atrium)+reflection)
           *(.73+.27*occlusion-.23*grout);
    }
  }else{
    float wash=.42+.44*smoothstep(0.,height,hit.y)+.24*exp(-abs(rearX));
    col=wallTint*wash;
    if(scheme74==0.||scheme74==3.)col*=1.-.34*edge74(mod(hit.x,.18)-.09,.008,aa);
    if(scheme74==2.||scheme74==4.)col=mix(col,trim,.72*(1.-smoothstep(.79,.86,hit.y)));
    float arch=edge74(abs(rearX)-aisle*.46,.065,aa);
    col=mix(col,trim,arch);
    // Recessed shelving, artwork and door openings are continuous along the wall.
    if(abs(rearX)<1.24&&hit.y<2.38){
      if(section>.81&&scheme74>=3.){
        // Tall, backlit product niches in some bays.
        float niche=edge74(abs(rearX)-.56,.38,aa)*edge74(hit.y-1.42,.77,aa);
        col=mix(col,finish74*(.76+.32*hit.y),niche);
        col+=niche*edge74(mod(hit.y,.47)-.38,.022,aa)*vec3(.62,.47,.28);
      }else if(section<.32) col=mix(ink,timber,.52+.43*edge74(rearX,.015,aa));
      else if(section<.72 && mode<1.5){
        float band=mod(hit.y,.39);
        float book=noise74(vec2(floor(hit.x*11.),floor(hit.y/.39)));
        col=band<.039?trim:band<.19+.17*book?
          mix(vec3(.108,.16,.17),vec3(.67,.28,.139),book):ink;
      }else if(hit.y>.91){
        float frame=max(abs(rearX)/1.24,abs(hit.y-1.645)/.735);
        col=frame>.94?brass:mix(vec3(.115,.274,.28),vec3(.803,.52,.24),
           smoothstep(-.08,.08,sin(hit.x*2.+section)+hit.y-1.6));
      }
    }
    col*=.68+.32*smoothstep(.0,.21,min(hit.y,height-hit.y));
  }
  // Depth-ordered intersections. Keep a clear aisle between the display and
  // the counter. The rear cabinet, counter top, legs and monitor occlude it.
  for(int j=0;j<3;j++){
    float z=(j==0?4.68:j==1?3.08:1.74)*(1.+atrium*.76);
    if(z>=endZ)continue;
    vec2 p=vec2(u,wall)+ray*z;
    float x=mod(p.x+offset+float(j)*.73,aisle)-.5*aisle;
    float choice=noise74(vec2(floor((p.x+offset+float(j)*.73)/aisle),key+float(j)));
    float a=abs(x);
    if(j==0){
      if(a<.135) col=trim*(.72+.24*cos(13.*x));
      if(a<.24&&p.y<.24)col=ink;
    }else if(choice>.24&&a<1.04+atrium*.93){
      float top=mode>.5?.964:.75;
      float atTop=z+(top-p.y)/(abs(ray.y)<.0001?.0001:ray.y);
      if(atTop>z&&atTop<min(z+.68,endZ)&&abs(x+(atTop-z)*ray.x)<1.04+atrium*.93)col=wallTint*.91;
      if(p.y<top&&(p.y>top-.08||mode>.5||abs(a-.93)<.046)){
        col=mix(trim,ink,.21+.33*step(p.y,.13));
        if(mode>.5)col+=brass*edge74(p.y-top+.14,.013,aa);
      }
      if(a<.31&&abs(p.y-top-.294)<.185)col=ink+vec3(.035,.087,.108)*choice;
      if(a<.035&&p.y>top&&p.y<top+.16)col=ink;
    }
  }
  vec3 tint=mix(vec3(.79,.87,1.),vec3(1.,.805,.577),seed);
  // Transmitted radiance only. Keep the PBR lobe and sky reflection separate.
  float daylight74=clamp(day,0.,1.);
  float cosine74=clamp(facing,0.,1.);
  float fresnel74=.045+.955*pow(1.-cosine74,5.);
  float far74=smoothstep(6.,118.,length(pos-cameraPosition));
  float contrast74=(1.-.44*daylight74)*(1.-.33*far74)*(.64+.36*cosine74);
  vec3 room74=mix(wallTint*.59,col,contrast74);
  float transmission74=(1.-fresnel74)*(1.-.22*far74)*mix(1.,.31,daylight74);
  return room74*mix(tint,vec3(.88,.95,1.),daylight74*.74)*transmission74;
}
`;

export const afterHours74={value:0};
// Real-time glass in the V6 imported blocks and scaled V7 cabinet backs.
export function addRoom74(shader,day,mode,mask='true'){
  shader.uniforms.roomSun74=day;shader.uniforms.roomLate74=afterHours74;
  shader.fragmentShader=rooms74+'\nuniform float roomSun74,roomLate74;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(${mask}){
      vec3 p74=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec3 n74=inverseTransformDirection(normalize(vNormal),viewMatrix);
      float dist74=length(vViewPosition);
      if(abs(n74.y)<.24&&dist74<136.){
        vec3 eye74=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        float day74=clamp(roomSun74,0.,1.);
        float mode74=${mode};
        float height74=mode74>1.5?13.:mode74>.5?3.09:3.42;
        float y74=mod(p74.y-.70,height74);
        float floor74=floor((p74.y-.70)/height74);
        float use74=mode74>.5?1.:.11+.89*smoothstep(.28,.67,noise74(vec2(floor74,floor(dot(n74.xz,p74.xz)*.5))));
        if(mode74<.5){
          float leave74=noise74(vec2(floor74+4.,floor(dot(n74.xz,p74.xz)*.3)));
          use74*=1.-.91*smoothstep(leave74,leave74+.11,.61*roomLate74);
        }
        float view74=smoothstep(.02,.60,dot(n74,eye74))*(1.-smoothstep(69.,136.,dist74));
        vec3 interior74=space74(p74,eye74,n74,y74,height74,mode74,day74);
        vec3 transmitted74=interior74*mix(.22+use74*1.08,mode74>.5?.88:.55,day74);
        // Do not replace the front surface with the room, even head-on.
        float rim74=pow(1.-clamp(dot(n74,eye74),0.,1.),5.);
        vec3 surface74=max(outgoingLight-totalEmissiveRadiance,vec3(0.));
        vec3 spec74=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
        float reflect74=mix(mix(.38,.67,day74),1.,rim74);
        vec3 glass74=surface74*reflect74+spec74*(1.-reflect74);
        outgoingLight=mix(outgoingLight,glass74+transmitted74,view74);
      }
    }
    #include <opaque_fragment>`);
}
