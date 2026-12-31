// Metre-based extrusions. Per-vertex finish channels share the incoming kit's PBR shader.
export function joinery(T,nodes,civic){
 const black=0x34393a,oak=0xb98652,bronze=0xbd9354,silver=0xb5bbbf,stone=0xc1bcb2,glass=0x345060,ivory=0xf4ead6,warm=0xffcf88,ice=0xd6f3ff,pi=Math.PI,{cos,sin}=Math;
 let P=[],N=[],C=[],U=[],F=[],I=[];
 function end(id){
  const g=new T.BufferGeometry();
  for(const [k,v,d]of [['position',P,3],['normal',N,3],['color',C,3],['uv',U,2],['uv1',F,2]])g.setAttribute(k,new T.Float32BufferAttribute(v,d));
  g.setIndex(I);g.computeBoundingSphere();nodes.set(id,{geometry:g,matrixWorld:new T.Matrix4()});
  P=[];N=[];C=[];U=[];F=[];I=[]
 }
 const cache=new Map();
 function vertex(p,n,u,v,c,k){
  if(!cache.has(c))cache.set(c,new T.Color(c).toArray());
  P.push(...p);N.push(...n);C.push(...cache.get(c));F.push(k/8,0);U.push(u,v)
 }
 function B(k,c,x,y,z,w,h,d,b=.012,ax=0){
  const r=Math.min(w*.28,d*.28,b),a=w*.5,l=d*.5,m=h*.5;
  const pts=r?[[a-r,l],[-a+r,l],[-a,l-r],[-a,-l+r],[-a+r,-l],[a-r,-l],[a,-l+r],[a,l-r]]:[[a,l],[-a,l],[-a,-l],[a,-l]];
  const rot=(X,Y,Z)=>[X,Y*cos(ax)-Z*sin(ax),Y*sin(ax)+Z*cos(ax)];
  const pos=(X,Y,Z)=>{const t=rot(X,Y,Z);return [x+t[0],y+t[1],z+t[2]]};
  for(let j=0;j<pts.length;j++){
   const [u,v]=pts[j],[s,t]=pts[(j+1)%pts.length],len=Math.hypot(s-u,t-v),n=rot((t-v)/len,0,(u-s)/len),i=P.length/3;
   for(const [xx,zz,yy]of [[u,v,-m],[u,v,m],[s,t,m],[s,t,-m]]){
    const ink=k===7&&j===0;
    vertex(pos(xx,yy,zz),n,ink?.5+xx/w:((xx-u)*(s-u)+(zz-v)*(t-v))/len,ink?.5-yy/h:yy+m,c,k===7&&!ink?1:k)
   }
   I.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const side of [-1,1]){
   const i=P.length/3;
   for(const [xx,zz]of pts)vertex(pos(xx,m*side,zz),rot(0,side,0),xx,zz,c,k===7?1:k);
   for(let j=1;j<pts.length-1;j++)I.push(i,i+j+(side>0?1:0),i+j+(side>0?0:1))
  }
 }
 function turn(k,c,x,y,z,rings,count=10){
  for(let i=0;i<rings.length-1;i++){
   const [y0,r0]=rings[i],[y1,r1]=rings[i+1],l=Math.hypot(y1-y0,r1-r0);
   for(let j=0;j<=count;j++){
    const t=2*pi*j/count,A=sin(t),D=cos(t),b=P.length/3;
    for(const [dy,r]of [rings[i],rings[i+1]])vertex([x+A*r,y+dy,z+D*r],[A*(y1-y0)/l,(r0-r1)/l,D*(y1-y0)/l],t*Math.max(r0,r1),dy,c,k);
    if(j)I.push(b-2,b,b+1,b-2,b+1,b-1)
   }
  }
 }
 const pipe=(c,x,y,z,r,h,n=10)=>turn(1,c,x,y,z,[[0,0],[0,r],[h,r],[h,0]],n);
 B(10,glass,0,1.615,.148,3.014,2.166,.023,.004);
 end('recess74');
 for(let j=0;j<12;j++){
  const m=[0x406759,0x8c4d39,0xb46e32,0x2a3e48,0x37343f,0x80362c,0x23292c,0x346c66,0x805646,0x736b5c,0x2d454f,0xb2b1a0][j],cap=[8,2,8,1,1,2,3,8,2,2,1,3][j];
  const trim=[1,3,5,6,10].includes(j)?bronze:silver;
  for(const a of [-1,1]){
   const X=1.78*a;
   B(cap,m,X,1.57,.398,.304,3.16,1.19,.036);B(3,stone,X,.14,.426,.354,.297,1.225,.034);
   if(j===6||j===10){
    for(let i=-1;i<=1;i++)pipe(trim,X+i*.087,.31,1.016,.031,2.78,8);
    B(5,warm,X,2.13,1.058,.046,.84,.036)
   }else if(j===7){
    pipe(bronze,X,.22,1.055,.054,3.66);
    for(const y of [.34,1.47,2.91])pipe(black,X,y,1.055,.071,.057);
   }else if(j===8||j===9){
    for(let i=0;i<13;i++)B(2,oak,X,.432+i*.207,1.031,.268,.164,.069,.016)
   }else{
    B(1,trim,X,1.68,1.008,.18,2.83,.067);B(1,j===11?glass:ivory,X,1.68,1.05,.067,2.71,.026,.005)
   }
   B(1,black,1.36*a,3.16,.8,.087,.136,1.56);B(5,j===3||j===11?ice:warm,1.37*a,3.076,1.216,.22,.024,.09,.01)
  }
  B(1,black,0,3.172,.75,3.96,.143,1.84,.032);
  const Z=j<6?1.37:1.02;
  B(cap,m,0,3.68,.5*Z,3.915,.917,Z,.035);B(1,trim,0,4.128,.66,3.96,.086,1.5);
  B(1,trim,0,3.252,Z+.01,3.91,.065,.074);B(7,m,0,3.696,Z+.019,3.72,.83,.049,.005);
  if(j===0||j===2||j===5){
   for(let i=0;i<11;i++){
    const c=i%2===0?m:ivory,X=(i-5)*.353;
    B(9,c,X,4.067,1.774,.353,.048,1.053,.002,.32);B(9,c,X,3.794,2.265,.353,.226,.038,.007)
   }
   B(1,black,0,3.879,2.219,3.934,.053,.06)
  }else if(j===6||j===10){
   for(let i=0;i<3;i++)B(1,i===1?bronze:black,0,4.187+.085*i,.742,3.94-.41*i,.101,1.233-.15*i);
   B(5,warm,0,3.077,1.406,3.25,.045,.04)
  }else if(j===7){
   for(let t=-6;t<=6;t++)B(1,m,t*.312,4.244,1.323,.31,.067,1.57,.009,.141);
   B(8,m,0,4.095,2.136,4.018,.187,.12)
  }else if(j===8){
   for(const x of [-1.49,1.49]){
    pipe(black,x,2.74,1.544,.02,.445);
    turn(5,0xffb377,x,2.49,1.544,[[0,.076],[.09,.154],[.35,.168],[.465,.065]],10);
    for(const y of [2.48,2.932])pipe(black,x,y,1.544,.083,.05)
   }
   B(2,oak,0,4.197,1.131,3.976,.174,1.428)
  }else{
   for(let i=-3;i<=3;i++)B(j===9?2:1,j===9?oak:trim,i*.52,4.162,1.25,.043,.075,1.02,.005);
   B(4,glass,0,4.229,1.244,3.94,.054,1.13);B(5,j===1?warm:ice,0,3.057,1.28,2.24,.028,.045,.005)
  }
  end('shop73'+j)
 }
 for(let j=0;j<5;j++){
  const c=[ivory,stone,bronze,silver,oak][j];
  B(j===4?2:3,c,0,0,.27,3.66,.134,.86,.016);B(1,j===0?bronze:black,0,.07,.68,3.69,.078,.063);
  if(j===0||j===4){
   for(let i=-4;i<=4;i++)B(1,j===0?black:bronze,i*.423,.507,.61,.04,.915,.041,.007);
   B(j===4?2:1,c,0,.962,.611,3.59,.064,.079);
   for(const s of [-1,1])B(1,black,s*1.696,.957,.278,.062,.061,.72);
   for(let i=0;i<3;i++)B(1,silver,0,.23+.21*i,.581,3.45,.027,.027,0)
  }else if(j===1){
   for(let i=-3;i<=3;i++)B(1,silver,i*.52,-.081,.35,.03,.086,1.02,.004);
   B(5,ice,0,-.137,.59,2.96,.034,.056);B(4,glass,0,.109,.39,3.57,.067,.971)
  }else if(j===2){
   for(let i=-5;i<=5;i++)B(1,bronze,i*.32,.653,.38,.058,1.29,.54,.012);
   B(1,black,0,1.328,.265,3.53,.073,.69)
  }else{
   for(let i=0;i<7;i++)B(1,i%2?stone:silver,0,.209+i*.135,.391,3.47,.05,.42,.01,.32);
   for(const s of [-1,1])B(1,black,1.704*s,.59,.253,.064,1.22,.5)
  }
  end('bay73'+j)
 }
 for(const s of [-1,1]){
  const x=s*.104;pipe(s>0?silver:0x817566,x,0,.116,.056,3.47);
  for(const y of [.2,1.65,3.07]){pipe(black,x,y,.116,.075,.069);B(1,silver,x,y+.031,.002,.102,.042,.172)}
 }
 B(1,black,0,3.49,.107,.53,.1,.455);end('drain73');
 B(3,stone,0,.138,0,2.53,.296,2.24,.042);
 turn(1,silver,0,.27,0,[[0,.76],[.12,.89],[1.47,.89],[1.55,.8],[1.65,.24],[1.73,.24],[1.73,0]],20);
 for(let j=0;j<4;j++)pipe(black,0,.53+j*.347,0,.905,.047,20);
 for(let i=0;i<2;i++)pipe(black,.88+i*.26,.22,.545,.029,1.75);
 for(let i=0;i<6;i++)B(1,silver,1,.33+i*.27,.55,.27,.031,.046);
 end('tank73');
 B(3,stone,0,0,.024,1.57,.56,.2);B(7,0x234138,0,0,.14,1.48,.39,.049);
 B(1,black,0,.316,.146,1.64,.097,.39);B(5,warm,0,.26,.264,1.32,.024,.054);end('plate73');
 for(const s of [-1,1]){
  B(1,silver,0,1.44,s*1.849,.123,3.32,.091);B(1,black,0,3.173,s*1.786,.22,.139,.42);B(5,ice,0,1.48,s*1.901,.035,2.97,.027)
 }
 B(1,black,0,-.288,0,.39,.135,3.99);B(5,warm,0,-.368,0,.31,.036,2.91);end('brace73');
 B(3,stone,0,.124,0,.683,.265,.683,.045);pipe(black,0,.25,0,.152,.854);
 turn(1,bronze,0,1.09,0,[[0,.15],[.07,.253],[.153,.241],[.174,.181]]);turn(5,warm,0,1.261,0,[[0,.172],[.296,.172]],16);pipe(black,0,1.556,0,.235,.098);
 for(let i=0;i<4;i++)pipe(black,.17*cos(pi*.5*i),1.26,.17*sin(pi*.5*i),.016,.33,6);
 end('quay73');
 B(3,stone,0,.092,0,1.82,.204,1.07,.057);B(8,0x788779,0,.346,0,1.86,.417,1.11,.048);
 B(3,stone,0,.578,0,1.93,.111,1.18,.034);B(2,0x503925,0,.638,0,1.74,.026,.976,.024);end('bed73');
 // V7.4 · alley display cases, exhaust louvres, roof marker with a deep mounting sleeve.
 {
  const teal=0x335552;
  B(3,stone,0,1.51,-.64,2.64,3.08,1.32,.027);
  B(3,black,0,.255,.051,2.68,.52,.116,.026);
  B(10,glass,0,1.56,.052,2.434,2.16,.029,.003);
  for(const side of [-1,1]){
   B(1,teal,1.243*side,1.56,.077,.117,2.19,.177,.021);
   B(1,bronze,1.24*side,1.56,.17,.032,2.14,.022,.006);
  }
  B(1,bronze,.42,1.56,.103,.042,2.13,.064,.008);
  B(1,bronze,0,2.253,.099,2.45,.043,.06,.007);
  B(3,stone,0,.509,.124,2.72,.097,.237,.02);
  B(1,teal,0,2.842,.09,2.64,.488,.2,.015);
  B(7,teal,0,2.85,.203,2.234,.402,.045,.007);
  B(1,bronze,0,3.104,.136,2.735,.052,.32,.02);
  B(5,warm,0,2.587,.148,2.29,.027,.043,.006);
  end('lane74');
  B(3,stone,0,.075,0,.935,.175,.726,.032);
  B(1,silver,0,.512,0,.812,.714,.616,.035);
  for(const side of [-1,1]){
   B(1,black,0,.54,.306*side,.731,.481,.041);
   for(let j=0;j<6;j++)B(1,silver,0,.355+.071*j,.344*side,.707,.026,.08,.005,side*.34);
  }
  B(1,black,0,.889,0,.88,.057,.674,.03);
  B(1,silver,0,.922,0,.853,.027,.647,.025);
  end('roofVent74');
  pipe(silver,0,-.018,0,.112,.351,12);
  pipe(black,0,.309,0,.126,.045,12);
  pipe(silver,0,.337,0,.043,.68,10);
  pipe(black,0,1,0,.093,.075,12);
  turn(13,0xff4224,0,1.072,0,[[0,.079],[.116,.079],[.16,.058],[.175,0]],12);
  end('beacon74');
 }
 // Dimensions follow meshopt-decoded kit.glb socket surfaces.
 {
  for(const s of [-1,1]){
   B(1,black,0,-.101,s*.932,2.05,.084,.202,.012);
   B(1,silver,0,-.144,s*.932,1.971,.031,.173,.012);
   B(5,ivory,0,-.164,s*.932,1.811,.02,.107,.009);
  }
  end('soffit74');
  B(3,stone,0,1.951,0,3.948,.123,.733,.045);
  for(let j=-2;j<=2;j++)B(3,0x938878,j*.778,2.038,0,.766,.069,.702,.023);
  end('coping74');
  for(const s of [-1,1]){
   B(3,0x978e82,s*.399,-.019,0,.09,.068,.615,.008);
   B(3,stone,0,-.019,s*.263,.70,.068,.085,.008);
   B(1,black,s*.359,.016,0,.013,.012,.431,.002);
   for(const t of [-1,1])B(1,bronze,s*.409,.017,t*.246,.024,.008,.024,.005);
  }
  end('grate74');
 }
 for(const [name,spans]of Object.entries(civic)){
  const warmEdge=['5','13','15','16'].includes(name);
  for(const [x,y,z,u,v,w,r,lamp]of spans){
   const origin=new T.Vector3(x,y,z),axis=new T.Vector3(u-x,v-y,w-z),len=axis.length();axis.normalize();
   const h=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.94?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize(),b=new T.Vector3().crossVectors(axis,h);
   for(let n=0;n<6;n++){
    const base=P.length/3;
    for(const [angle,d]of [[n,0],[n+1,0],[n+1,len],[n,len]]){
     const dir=h.clone().multiplyScalar(cos(angle*pi/3)).addScaledVector(b,sin(angle*pi/3));
     const q=origin.clone().addScaledVector(dir,r).addScaledVector(axis,d);
     vertex(q.toArray(),dir.toArray(),r*angle,d,lamp?(warmEdge?warm:ice):(warmEdge?bronze:silver),lamp?13:1)
    }
    I.push(base,base+1,base+2,base,base+2,base+3)
   }
  }
  end('rim73'+name)
 }
}
