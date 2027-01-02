// Actual perspective sky-map footprint, in the same X/Z world metres as gameplay.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const R=Math.PI/180;
export function mapGroundBounds(bounds,water,margin=8){
 const [x,z,w,d]=water;
 return {minX:Math.max(bounds.minX,x)+margin,maxX:Math.min(bounds.maxX,x+w)-margin,
   minZ:Math.max(bounds.minZ,z)+margin,maxZ:Math.min(bounds.maxZ,z+d)-margin};
}
// Intersect the four perspective corner rays with y=0. For unit orbital
// distance the result scales linearly with distance. No flat FOV approximation.
export function mapGroundFootprint(pitch,yaw,aspect,fov=42){
 const p=pitch*R,s=Math.sin(p),c=Math.cos(p),n=Math.sin(yaw),u=Math.cos(yaw),t=Math.tan(fov*R*.5);
 const corners=[];
 for(const j of [-1,1])for(const i of [-1,1]){
   const dy=-s+j*t*c;
   if(dy>=-1e-8)throw Error('Sky map rays do not reach the ground');
   const along=-c-j*t*s,right=i*t*aspect,k=-s/dy;
   corners.push([n*c+k*(n*along+u*right),u*c+k*(u*along-n*right)]);
 }
 return {corners,minX:Math.min(...corners.map(a=>a[0])),maxX:Math.max(...corners.map(a=>a[0])),
   minZ:Math.min(...corners.map(a=>a[1])),maxZ:Math.max(...corners.map(a=>a[1]))};
}
export function constrainMapView(s,bounds,aspect,fov=42){
 aspect=Number.isFinite(aspect)&&aspect>0?aspect:1;
 s.pitch=clamp(Number.isFinite(s.pitch)?s.pitch:56,25,88);
 s.yaw=Number.isFinite(s.yaw)?Math.atan2(Math.sin(s.yaw),Math.cos(s.yaw)):0;
 const p=mapGroundFootprint(s.pitch,s.yaw,aspect,fov);
 const limit=Math.min(5200,(bounds.maxX-bounds.minX)/(p.maxX-p.minX),(bounds.maxZ-bounds.minZ)/(p.maxZ-p.minZ))*.99999;
 // Very wide and shallow viewports can fit less than the ordinary close limit.
 const near=Math.min(300,limit);
 s.d=clamp(Number.isFinite(s.d)?s.d:1500,near,limit);
 s.x=clamp(Number.isFinite(s.x)?s.x:(bounds.minX+bounds.maxX)/2,bounds.minX-s.d*p.minX,bounds.maxX-s.d*p.maxX);
 s.z=clamp(Number.isFinite(s.z)?s.z:(bounds.minZ+bounds.maxZ)/2,bounds.minZ-s.d*p.minZ,bounds.maxZ-s.d*p.maxZ);
 return {min:near,max:limit};
}
// The street-camera distance sweep intentionally hides small meshes using their
// original layer mask. Overhead maps need the actual meshes, not the street
// camera's distance cutoff. Restore exactly what gameplay had on exit; never
// change parent visibility, activate detached replacements, or modify castShadow.
export function createMapVisibility(scene){
 const saved=new Map();
 let active=false;
 return {
   enter(){
     if(active)return;
     active=true;
     scene.traverse(o=>{
       const original=o.userData?.hkC?.mask;
       if(!o.isMesh||!Number.isInteger(original)||!o.layers||o.layers.mask===original)return;
       saved.set(o,o.layers.mask);o.layers.mask=original;
     });
   },
   leave(){
     if(!active)return;
     active=false;
     for(const [o,mask] of saved)o.layers.mask=mask;
     saved.clear();
   },
   get size(){return saved.size}
 };
}

