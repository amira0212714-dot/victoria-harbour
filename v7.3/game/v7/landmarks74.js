// V7.4. Local metre coordinates from game models, not geodetic positions.
// One indexed geometry per landmark. PBR finish codes match v7/harbour.js.
export function detailTools74(T,nodes){
 const colors=new Map(),up=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1);
 const pos=[],normal=[],color=[],uv=[],uv1=[],index=[];
 function finish(id){
  const g=new T.BufferGeometry();
  for(const [name,data,n] of [['position',pos,3],['normal',normal,3],['color',color,3],['uv',uv,2],['uv1',uv1,2]]){
   g.setAttribute(name,new T.Float32BufferAttribute(data,n));data.length=0
  }
  g.setIndex(index);index.length=0;g.computeBoundingSphere();
  nodes.set(id,{geometry:g,matrixWorld:new T.Matrix4()})
 }
 // Chamfered beam. Build a local right-handed basis and unwrap each side in metres.
 function beam(k,c,a,b,h,d=h){
  const start=new T.Vector3(...a),x=new T.Vector3(...b).sub(start),L=x.length();x.normalize();
  const z=new T.Vector3().crossVectors(x,Math.abs(x.y)>.98?front:up).normalize();
  const y=new T.Vector3().crossVectors(z,x);
  const H=h*.5,D=d*.5,r=Math.min(.035,H*.27,D*.27);
  const ring=[[H-r,D],[-H+r,D],[-H,D-r],[-H,-D+r],[-H+r,-D],[H-r,-D],[H,-D+r],[H,D-r]];
  if(!colors.has(c))colors.set(c,new T.Color(c).toArray());
  function vertex(l,[v,w],n,s,t){
   const q=start.clone().addScaledVector(x,l).addScaledVector(y,v).addScaledVector(z,w);
   pos.push(q.x,q.y,q.z);normal.push(n.x,n.y,n.z);color.push(...colors.get(c));uv.push(s,t);uv1.push(k/8,0)
  }
  for(let j=0;j<8;j++){
   const p=ring[j],q=ring[(j+1)%8],dv=q[0]-p[0],dw=q[1]-p[1],width=Math.hypot(dv,dw),i=pos.length/3;
   const n=y.clone().multiplyScalar(dw).addScaledVector(z,-dv).normalize();
   vertex(0,p,n,0,0);vertex(0,q,n,0,width);vertex(L,q,n,L,width);vertex(L,p,n,L,0);
   index.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const sign of [-1,1]){
   const i=pos.length/3,n=x.clone().multiplyScalar(sign);
   for(const p of ring)vertex(sign>0?L:0,p,n,...p);
   for(let j=1;j<7;j++)index.push(i,i+j+(sign<0?1:0),i+j+(sign>0?1:0))
  }
 }
 const box=(k,c,x,y,z,w,h,d)=>beam(k,c,[x-w/2,y,z],[x+w/2,y,z],h,d);
 function path(k,c,n,point,h,d=h){
  for(let i=0;i<n;i++)beam(k,c,point(i/n),point((i+1)/n),h,d)
 }
 return {beam,box,path,finish}
}

