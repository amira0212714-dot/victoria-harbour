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
