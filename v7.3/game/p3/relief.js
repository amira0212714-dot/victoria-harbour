import {weatherSurface74} from '../light/atmosphere.js';
// Grid samples in Hong Kong 1980 Grid, compressed to the Map 7 waterfront.
// First row has a vertex every 10 m to match the walkable trail exactly.
export function landscape(T,root,ground,foot,grass,raw){
 const rim=[];
 for(let x=-2040;x<2040;x+=10)rim.push([x,-2150]);
 for(let z=-2150;z<1500;z+=10)rim.push([2040,z]);
 for(let x=2040;x>-2040;x-=10)rim.push([x,1500]);
 for(let z=1500;z>-2150;z-=10)rim.push([-2040,z]);
 const W=773,H=58,field=new Int16Array(raw),positions=[],uv=[],colors=[],idx=[],height=[];
 if(field.length!==W*H*2)throw Error('Incomplete terrain field');
 const {min,max,abs,cos,sin}=Math;
 const ease=(a,b,v)=>{let s=min(1,max(0,(v-a)/(b-a)));return s*s*(3-2*s)};
 for(let j=0;j<H;j++){
   const r=j<=24?j*18:j<=45?432+(j-24)*31:1083+(j-45)*54;
   const size=j?W:W*2;
   for(let i=0;i<size;i++){
     const [u,v]=rim[j?i*2:i],south=v===-2150;
     const x=u*(1+r/2040),z=(v+325)*(1+r/1825)-325;
     const coast=south?u>=-1800&&u<=1900:v===1500&&u>=-1450&&u<=1850;
     const start=coast?(south?ground+.034+foot(u,1):ground):-4.3;
     const n=2*(j*W+(j?i:Math.floor(i*.5)));
     const y=j?start*(1-ease(0,138,r))+field[n]/32:start;
     const ravine=field[n+1]/730;
     const valley=.65+.41*ease(-9,7,ravine);
     const m=.52+.27*sin(x*.023+z*.037)+.13*cos(x*.109-z*.081)+.08*sin(z*.314);
     const canopy7=.96+.057*sin(x*.009+z*.011)+.072*cos(y*.106+.05*m);
     const cover=.71+.23*m+.14*cos(.027*x+.031*z),t=valley*cover*canopy7,h=ease(65,295,y);
     const base=positions.length/3;
     positions.push(x,y,z);uv.push((x+.44*z)/28,(y-.87*z+.15*x)/27);
     colors.push((.049+.04*m+.052*h)*t,(.15+.064*m+.034*h)*t,(.079+.032*m+.038*h)*t);
     height.push(r);
     if(!j)continue;
     let b=base,c=i+1<size?base+1:base+1-size;
     if(j===1){
       const a=i*2,d=(a+2)%(2*W);
       idx.push(a,a+1,b,b,a+1,c,a+1,d,c)
     }else idx.push(b-W,c-W,b,b,c-W,c)
   }
 }
 const g=new T.BufferGeometry();
 for(const [key,list,n] of [['position',positions,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new T.Float32BufferAttribute(list,n));
 g.setIndex(idx);g.computeVertexNormals();
 const {normal:N,color:C,position:P}=g.attributes;
 for(let i=0;i<P.count;i++){
   const noise=Math.sin((i+1)*344.656)*572.103, fleck=(noise-Math.floor(noise))-.5;
   const slope=(1-ease(.48,.86,N.getY(i)+fleck*.24))*ease(26,156,P.getY(i))*(.52+.38*fleck);
   const tone=.74+.38*fleck+.067*cos(P.getX(i)*.013+P.getZ(i)*.02);
   C.setXYZ(i,C.getX(i)*(1-slope)+slope*.268*tone,C.getY(i)*(1-slope)+slope*.255*tone,C.getZ(i)*(1-slope)+slope*.207*tone);
 }
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:0,side:T.DoubleSide,
   normalMap:grass.normalMap,normalScale:new T.Vector2(.33,.33),emissive:0x030609});
 mat.onBeforeCompile=sh=>weatherSurface74(sh);
 const mountain=new T.Mesh(g,mat);mountain.name='太平山 · 獅子山 / DTM';mountain.userData.hkSeen=true;mountain.userData.p1Block=true;root.add(mountain);
 let seed=806741;const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const sets=Array.from({length:12},()=>[]);
 // Patchy stands sampled on the actual triangles. Only the crowns, no alpha cards.
 for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2];
   if(height[a]>1060||P.getY(a)<12||N.getY(a)<.66)continue;
   const density=.15+.092*cos(P.getX(a)*.027+P.getZ(a)*.032)+.08*sin(P.getZ(a)*.1);
   if(rng()>density)continue;
   let u=rng(),v=rng();if(u+v>1){u=1-u;v=1-v}
   const l=1-u-v,xyz=k=>l*positions[a*3+k]+u*positions[b*3+k]+v*positions[c*3+k];
   const x=xyz(0),y=xyz(1),z=xyz(2);
   if(y<8)continue;
   const size=4.3+rng()*6.6;
   const bucket=Math.min(11,Math.floor((Math.atan2(z+325,x)+Math.PI)*(6/Math.PI)));
   sets[bucket].push([x,y,z,size,rng(),rng(),rng()])
 }
 const leaves=new T.IcosahedronGeometry(1,0),p=leaves.attributes.position,data=[];
 for(let j=0;j<p.count;j++){
   const a=.82+.34*p.getY(j);data.push(.82*a,a,.9*a);
   p.setXYZ(j,p.getX(j)*(1+.18*p.getZ(j)),p.getY(j),p.getZ(j)*(1-.17*p.getX(j)))
 }
 leaves.setAttribute('color',new T.Float32BufferAttribute(data,3));leaves.computeVertexNormals();
 const timber=new T.MeshStandardMaterial({vertexColors:true,roughness:1,emissive:0x020403});
 timber.onBeforeCompile=sh=>weatherSurface74(sh);
 const t=new T.Object3D(),col=new T.Color();
 for(const group of sets){
   if(!group.length)continue;
   const batch=new T.InstancedMesh(leaves,timber,group.length);
   group.forEach(([x,y,z,s,a,b,c],j)=>{
     t.position.set(x,y+s*.16,z);t.scale.set(s*(.75+.30*b),s*(.6+.53*a),s*(.84+.4*c));t.rotation.set(.08*a,6.28*b,.15*c);t.updateMatrix();batch.setMatrixAt(j,t.matrix);
     batch.setColorAt(j,col.setRGB(.047+.074*a,.116+.075*b+.036*a,.066+.034*c))
   });
   batch.name='山林 / 樹冠';batch.computeBoundingSphere();batch.userData.hkSeen=true;batch.userData.p1Block=true;root.add(batch)
 }
 return {mountain,trees:sets.reduce((n,s)=>n+s.length,0)}
}
