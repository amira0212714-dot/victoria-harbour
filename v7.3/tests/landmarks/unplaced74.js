// Authoring-only studies. Intentionally no game import, world coordinates,
// collision, route or labels. Scale and alignment need a verified site first.
import {detailTools74} from '../../game/v7/landmarks74.js'
export function unplaced74(T,nodes){
 const {box,beam,path,finish}=detailTools74(T,nodes);
 const {PI,sin,cos}=Math,tau=2*PI;
 const metal=0xa4b5bf,glass=0x537283,red=0x922e26,jade=0x406355,ivory=0xe5ddcd,stone=0x989289;
 const sides=[-1,1];
 // North Point pier study. Local +Z faces water. Leave the concourse clear.
 box(3,stone,0,-.28,0,14,.56,40);
 for(const s of sides)for(let i=-4;i<=4;i++){
  const z=4.55*i;
  box(3,stone,s*5.5,-2.1,z,.91,3.55,.91);
  box(1,0x173442,s*5.5,2.18,z,.25,4.36,.25);
  beam(1,metal,[s*5.5,3.1,z],[s*4,4.3,z],.184);
  if(i<4)for(const h of [.46,1.06])box(1,metal,s*5.5,h,z+2.275,.083,.083,4.55)
 }
 for(let i=-4;i<=4;i++){
  box(1,metal,0,4.3,4.55*i,12.8,.22,.234);
  box(13,0xffdd9e,0,4.16,4.55*i,3.2,.087,.138)
 }
 box(3,ivory,0,4.52,0,13,.28,38.6);
 for(const s of sides){
  box(1,jade,s*6.47,4.48,0,.23,.54,38.68);
  for(let i=-3;i<=3;i++)box(1,0x2a3438,s*6.99,-.83,5*i,.34,2.13,.67)
 }
 box(1,jade,0,4.4,-19.3,12.98,.84,.206);
 finish('study74_pier');
 // Walled City Park study. Paired gate houses, stepped ridge and garden wall.
 for(const s of sides){
  box(3,stone,6.5*s,.18,0,8,.36,4.4);
  box(3,ivory,6.5*s,1.76,-.5,7.65,3.1,2.7);
  for(let i=0;i<4;i++){
   const x=s*(2.75+i*2.51);
   box(2,red,x,1.94,1.57,.24,3.4,.24);
   box(3,stone,x,.47,1.57,.42,.35,.42);
   box(2,red,x,3.39,1.57,.62,.31,.56)
  }
  box(2,red,6.5*s,3.55,1.57,8,.32,.29);
  for(const q of sides)for(let i=0;i<11;i++){
   const f=i/10;
   box(1,jade,6.5*s,4.49-.91*f+.2*f*f,q*f*2.36,8.64,.208,.3)
  }
  box(3,stone,6.5*s,4.68,0,8.93,.21,.27);
  box(2,red,2.22*s,2.41,0,.35,4.82,.35)
 }
 box(2,red,0,4.46,0,5.4,.46,.47);
 for(const q of sides)for(let j=0;j<9;j++){
  const f=j/8;
  box(1,jade,0,5.48-.61*f,q*1.27*f,6.26,.19,.237)
 }
 box(3,stone,0,5.64,0,6.5,.21,.27);
 finish('study74_garden');
 // Henderson massing study. Adjustable height, inset glazing between sculpted rings.
 for(const s of sides)for(const q of sides){
  beam(1,metal,[s*8,0,q*6],[s*13,11.3,q*9],1.69);
  beam(1,metal,[s*8,0,q*6],[s*3,11.3,q*7],1.21)
 }
 box(4,glass,0,5.66,0,13,11.32,9);
 const floors=42,height=180;
 function point(i,t){
  const f=i/floors,r=1+.054*sin(f*PI*5)-.093*Math.pow(f,14);
  const bulge=1+.044*cos(4*t+.7*sin(f*9)),off=.088*sin(6*f);
  return [17*r*bulge*cos(t+off),11+height*f,13*r*bulge*sin(t+off)]
 }
 for(let i=0;i<=floors;i++)path(1,metal,24,t=>point(i,t*tau),.26,.46);
 const p=[],n=[],uv=[],colors=[],uv1=[],indices=[];
 const blue=new T.Color(0x5c839b).toArray();
 for(let j=0;j<24;j++)for(let i=0;i<floors;i++){
  const a=tau*j/24,b=tau*(j+1)/24;
  const v=[point(i,a),point(i+1,a),point(i+1,b),point(i,b)].map(a=>new T.Vector3(...a));
  const norm=v[1].clone().sub(v[0]).cross(v[3].clone().sub(v[0])).normalize();
  const k=p.length/3;
  for(let t=0;t<4;t++){
   p.push(...v[t]);n.push(...norm);uv1.push(.5,0);colors.push(...blue);
   uv.push(t>=2?v[3].distanceTo(v[0]):0,t===1||t===2?height/floors:0)
  }
  indices.push(k,k+1,k+2,k,k+2,k+3)
 }
 finish('study74_office');
 const g=nodes.get('study74_office').geometry;
 for(const [key,seq]of Object.entries({position:p,normal:n,uv,color:colors,uv1})){
  const attr=g.attributes[key];g.setAttribute(key,new T.Float32BufferAttribute([...attr.array,...seq],attr.itemSize))
 }
 const off=g.attributes.position.count-p.length/3;
 g.setIndex([...g.index.array,...indices.map(i=>i+off)]);g.computeBoundingSphere()
}
