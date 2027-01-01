// Local roof height field. Stamp in world space only on a streaming event
// or when crossing an 8 m cell. One byte per 0.5 m sample, 0.1 m in Y.
const size=256,half=size/4;
export function cover74(id){
 if(id==='gallerySpan')return [1.50,-1.8,1.8,3.2];
 if(id==='arcade')return [1.98,0,1.94,3.06];
 if(id==='stall')return [1.23,-.65,.85,2.53];
 if(id==='deli'||id==='housing')return [1.84,0,id==='deli'?1.68:1.1,3.08];
 if(!id.startsWith('shop73'))return null;
 const j=Number(id.slice(6));
 return [1.98,-.17,[0,2,5].includes(j)?2.28:j===7?2.19:j===8?1.85:[6,10].includes(j)?1.67:1.81,4.17];
}
export function createShelter74(T,scene,lite){
 const pixels=new Uint8Array(size*size),map=new T.DataTexture(pixels,size,size,T.RedFormat);
 map.needsUpdate=true;
 const at=new T.Vector2(Infinity,Infinity),nullSet=[],lamps=[],near=[];
 const uniforms={roofAtlas74:{value:map},roofOrigin74:{value:at}};
 if(!lite)for(let i=0;i<3;i++){
   const light=new T.PointLight(0xffca89,0,12,1.84);
   scene.add(light);lamps.push({light,source:null});
 }
 let rows=nullSet,dirty=true,lastX=Infinity,lastZ=Infinity;
 function update(p,night,dt){
  const left=Math.floor(p.x/8)*8-half,top=Math.floor(p.z/8)*8-half;
  if(dirty||left!==at.x||top!==at.y){
   at.set(left,top);pixels.fill(0);near.length=0;
   for(const o of rows){
    if(o.id==='lightPost'||o.id==='gallerySpan'||o.id.startsWith('shop73'))near.push(o);
    const rect=cover74(o.id);if(!rect)continue;
    const [width,z0,z1,dy]=rect,c=Math.cos(o.a),s=Math.sin(o.a);
    const b=width*o.s*o.sx+.19,h=(z1-z0)*o.s*.5+.19,offset=(z0+z1)*o.s*.5;
    const x=o.x+s*offset-left,z=o.z+c*offset-top;
    const r=Math.hypot(b,h),height=Math.min(255,Math.ceil((o.y+dy*o.s)*10));
    const endI=Math.min(size,Math.ceil((x+r)*2)),endJ=Math.min(size,Math.ceil((z+r)*2));
    for(let j=Math.max(0,Math.floor((z-r)*2));j<endJ;j++)
     for(let i=Math.max(0,Math.floor((x-r)*2));i<endI;i++){
      const u=.5*i+.25-x,v=.5*j+.25-z;
      if(Math.abs(c*u-s*v)<=b&&Math.abs(s*u+c*v)<=h){
       const index=j*size+i;pixels[index]=Math.max(pixels[index],height);
      }
     }
   }
   map.needsUpdate=true;dirty=false;lastX=Infinity;
  }
  if(!lamps.length)return;
  if((p.x-lastX)**2+(p.z-lastZ)**2>2.25){
   lastX=p.x;lastZ=p.z;
   const dist=o=>(o.x-p.x)**2+(o.z-p.z)**2;
   near.sort((a,b)=>dist(a)-dist(b));
   const closest=near.slice(0,lamps.length).filter(o=>dist(o)<20**2);
   for(const l of lamps)if(!closest.includes(l.source))l.source=null;
   for(const l of lamps)if(!l.source){
    const o=closest.find(v=>!lamps.some(a=>a.source===v));
    l.source=o||null;l.light.intensity=0;
    if(!o)continue;
    const post=o.id==='lightPost',ceiling=o.id==='gallerySpan',d=post||ceiling?0:1.95*o.s;
    l.light.color.setHex(post?0xffc482:ceiling?0xe6f0ff:0xffdab2);
    l.light.position.set(o.x+d*Math.sin(o.a),o.y+o.s*(post?3.6:ceiling?-.62:2.82),o.z+d*Math.cos(o.a));
   }
  }
  for(const {light,source}of lamps){
   const fade=Math.max(0,1-light.position.distanceTo(p)/20);
   const goal=source?night*fade*(source.id==='lightPost'?19:11):0;
   light.intensity=night>0?light.intensity+(goal-light.intensity)*(1-Math.exp(-dt*4)):0;
  }
 }
 function covered(x,y,z){
  const i=Math.floor((x-at.x)*2),j=Math.floor((z-at.y)*2);
  if(i<0||j<0||i>=size||j>=size)return false;
  const h=pixels[j*size+i];return !!h&&10*y<h;
 }
 return {uniforms,update,covered,set(items){rows=items;dirty=true}};
}