// Build the complement of the actual authored banks and quay decks. Unlike a
// full rectangular water surface, no sea triangle exists underneath either
// terrain slab (whose deliberate +2,+2 polygon bias otherwise floods at
// aerial depth precision). A vertical-strip sweep unions overlapping holes;
// passing overlapping pier / shoreline rings directly to Earcut is invalid.
export function mapDeckPolygons(shores,banks,wanChai,boom){
 const rect=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
 const polygons=shores.map(poly=>poly.map(p=>[p[0],p[1]]));
 for(const bank of banks)polygons.push(rect(...bank.pier.deck));
 if(wanChai)polygons.push(rect(wanChai.x-wanChai.w/2,wanChai.z-wanChai.d/2,wanChai.w,wanChai.d));
 if(boom){const w=boom.w/2,dx=-boom.v*w,dz=boom.u*w;
  polygons.push([[boom.x+dx,boom.z+dz],[boom.a+dx,boom.b+dz],[boom.a-dx,boom.b-dz],[boom.x-dx,boom.z-dz]]);
 }
 return polygons;
}
export function tessellateMapSea(water,polygons){
 const [x0,z0,w,h]=water,x1=x0+w,z1=z0+h,eps=1e-7;
 if(!(w>0&&h>0))throw Error('Invalid map sea extent');
 const breaks=[x0,x1],edges=[];
 const add=x=>{if(x>x0+eps&&x<x1-eps)breaks.push(x);};
 const edgeGroups=polygons.map(poly=>{
  const list=[];
  for(let i=0;i<poly.length;i++){
   const [x,z]=poly[i],[X,Z]=poly[(i+1)%poly.length];
   add(x);
   if(Math.abs(x-X)<eps)continue;
   const lo=Math.min(x,X),hi=Math.max(x,X),s=(Z-z)/(X-x),b=z-s*x;
   const e={lo,hi,s,b};list.push(e);edges.push(e);
   if(Math.abs(s)>eps)for(const y of [z0,z1]){const t=(y-b)/s;if(t>lo&&t<hi)add(t);}
  }
  return list;
 });
 // Include edge crossings so each strip has one stable ordered interval
 // arrangement. This is important where the ferry rectangle overlaps its bank.
 for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
  const a=edges[i],b=edges[j],s=a.s-b.s;
  if(Math.abs(s)<eps)continue;
  const x=(b.b-a.b)/s;
  if(x>Math.max(a.lo,b.lo)+eps&&x<Math.min(a.hi,b.hi)-eps)add(x);
 }
 breaks.sort((a,b)=>a-b);
 const cuts=breaks.filter((x,i)=>!i||x-breaks[i-1]>eps);
 const bottom={s:0,b:z0},top={s:0,b:z1},at=(e,x)=>e.s*x+e.b;
 const positions=[],uvs=[];let area=0;
 function triangle(a,b,c){
  const A=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
  if(A<=eps)return;
  area+=A*.5;
  for(const [x,z]of [a,b,c]){positions.push(x,0,z);uvs.push((x-x0)/w,(z1-z)/h);}
 }
 function strip(l,r,lo,hi){
  const a=[l,Math.max(z0,Math.min(z1,at(lo,l)))],b=[l,Math.max(z0,Math.min(z1,at(hi,l)))],
    c=[r,Math.max(z0,Math.min(z1,at(hi,r)))],d=[r,Math.max(z0,Math.min(z1,at(lo,r)))];
  triangle(a,b,c);triangle(a,c,d);
 }
 for(let i=1;i<cuts.length;i++){
  const l=cuts[i-1],r=cuts[i],m=(l+r)*.5,intervals=[];
  for(const list of edgeGroups){
   const hits=list.filter(e=>m>e.lo&&m<e.hi).sort((a,b)=>at(a,m)-at(b,m));
   if(hits.length%2)throw Error('Invalid shore polygon at '+m);
   for(let k=0;k<hits.length;k+=2){
    const a=hits[k],b=hits[k+1],lo=Math.max(z0,at(a,m)),hi=Math.min(z1,at(b,m));
    if(hi-lo>eps)intervals.push({lo,hi,a:at(a,m)<z0?bottom:a,b:at(b,m)>z1?top:b});
   }
  }
  intervals.sort((a,b)=>a.lo-b.lo);
  let end=z0,last=bottom;
  for(const q of intervals){
   if(q.lo>end+eps)strip(l,r,last,q.a);
   if(q.hi>end){end=q.hi;last=q.b;}
  }
  if(end<z1-eps)strip(l,r,last,top);
 }
 return {positions:new Float32Array(positions),uvs:new Float32Array(uvs),area};
}
export function createMapSeaGeometry(T,water,polygons){
 const {positions,uvs}=tessellateMapSea(water,polygons),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));
 g.setAttribute('uv',new T.BufferAttribute(uvs,2));g.computeBoundingSphere();
 return g;
}
// Near-plane precision increases smoothly with actual aerial height. Surveyed
// building/terrain maxima are under 400m; a conservative 650m clearance avoids
// clipping any ordinary structure during the player-to-map transition. Keep
// the existing 14km far plane (including the sky dome) unchanged.
export function mapDepthRange(eyeY,distance){
 return {near:Math.max(1,Math.min(128,Math.max(1,(eyeY-650)*.15),Math.max(1,distance*.035))),far:14000};
}

