// P3, local-space architecture. All sampled colours are linear.
uniform sampler2D pAtlas;
uniform sampler2D pStone;
uniform sampler2D pRough;
uniform sampler2D pSign;
uniform float pSun;
uniform float pDusk;
uniform float pWeather;
uniform sampler2D pBrick;
uniform sampler2D pSmall;
uniform vec2 pTile;
uniform float pLoaded;
varying float pTag;
uniform float pBase;
uniform float pDistance;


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
#ifndef PACKED_FAR
uniform sampler2D pRooms7;
uniform float pIndoor7,pTurn7;
uniform vec2 pPaint7;
vec3 roomSample7(vec2 f,vec3 eye,vec3 n,float r,float depth){
 float cr=cos(pTurn7),sr=sin(pTurn7);
 vec3 e=vec3(cr*eye.x-sr*eye.z,eye.y,cr*eye.z+sr*eye.x);
 vec2 offset=vec2(dot(cross(vec3(0.,1.,0.),n),e),-e.y)*vec2(.254,.142)/max(.32,dot(e,n));
 vec2 d=(.5-sign(offset)*(f-.5))/max(abs(offset),vec2(.0001));
 float l=min(1.,min(d.x,d.y));
 vec2 uv7=.5+(f-.5+l*offset)/(1.+.55*l);uv7.y=1.05-uv7.y;
 float idx=floor(r*16.);
 vec2 at=(vec2(mod(idx,4.),floor(idx/4.))+clamp(uv7,.017,.983))*.25;
 return textureLod(pRooms7,at,clamp(log2(max(1.,depth)*.135),0.,4.8)).rgb;
}
#endif
void surfaceP1(out vec3 alb,out float rough,out float metal,out vec3 emission,vec3 view7){
 float night=1.-smoothstep(.03,.76,pSun);
 float wet=clamp(pWeather,0.,1.);
 vec3 no=normalize(pn);
 vec3 ab=abs(no);
 float side=step(ab.x,ab.z);
 float t=mix(ps.z*sign(no.x),ps.x*sign(-no.z),side);
 vec2 wall=vec2(t,ps.y);
 emission=vec3(0.);
 float pSeed=mod(floor(abs(pTag)+.5),1000.);
 float id=floor(abs(pTag)*.001);
 if(pTag>0.){
  vec3 raw;
  #ifdef PACKED_FAR
    raw=texture2D(pAtlas,pt).rgb;
  #else
    vec2 atlasUV=(pTile+(4.+248.*pt)/256.)/12.;
    raw=mix(texture2D(pSmall,atlasUV).rgb,texture2D(pAtlas,pt).rgb,pLoaded);
  #endif
  float photoL=dot(raw,vec3(.23,.62,.15));
  #ifdef PACKED_FAR
   const float nearMix=0.;
  #else
   float nearMix=1.-smoothstep(276.,300.,pDistance);
  #endif
  float seed=hashP1(vec2(pSeed,2.));
  float wallFace=1.-smoothstep(.32,.72,ab.y);
  float floorSize=mix(2.95,3.84,hashP1(vec2(pSeed,10.)));
  float baySize=mix(1.14,1.96,seed);
  #ifndef PACKED_FAR
  float style7=pPaint7.x;
  if(style7>=0.&&id==0.){
   float family=mod(style7,3.);
   baySize*=mix(1.,.87+.22*family,nearMix);
   floorSize*=mix(1.,.94+.062*mod(floor(style7/3.),3.),nearMix);
  }
  #endif
  vec2 g=vec2(t/baySize+.5,(ps.y-pBase)/floorSize+.09);
  float day=clamp(pSun,0.,1.);
  vec2 ij=floor(g);vec2 uv=fract(g);
  float W=max(fwidth(g.x),fwidth(g.y));
  #ifdef PACKED_FAR
   // Exactly the opaque far result for fully subpixel window grids.
   // No contribution from the near lobe or from the per-window lighting.
   if(W>=1.8&&id!=7.&&id!=8.&&id!=9.&&id!=12.&&id!=13.&&id!=14.&&id!=15.){
     alb=raw;metal=id==3.?.62:.08;rough=id==3.?.30:.66;
     float room=hashP1(floor(vec2(t*.076,ps.y*.122))+pSeed);
     float block=step(.52,room)*wallFace*step(.57,1.-photoL);
     vec3 lamp=mix(vec3(.94,.68,.42),vec3(.41,.65,1.),hashP1(vec2(pSeed,7.)));
     emission=night*(vec3(.004,.009,.018)+alb*.111+lamp*(.018+.105*block)*wallFace)+alb*.064*day;
     return;
   }
  #endif
  float sharp=1.-smoothstep(.32,.86,W);
  float h=hashP1(vec2(ij.y,pSeed+side*11.));
  float unit=hashP1(vec2(floor(ij.x/3.)+pSeed*25.,ij.y+side*7.));
  float variation=hashP1(ij+vec2(side*67.0,pSeed*2.));
  float on=step(.52+seed*.12,unit*.48+h*.38+variation*.22)*step(.23,h);
  vec3 tube=mix(vec3(1.,.675,.365),vec3(.58,.77,1.),smoothstep(.21,.63,hashP1(vec2(ij.y+side,71.+pSeed))*.54+.23*unit+.23*seed));
  float frame=max(mullion(g.x,.033),mullion(g.y,.023));
  float bars=max(frame,(1.-smoothstep(.11,.145,uv.y))*.54*sharp);
  float blind=1.-step(.58+.41*unit,uv.y)*.48*sharp;
  float win=(1.-bars)*mix(.72,smoothstep(.13,.21,uv.y)*(1.-smoothstep(.93,.98,uv.y)),sharp);
  float opaque=clamp((1.-wallFace)+smoothstep(.145,.47,photoL)*.88,0.,1.);
  vec3 tint=mix(vec3(.045,.121,.131),vec3(.112,.169,.241),seed);
  vec3 stone=mix(vec3(.165,.166,.16),vec3(.51,.49,.43),seed);
  #ifndef PACKED_FAR
  if(style7>=0.&&id==0.){
   vec3 scale7=cos(vec3(.07,2.9,4.9)+style7*2.39+pPaint7.y*.79);
   float old7=float(pPaint7.y==2.||pPaint7.y==6.||pPaint7.y==8.||pPaint7.y==10.||pPaint7.y==15.);
   tint*=vec3(.99,1.04,1.02)+.244*scale7;
   stone*=vec3(.98,.95,.935)+scale7*.166+vec3(.08,.04,-.045)*old7;
   bars=max(bars,.74*sharp*old7*(1.-smoothstep(.16,.29,uv.y)));
   bars=max(bars,.77*sharp*step(1.5,mod(style7,3.))*mullion(g.x*.333,.047));
   win*=1.-.8*bars;
  }
  #endif
  vec3 pane=tint*(.55+.4*h+.25*variation+min(.6,photoL));
  vec3 arch=mix(pane,mix(stone,raw,.43),opaque);
  arch=mix(arch,vec3(.21,.225,.245),bars*(1.-opaque)*.64);
  float light=(1.-opaque)*win;
  if(id==0.){
    float bayShade=smoothstep(.050,.19,uv.x)*(1.-smoothstep(.84,.99,uv.x));
    float facing=clamp(.48+.42*no.z-.18*no.x,0.,1.);
    vec3 silver=vec3(.26,.31,.346)*(.71+.47*facing);
    float rail=max(frame,.90*mullion((g.y-.17),.017));
    vec3 lining=mix(arch*(.77+.24*bayShade+.083*variation),silver,rail);
    arch=mix(arch,lining,sharp*wallFace);
    light*=mix(1.,(.32+.68*bayShade)*(1.-rail),sharp);
  }
  #ifndef PACKED_FAR
  if(id==0.&&style7>=0.){
   float dist73=(1.-smoothstep(148.,282.,pDistance))*wallFace*sharp;
   float d73=pPaint7.y;
   float course73=1.-smoothstep(.04,.27,uv.y);
   float fins73=mullion(g.x*.5,.048);
   float cassette73=mullion(ps.y*2.91,.036);
   vec3 base73=stone;
   float join73=0.;
   if(d73==2.||d73==6.||d73==8.||d73==10.||d73==15.){
    float tile73=max(mullion(t*4.,.044),mullion(ps.y*6.,.073));
    base73=mix(vec3(.41,.322,.221),vec3(.446,.524,.498),fract(style7*.274))*(1.-.29*tile73);
    join73=max(course73,.72*mullion(g.x/3.,.054));
   }else if(d73==11.||d73>=13.){
    base73=mix(vec3(.36,.379,.362),vec3(.198,.355,.367),seed);
    join73=max(course73*.83,mullion(g.x/4.,.078));
   }else if(d73==12.){
    base73=mix(vec3(.367,.273,.184),vec3(.54,.49,.405),seed);
    join73=max(course73,.48*fins73);
   }else{
    base73=mix(vec3(.084,.147,.173),vec3(.31,.34,.367),seed);
    join73=max(fins73,course73*.77);
   }
   float fill73=dist73*join73;
   arch=mix(arch,base73*(.83+.24*variation)*(1.-cassette73*.16),fill73);
   light*=1.-fill73;
  }
  #endif
  // Model-specific cladding, no window light on civic roofs or historic masonry.
  if(id==11.){
    float rib=max(mullion(t/1.34,.052),mullion(ps.y/3.45,.029));
    vec3 cool=vec3(.116,.202,.25)*(.78+.27*photoL+.25*variation);
    arch=mix(mix(cool,raw,.27),vec3(.39,.48,.5),rib*.77);
    light=win*wallFace*(1.-rib)*.85;
    opaque=mix(.28,1.,1.-wallFace);
  }else if(id==12.){
    arch=mix(raw,vec3(.105,.129,.132),.55);
    light=0.;opaque=.75;
  }else if(id==13.||id==14.||id==15.){
    vec3 coat=id==13.?vec3(.59,.428,.256):id==14.?vec3(.39,.455,.48):vec3(.44,.392,.347);
    arch=mix(raw,coat,.4*smoothstep(.035,.26,photoL));
    opaque=clamp(opaque+.26,.38,1.);light*=.41;
  }else if(id==16.){
    arch=mix(mix(raw,vec3(.10,.198,.254),.42),vec3(.61,.58,.49),max(frame,.46*mullion(ps.y/3.,.072)));
  }else if(id==1.){
   float fins=mullion(t/1.13,.046);
   arch=mix(mix(pane,vec3(.14,.27,.35),.34),vec3(.40,.47,.5),fins*.75);
   light*=1.-fins;
  }else if(id==2.){
   vec2 roundCell=vec2(t/1.55,ps.y/2.05);
   float a=length(fract(roundCell)-.5);
   float holes=mix(.21,1.-smoothstep(.226,.289,a),sharp)*wallFace;
   arch=mix(vec3(.52,.514,.48)*(.86+.18*photoL),vec3(.037,.064,.082),holes);
   opaque=1.-holes;light=holes;
  }else if(id==3.){
   arch=mix(raw,vec3(.49,.53,.55),.21);
   light*=.60;opaque=clamp(opaque+.2,0.,1.);
  }else if(id==4.){
   arch=mix(mix(pane,vec3(.047,.073,.093),.54),vec3(.325),frame*.75);
  }else if(id==5.){
   float rim=mullion(t/1.91,.048);
   arch=mix(mix(pane,raw,.31),vec3(.46,.40,.28),rim*.64);
   light*=1.-rim;
  }else if(id==7.){
   vec3 fired=texture2D(pBrick,wall*.39).rgb;
   float masonry=step(.031,raw.r-raw.b);
   arch=mix(mix(raw,vec3(.56,.55,.49),smoothstep(.19,.43,photoL)*.60),fired*vec3(1.09,.82,.70),masonry*.58);
   arch*=.93+.13*texture2D(pRough,wall*.36).g;
   light=0.;opaque=1.;
  }else if(id==6.||id==8.||id==9.){
   float enamel=smoothstep(.085,.30,photoL);
   vec3 accent=id==8.?vec3(.51,.353,.232):vec3(.57,.63,.644);
   arch=mix(raw,mix(vec3(.05,.117,.15),accent,enamel),.53);
   light*=.24;opaque=max(enamel,1.-wallFace);
  }
  arch=mix(arch,raw,id==0.?mix(.075,.21,smoothstep(40.,180.,pDistance)):.20);
  alb=mix(raw,arch,nearMix);
  float steelBand=frame*wallFace*sharp*(1.-opaque);
  if(id==7.||id==12.||id>=13.)steelBand=0.;
  metal=mix(.08,mix(.014,.89,steelBand),nearMix);
  rough=mix(.66,mix(.168,.565,opaque)-.049*wet,nearMix);
  if(id==3.){metal=.62;rough=.30;}
  float occupation=on*(.21+.47*variation);
  float lit=mix(.112,occupation,smoothstep(.09,.81,sharp));
  emission=night*tube*light*blind*lit;
  #ifndef PACKED_FAR
   float detail7=pIndoor7*(1.-smoothstep(92.,183.,pDistance))*sharp;
   if(detail7>.001&&light>.002&&wallFace>.01){
    vec3 interior7=roomSample7(vec2(uv.x,(uv.y-.15)*1.21),view7,no,hashP1(ij+vec2(pSeed,37.)),pDistance);
    vec3 mixed7=mix(vec3(.55,.71,.89),tube,.65);
    vec3 render7=interior7*mixed7*light*blind*(.082+night*(.078+on*(.94+.48*variation)));
    emission=mix(emission,render7,detail7);
   }
  #endif
  if(id==11.)emission+=night*wallFace*mullion(t/8.04,.011)*vec3(.04,.087,.114);
  if(id==1.)emission+=night*mullion(t/4.52,.012)*wallFace*vec3(.066,.081,.092);
  if(id==12.)emission+=night*wallFace*vec3(.074,.136,.151)*(.48+.22*sin(.32*ps.y+t*.068));
  if(id==16.)emission+=night*mullion(ps.y/8.2,.018)*vec3(.104,.062,.025)*wallFace;
  if(id==6.||id==14.)emission+=night*ab.y*alb*vec3(.064,.080,.103);
  if(id==13.)emission+=night*wallFace*vec3(.105,.062,.025)*(.25+.75*photoL);
  if(id==15.)emission+=night*vec3(.12,.043,.023)*mullion(ps.y/5.,.038)*wallFace;
  emission+=night*(.074*alb+vec3(.002,.005,.012));
  if(id==5.&&ps.y>151.)emission+=night*vec3(.091,.158,.24);
  if(id==6.||id==8.||id==9.)emission+=night*vec3(.074,.089,.11)*opaque;
  if(id==7.)emission+=night*vec3(.33,.214,.132)*alb;
  if(id==11.&&ps.y>201.)emission+=night*vec3(.07,.119,.18)*smoothstep(201.,222.,ps.y);
  if(id>=13.&&id<=15.)emission+=night*alb*vec3(.24,.203,.182);
  emission+=alb*.053*day;
  #ifdef PACKED_FAR
   // Thin steel and window grids become subpixel across the water. Average their
   // contribution with distance while retaining the source image and silhouette.
   float distant=smoothstep(.65,1.8,W);
   float room=hashP1(floor(vec2(t*.076,ps.y*.122))+pSeed);
   float block=step(.52,room)*wallFace*step(.57,1.-photoL);
   if(id!=7.&&id!=8.&&id!=9.&&id!=12.&&id!=13.&&id!=14.&&id!=15.){
    vec3 lamp=mix(vec3(.94,.68,.42),vec3(.41,.65,1.),hashP1(vec2(pSeed,7.)));
    emission=mix(emission,night*(vec3(.004,.009,.018)+alb*.111+lamp*(.018+.105*block)*wallFace)+alb*.064*day,distant);
   }
  #endif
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
  #ifndef PACKED_FAR
  if(pIndoor7>.5&&pDistance<125.){
   vec3 room7=roomSample7(fract(vec2(a,ps.y/3.1)),view7,no,hashP1(room+vec2(pSeed,7.)),pDistance);
   emission=mix(emission,(1.-line)*room7*(.132+night*mix(.32,1.17,v)),1.-smoothstep(62.,125.,pDistance));
  }
  #endif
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
  }else if(kind>7.5){
  float edge=mullion(t*6.3,.114);
  float frost=mullion(ps.y*1.56,.022);
  vec3 body=mix(vec3(.096,.063,.039),vec3(.057,.085,.094),step(.5,hashP1(vec2(pSeed,12.))));
  alb=body*(.84+gran*.32)*(1.-edge*.52);
  rough=.42+.23*gran;metal=.43;
  emission=vec3(.37,.215,.071)*frost*(.19+night*.81);
 }else{metal=.73;rough=.24+.13*gran;}
 alb*=ao;
 emission+=alb*(.065+.05*night);
}