export function landmarks74(T,nodes){
 const {beam,box,path,finish}=detailTools74(T,nodes),rows={};
 function place(zone,name,x,z,y=.75,theta=0){
  const id='landmark74_'+name;finish(id);(rows[zone]??=[]).push([id,x,y,z,theta,1,0,1])
 }
 const ivory=0xe8dcc5,brass=0xc69b62,iron=0x324345,stone=0xb7aaa0,steel=0xafc1cb,red=0xb03933;
 const amber=0xffba70,ice=0xbcecff,jade=0x508f83,glass=0x356078;
 const sides=[-1,1],{sin,cos,PI}=Math;
 // 1881 Heritage. Ridge crest and finials on the pitched roof in TST-A4.
 box(1,iron,0,18.68,2,27.6,.19,.3);
 for(let i=-9;i<=9;i++){
  const x=i*1.48;
  box(1,iron,x,19.03,2,.094,.6,.1);
  for(const s of sides)beam(1,jade,[x,19.25,2],[x+s*.64,18.75,2],.077,.12);
  box(1,brass,x,19.36,2,.16,.14,.16)
 }
 place('tst','heritage',101,228);
 // K11. Bronze chevron screens on the narrow returns above the open atrium.
 for(const s of sides){
  for(let i=-3;i<=3;i++)box(1,brass,s*14.09,29,i*2.4,.31,20.4,.135);
  for(let i=-3;i<3;i++)for(let r=0;r<3;r++){
   const y=19.1+r*6.6;
   beam(1,(r+i)%2?brass:iron,[s*14.23,y+(i%2?6.6:0),i*2.4],[s*14.23,y+(i%2?0:6.6),(i+1)*2.4],.19)
  }
  box(13,amber,s*14.18,39.18,0,.15,.13,14.6)
 }
 // Keep the 5.2 m doors and both shop signs clear.
 for(const s of sides)for(const q of sides){
  for(let i=0;i<5;i++){
   const x=q*(7.55+2.21*i);
   beam(1,brass,[x,5.23,s*10],[x,4.56,s*11.28],.104);
   box(1,brass,x,4.56,s*10.61,.152,.159,1.38)
  }
  box(4,glass,11.97*q,4.53,s*10.72,9.21,.072,1.31);
  box(1,brass,11.97*q,4.51,s*11.39,9.29,.215,.131)
 }
 place('east','musea',426.9,177.6);
 // Coliseum. Flared red fascia, diagonal outriggers on the four podium faces.
 for(const s of sides)for(const swap of [false,true]){
  const pt=(x,y,z)=>swap?[s*z,y,x]:[x,y,s*z];
  beam(1,red,pt(-11.9,5.43,12.67),pt(11.9,5.43,12.67),.46,.33);
  beam(13,amber,pt(-11.8,5.36,12.85),pt(11.8,5.36,12.85),.075,.065);
  for(let i=-5;i<=5;i++){
   const x=2.18*i;
   beam(1,steel,pt(x,3.81,11.95),pt(x,5.42,12.63),.18);
   beam(1,iron,pt(x,5.5,11.94),pt(x,5.5,12.62),.136)
  }
 }
 place('hung','coliseum',966,857);
 // Hung Hom. Cantilevered vermilion portal frames and soffit lamps.
 for(const x of [-19,0,19]){
  for(const s of sides){
   beam(1,red,[x+s*5,6.84,13.02],[x+s*6,5.39,17.94],.21);
   box(1,iron,x+s*5,6.85,13,.46,.46,.33)
  }
  box(1,red,x,5.4,17.91,12.38,.4,.29);
  for(let i=-2;i<=2;i++)box(13,ice,x+i*2.2,4.69,14.5,.15,.105,1.67)
 }
 place('hung','station',947.1,1029.5,.75,PI);
 // ICC. Recessed glazing datum is slightly rotated relative to the game axes.
 for(const s of sides)for(const x of [-11,-9,9,11]){
  const z=.192+.0076*x+s*15.86;
  box(1,steel,x,99,z,.26,89,.33);
  for(const y of [68,98,128])box(13,ice,x,y,z+s*.173,.117,23,.055)
 }
 // Suspended entrance canopy with a pair of tapered stays.
 for(const s of sides){
  beam(1,steel,[s*5.87,7.35,-16.78],[s*4.89,5.27,-18.56],.14);
  box(1,steel,s*5.87,7.35,-16.87,.48,.44,.23)
 }
 box(4,glass,0,5.27,-17.7,11.7,.103,1.84);
 for(let i=-4;i<=4;i++)box(1,steel,i*1.41,5.27,-17.69,.141,.207,1.899);
 box(1,iron,0,5.27,-18.65,11.94,.268,.19);
 box(13,ice,0,5.15,-18.734,11.69,.055,.078);
 place('westk','icc',-613,1027);
 // M+. Leave both 43.2 x 24.3 LED planes fully clear.
 for(const s of sides){
  for(const y of [13.78,38.47])box(1,iron,0,y,s*2.65,44.48,.29,.54);
  for(const q of sides){
   box(1,iron,q*21.91,26.12,s*2.63,.39,24.57,.55);
   for(let j=0;j<4;j++)box(8,jade,q*(22.33+j*.4),26.14,s*2.67,.188,28.93,.46)
  }
  for(let i=-17;i<=17;i++)box(8,jade,i*1.2,7.1,s*9.075,.28,2.11,.32)
 }
 place('westk','plus',-692,627);
 // Palace Museum. Bronze fretwork on the cinnabar podium flanking the glass gate.
 for(const q of sides)for(const s of sides){
  for(const y of [3.3,8.86])box(1,brass,13*q,y,s*7.38,11.8,.23,.46);
  for(let j=0;j<6;j++){
   const x=q*(8.25+1.9*j);
   box(1,brass,x,6.08,s*7.51,.17,5.49,.36);
   for(const dir of sides)beam(1,brass,[x,7.19,s*7.6],[x+.86*dir,8.8,s*7.6],.139);
   box(13,amber,x,4.2,s*7.7,.082,1.31,.055)
  }
 }
 place('westk','palace',-923,807);
 // West Kowloon. Tapered, wave-shaped eaves at both ends of the glass hall.
 for(const s of sides){
  const eave=t=>[62*t-31,5.77+.37*cos(t*PI*4),s*(40.5+.49*cos(t*PI*2))];
  path(1,steel,28,eave,.36,.28);
  for(let i=0;i<=14;i++){
   const [x,y,z]=eave(i/14);
   beam(1,steel,[x,5.6,38.8*s],[x,y,z],.197);
   beam(1,iron,[x,4.51,38.94*s],[x,y-.06,z],.101)
  }
 }
 place('westk','express',-274,1087);
 // Two IFC. Follow the convex section between the existing stainless ribs.
 for(const [x,z] of [[-6,18.35],[-3,18.5],[0,18.58],[3,18.47],[6,18.28]]){
  box(1,steel,x,118,z+.074,.19,143,.32);
  for(const y of [65,101,137,173])box(13,ice,x,y,z+.24,.077,23,.046)
 }
 for(const s of sides){
  box(1,steel,s*7.49,4.69,16.24,.208,2.18,.54);
  for(let i=0;i<4;i++){
   const x=s*(8.2+i*2.5);
   beam(1,steel,[x,6.16,15.99],[x,4.15,16.88],.178);
   beam(1,steel,[x,4.15,16.88],[x,3.47,15.99],.146)
  }
  box(1,steel,s*11.92,4.15,16.93,8.35,.174,.139);
  box(13,ice,s*11.92,4.13,17.01,8.21,.076,.043)
 }
 place('central','ifc',-689.2,-818.1);
 // Tai Kwun. Stone arch voussoirs, inset fanlights and stepped plinths.
 for(let i=-5;i<=5;i++){
  const x=i*4.08;
  const rise=Math.abs(i)<2?.22:.83;
  path(3,ivory,10,t=>[x+1.11*cos(t*PI),3.89+rise*sin(t*PI),20.94],.204,.45);
  for(const s of sides){
   box(3,stone,x+1.11*s,2.47,20.88,.226,2.94,.42);
   box(3,ivory,x+1.11*s,1.1,20.92,.338,.41,.51);
   if(Math.abs(i)>=2)beam(1,iron,[x,3.97,20.86],[x+.78*s,4.47,20.86],.069,.24)
  }
  box(3,ivory,x,3.86+rise,20.96,.31,.34,.52)
 }
 place('sheung','taikwun',-1031,-1151);
 // Shun Tak. Red shadow boxes and silver mullions at the twin tower setbacks.
 for(const q of sides){
  const top=q<0?129:87,mid=top-6.1,x=q*15;
  for(const s of sides){
   for(const y of [mid-3.74,mid+3.74])box(1,red,x,y,s*9.62,20.52,.41,.53);
   for(let i=-5;i<=5;i++)box(1,steel,x+i*1.94,mid,s*9.56,.129,7.44,.31)
  }
 }
 place('sheung','shuntak',-1200.1,-643.6);
 // Western Market. Painted lower windows, transoms, projecting stone sills.
 for(const s of sides)for(let i=-3;i<=3;i++){
  const x=i*2.89;
  box(4,glass,x,3.69,s*12.02,1.99,3.18,.173);
  box(3,ivory,x,2.07,s*12.16,2.31,.205,.49);
  for(const q of [-1,0,1])box(1,jade,x+q,3.69,s*12.14,.113,3.23,.17);
  for(const y of [4.37,5.25])box(1,jade,x,y,s*12.18,2.13,.119,.18)
 }
 place('sheung','market',-1319.4,-732.9);
 // Pacific Place. Champagne fins wrap the curved twin office slabs.
 for(const [cx,h,cz] of [[-15.4,112,-2],[14.8,94,1]])for(const s of sides){
  const z=(cz+s*11.15)*.884;
  for(let i=-3;i<=3;i++){
   const x=(cx+i*1.99)*.87125;
   box(1,brass,x,16+h*.5,z,.144,h-.35,.42);
   box(13,amber,x,h+12,z+s*.221,.073,6,.051)
  }
 }
 place('admiralty','pacific',-287.2,-1414,.75,PI);
 // Hopewell. Circular collar around the upper revolving restaurant.
 for(const y of [129.21,131.07]){
  path(1,brass,48,t=>[12.56*sin(t*2*PI),y,12.56*cos(t*2*PI)],.22,.46)
 }
 for(let j=0;j<24;j++){
  const t=j*PI/12;
  box(1,brass,12.62*sin(t),130.14,12.62*cos(t),.16,1.86,.16)
 }
 place('wan','hopewell',216,-1640);
 // Central Plaza. Triangular gables on the harbour face.
 for(let i=-3;i<=3;i++){
  const x=3.45*i;
  box(1,brass,x,69,14.74,.239,109,.37);
  for(const y of [32,67,102])for(const s of sides){
   beam(1,brass,[x,y,14.82],[x+1.72*s,y-3.38,14.82],.165,.43)
  }
 }
 place('wan','plaza',353,-1244);
 // HKCEC. Swept sun breakers on the foyer, anchored in the top lintel.
 for(const s of sides){
  const lip=t=>[45*t-22.5,4.94+.38*cos(4*PI*t),s*(11.57+.55*cos(2*PI*t))];
  path(1,steel,32,lip,.18,.19);
  for(let i=0;i<=16;i++){
   const p=lip(i/16);
   beam(1,steel,[p[0],5.11,s*10.37],p,.134);
   beam(1,iron,[p[0],4.25,s*9.83],p,.088)
  }
 }
 place('wan','convention',282,-892.5);
 // Golden Bauhinia Square. Inset brass key lines and corner rosettes.
 for(const q of sides){
  box(1,brass,0,.71,2.204*q,4.21,.044,.036);
  box(1,brass,2.204*q,.71,0,.036,.044,4.21);
  for(const s of sides){
   const x=1.81*q,z=1.81*s;
   for(let i=0;i<5;i++){
    const t=2*PI*i/5;
    beam(1,brass,[x,.922,z],[x+.251*sin(t),.922,z+.251*cos(t)],.06,.079)
   }
  }
 }
 place('wan','bauhinia',312.5,-888.8,1.84);
 // Times Square. Clock on the unoccupied side above the retail podium.
 box(4,glass,16.13,33,0,.49,7.81,7.81);
 path(1,brass,36,t=>[16.39,33+3.56*cos(2*PI*t),3.56*sin(2*PI*t)],.18);
 for(let i=0;i<12;i++){
  const t=PI*i/6,point=r=>[16.42,33+r*cos(t),r*sin(t)];
  beam(13,amber,point(i%3?2.89:2.62),point(3.26),.144)
 }
 beam(1,ivory,[16.47,33,0],[16.47,34,1.64],.219);
 beam(1,ivory,[16.54,33,0],[16.54,34.9,-1.77],.177);
 place('causeway','times',966,-1384);
 // Peak Tower. Harbour-view terrace return rails and curved shell ribs.
 for(const s of sides){
  for(let i=-5;i<=5;i++)box(1,steel,s*25.87,33.36,i*2.56,.114,1.36,.114);
  for(const y of [33.24,33.95])box(1,steel,s*25.87,y,0,.128,.096,25.91);
  for(let i=-9;i<=9;i++){
   const x=i*2.64,y=18.19+7.35*(x/25.6)**2;
   if(s>0&&Math.abs(x)<7)continue;
   beam(1,steel,[x,y,s*12.96],[x,27.5,s*12.96],.157,.263)
  }
 }
 place('peak','tower',-1355,-1928);
 return rows
}