// INT14: regular displaced ocean covers the entire world rectangle. Its shader
// cannot use the map-only triangulation (warped vertices would invalidate it).
// Classify the exact authored DRY BANK polygons in an RG coast texture: leave
// red unsigned shoreline distance untouched, green wet/dry/needs-analytic-test.
// Every bilinear cell touching an edge is marked uncertain, so no shore may be
// moved by texture resolution. Elevated piers/bridges remain depth-tested over
// real water in the normal game; map-only complement still includes their decks.
export function shoreMask14(polys,w,h,x0,z0,step,edge){
 const data=new Uint8Array(w*h*2);
 for(let i=0;i<edge.length;i++)data[i*2]=edge[i];
 const segments=polys.map(p=>p.map(([x,z],i)=>[x,z,...p[(i+1)%p.length]]));
 for(let j=0;j<h;j++){
  const z=z0+(j+.5)*step;
  for(const edges of segments){
   const cuts=[];
   for(const [x,a,u,b]of edges)if((a>z)!==(b>z))cuts.push(x+(z-a)*(u-x)/(b-a));
   cuts.sort((a,b)=>a-b);
   for(let k=0;k<cuts.length;k+=2){
    const L=Math.max(0,Math.ceil((cuts[k]-x0)/step-.5)),R=Math.min(w,Math.ceil((cuts[k+1]-x0)/step-.5));
    for(let i=L;i<R;i++)data[(j*w+i)*2+1]=255;
   }
  }
 }
 // Radius exceeds the furthest texel centre influencing an arbitrary pixel:
 // sqrt(2) * step. Mark it even when the polygon passes *between* texel centres.
 const pad=step*Math.SQRT2+.005,pad2=pad*pad;
 for(const edges of segments)for(const [x,z,u,v]of edges){
  const a=u-x,b=v-z,len=a*a+b*b;if(len<1e-12)continue;
  const L=Math.max(0,Math.floor((Math.min(x,u)-pad-x0)/step-.5)),R=Math.min(w-1,Math.ceil((Math.max(x,u)+pad-x0)/step-.5)),
        D=Math.max(0,Math.floor((Math.min(z,v)-pad-z0)/step-.5)),U=Math.min(h-1,Math.ceil((Math.max(z,v)+pad-z0)/step-.5));
  for(let j=D;j<=U;j++)for(let i=L;i<=R;i++){
   const X=x0+(i+.5)*step-x,Z=z0+(j+.5)*step-z,t=clamp((X*a+Z*b)/len,0,1);
   if((X-a*t)**2+(Z-b*t)**2<=pad2)data[(j*w+i)*2+1]=128;
  }
 }
 return data;
}
export function dryBank14(x,z,polys){
 for(const poly of polys){
  let hit=false;for(let i=0;i<poly.length;i++){
   const [a,b]=poly[i],[c,d]=poly[(i+1)%poly.length];
   if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))hit=!hit;
  }
  if(hit)return true;
 }
 return false;
}
export function shoreShader14(polys){
 const f=x=>Number(x).toFixed(7);
 return 'bool hkDryBank14(vec2 p){bool land=false;bool inside=false;\n'+polys.map(poly=>'inside=false;\n'+poly.map(([x,z],i)=>{
  const [u,v]=poly[(i+1)%poly.length];if(Math.abs(v-z)<1e-8)return '';
  return `if((p.y>${f(z)})!=(p.y>${f(v)})) inside=inside!=(p.x<(${f(x)})+(p.y-(${f(z)}))*${f((u-x)/(v-z))});\n`;
 }).join('')+'land=land||inside;\n').join('')+'return land;}\n';
}
// Preserve the normal close-camera clearance; use larger near only for a high
// ocean-side rail with confirmed horizontal clearance from either dry bank.
export function arrivalNear14(near,amount,lift,shoreDistance=0){
 const a=clamp(amount,0,1),height=Math.max(0,lift*a);
 return Math.max(near+(.52-near)*a,Math.min(12,Math.max(0,height-8)*.029,Math.max(0,shoreDistance)*.1));
}
