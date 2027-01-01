// P1, local-space architecture. All sampled colours are linear.
uniform sampler2D pAtlas;
uniform sampler2D pStone;
uniform sampler2D pRough;
uniform sampler2D pSign;
uniform float pSun;
uniform float pDusk;
uniform float pWeather;
uniform float pSeed;
uniform float pBase;
uniform float pDistance;
uniform vec3 pGlass;
uniform float pIsTower;
uniform float pDetail;
varying vec3 ps;
varying vec3 pn;
varying vec2 pt;
varying vec4 pf;
float hashP1(vec2 p){
 vec3 h=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 h+=dot(h,h.yzx+33.33);
 return fract((h.x+h.y)*h.z);
}
float mullion(float s,float width){
 float w=max(.001,fwidth(s));
 return (1.-smoothstep(width-.48*w,width+.55*w,abs(fract(s+.5)-.5)))*(1.-smoothstep(.22,.80,w));
}
void surfaceP1(out vec3 alb,out float rough,out float metal,out vec3 emission,vec3 view74,vec3 pos74,vec3 norm74){
 float night=1.-smoothstep(.03,.76,pSun);
 float wet=clamp(pWeather,0.,1.);
 vec3 no=normalize(pn);
 vec3 ab=abs(no);
 float side=step(ab.x,ab.z);
 float t=mix(ps.z*sign(no.x),ps.x*sign(-no.z),side);
 vec2 wall=vec2(t,ps.y);
 emission=vec3(0.);
 if(pIsTower>.5){
  vec3 raw=texture2D(pAtlas,pt).rgb;
  float photoL=dot(raw,vec3(.23,.62,.15));
  float trim=step(.5,ab.y);
  float isBoc=1.-step(.5,pSeed);
  float nearMix=1.-smoothstep(276.,300.,pDistance);
  float slabH=mix(3.35+mod(pSeed,4.)*.18,2.59,isBoc);
  vec2 wallUV=vec2(t/(1.49+mod(pSeed,3.)*.15)+.5,(ps.y-pBase)/slabH);
  vec2 cell=floor(wallUV);
  vec2 sub=fract(wallUV);
  float frame=max(mullion(wallUV.x,.026),mullion(wallUV.y,.020));
  float top=1.-smoothstep(.05,.08,sub.y);
  float slab=1.-smoothstep(.095,.14,sub.y);
  float fleck=hashP1(vec2(floor(cell.x/3.)+pSeed*30.+side*7.,cell.y));
  float work=hashP1(cell+vec2(pSeed*35.21,side*79.3));
  float floorId=hashP1(vec2(cell.y,pSeed+side*5.));
  float show=(1.-trim)*step(.08,ps.y-pBase);
  float bay=smoothstep(.12,.21,sub.y)*(1.-smoothstep(.9,.975,sub.y));
  float lines=1.-smoothstep(.20,.68,max(fwidth(wallUV.x),fwidth(wallUV.y)));
  slab=mix(.12,slab,lines);bay=mix(.72,bay,lines);
  float lit=step(.54+.08*isBoc,fleck*.56+work*.27+floorId*.34)*step(.17,floorId);
  vec3 indoor=mix(vec3(1.,.64,.31),vec3(.56,.80,1.),smoothstep(.22,.64,hashP1(cell*.252+vec2(pSeed,1.))));
  indoor=mix(indoor,vec3(.88,.95,1.),.22);
  float blind=1.-step(max(.56,.986-work*.35),sub.y)*.43*lines;
  vec3 glass=pGlass*(.59+.37*work+.16*floorId)*(.78+min(photoL,.7));
  glass+=vec3(.019,.027,.039)*pSun+vec3(.006,.011,.018)*night;
  glass=mix(glass,pGlass*.4,slab*.82);
  vec3 opaque=mix(vec3(.095,.105,.106),vec3(.46,.48,.47),smoothstep(.1,.63,photoL));
  float rail=clamp(frame*.96+slab*.24,0.,1.);
  float structural=smoothstep(.24,.58,photoL)*.70;
  structural=mix(structural,smoothstep(.145,.375,photoL),isBoc);
  structural=max(structural,trim);
  // Five measured modules across the 165.8 m high front. Keep the sloping roof on its own atlas.
  vec2 span=vec2(t/33.36+.5,(ps.y-19.35)/33.16);
  float crossBar=max(mullion(span.y-span.x,.023),mullion(span.y+span.x,.023));
  float facePlane=step(.98,max(ab.x,ab.z))*step(16.42,max(abs(ps.x),abs(ps.z)));
  float truss=max(crossBar,mullion(span.x,.021))*isBoc*facePlane*step(19.24,ps.y)*step(ps.y,185.4);
  structural=max(structural,truss);
  vec3 panel=mix(glass,opaque,structural);
  panel=mix(panel,vec3(.19,.21,.22),rail*.78);
  panel=mix(panel,vec3(.57,.61,.62),truss);
  alb=mix(raw*(.87+.13*pSun),panel,nearMix);
  float glazing=show*(1.-structural)*(1.-rail);
  rough=mix(.67,mix(.47,.18,glazing)-wet*.04,nearMix);
  metal=mix(.09,mix(.013,.895,max(rail,truss)),nearMix);
  emission=show*bay*lit*indoor*blind*night*(1.-structural)*(1.-rail)*(.32+work*.66);
  emission+=night*(isBoc*vec3(.46,.63,.83)*structural*.90+vec3(.003,.009,.016));
  if(pDistance<145.&&glazing>.01){
    float vis74=(1.-smoothstep(72.,145.,pDistance))*glazing*bay*smoothstep(.04,.6,dot(view74,norm74));
    emission=mix(emission,space74(pos74,view74,norm74,sub.y*slabH,slabH,0.,pSun)*mix(.13+lit,.52,pSun),vis74);
    alb*=1.-.62*vis74*(1.-.52*clamp(pSun,0.,1.));
  }
  emission+=.062*raw*pSun;
  return;
 }
 float kind=pf.w;
 vec3 stone=texture2D(pStone,pt*.22).rgb;
 float gran=texture2D(pRough,pt*.22).g;
 vec3 paint=pow(max(pf.xyz,vec3(.001)),vec3(2.2));
 metal=.03;rough=.75;alb=paint;
 float ao=mix(.57,1.,smoothstep(.1,1.35,ps.y));
 if(kind<.5){
  vec2 tile=wall/vec2(1.55,.82);
  float seam=max(mullion(tile.x,.004),mullion(tile.y,.007));
  alb=paint*clamp(.80+stone*.58,.64,1.19)*(1.-seam*.53);
  rough=.39+.37*gran;
 }else if(kind<1.5){
  metal=.74;rough=.28+.14*gran;
 }else if(kind<2.5){
  float a=t/1.32;
  float line=mullion(a,.026);
  vec2 room=floor(vec2(a,ps.y/3.1));
  float v=hashP1(room+pSeed);
  alb=paint*(1.-line*.64);metal=mix(.012,.84,line);rough=.15+.16*line;
  emission=night*(1.-line)*mix(vec3(.14,.18,.26),vec3(.36,.23,.11),v)*step(.31,v);
  if(pDistance<125.&&abs(norm74.y)<.22){
   float vis74=(1.-line)*(1.-smoothstep(62.,125.,pDistance))*smoothstep(.04,.5,dot(view74,norm74));
   vec3 room74=space74(pos74,view74,norm74,mod(ps.y,3.1),3.1,1.,pSun);
   emission=mix(emission,room74*(.61+.51*night),vis74);
   alb*=1.-.77*vis74*(1.-.52*clamp(pSun,0.,1.));
  }
 }else if(kind<3.5){
  emission=paint*(.46+night*2.45);rough=.34;
 }else if(kind<4.5){
  alb=texture2D(pSign,pt).rgb;
  emission=alb*(.20+night*1.24);rough=.42;metal=.05;
 }else if(kind<5.5){
  vec2 pavement=ps.xz/vec2(1.06,.62);
  float edge=max(mullion(pavement.x,.006),mullion(pavement.y,.007));
  alb=paint*(.57+stone*.90)*(1.-.58*edge);
  rough=.58+gran*.30-wet*.4;
 }else if(kind<6.5){
  emission=paint*(.13+night*.76);rough=.62;
 }else{metal=.73;rough=.24+.13*gran;}
 alb*=ao;
 emission+=alb*(.065+.05*night);
}