// The enterable floors end at y2/y3 + wall height + ceiling thickness.
// Close only the gaps below the P2/P3 tower starts. These structural parts
// stay with the tower, independent of the 290 m ornamental detail pass.
export function bridge74(T,root,ground,buildings){
 const nodes=new Map(),{box,finish}=detailTools74(T,nodes);
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.37});
 for(const b of buildings){
  if(b.kind!==1&&b.kind!==11)continue;
  const icc=b.kind===11,lo=(icc?5.7+5.65:12.8+6.5)+.26,hi=b.y;
  if(hi<=lo)continue;
  const span=hi-lo,mid=(hi+lo)/2;
  if(icc){
   box(4,0x355b70,0,mid,0,34.87,span+.04,33.1);
   for(let i=0;i<=3;i++){
    const y=lo+span*i/3;
    box(1,0x98a7ac,0,y,0,35.85,i===3?.43:.31,35.62);
    box(1,0x283743,0,y-.13,0,35.91,.09,35.69)
   }
   for(const s of [-1,1])for(let i=-9;i<=9;i++){
    const c=i%3?0x92b2c1:0xc3cbd1,w=i%3?.117:.264;
    box(1,c,1.86*i,mid,s*16.8,w,span,.64);
    box(1,c,s*17.52,mid,1.77*i,.31,span,w)
   }
  }else{
   box(1,0x7f929d,0,mid,0,34.3,span+.04,32.31);
   box(1,0xb4c3c8,0,hi-.071,0,39.45,.226,39.26);
   box(1,0x314351,0,mid,0,34.46,.12,32.47)
  }
  finish(b.key);
  const mesh=new T.Mesh(nodes.get(b.key).geometry,mat);
  mesh.position.set(b.x,ground,b.z);mesh.name=b.label+' / 轉換層';
  mesh.castShadow=mesh.receiveShadow=mesh.userData.p1Block=true;
  root.add(mesh)
 }
}
