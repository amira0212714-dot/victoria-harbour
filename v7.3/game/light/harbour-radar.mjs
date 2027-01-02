// VEH-01 INT-10. Original navigation HUD; all coordinates in gameplay metres (+Z north).
// No WebGL render, image readback, remote tiles or routing side effects.
export const RADAR_W=404,RADAR_H=225,ATLAS_SCALE=.83;
const W=RADAR_W,H=RADAR_H,K=.00165,DEPTH=.83,clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const hypot=Math.hypot, cos=Math.cos,sin=Math.sin;
export function formatDistance(m){return m<1000?Math.round(Math.max(0,m))+' m':(m/1000).toFixed(m<10000?2:1)+' km';}
export function analyseRoute(gps,p,speed=0){
 if(!gps?.active)return null;
 if(gps.waterMark)return {total:hypot(p.x-gps.destX,p.z-gps.destZ),water:true,turn:null};
 const points=gps.waypoints||[],i=Math.max(0,gps.curWpIdx|0);
 if(i>=points.length)return null;
 let prev=p,total=0,turn=null,ax=0,az=0,aLen=0;
 const look=clamp(60+Math.abs(speed)*4,60,220);
 for(let j=i;j<points.length;j++){
  const q=points[j],dx=q.x-prev.x,dz=q.z-prev.z,len=hypot(dx,dz);prev=q;
  if(len<.01)continue;
  if(!turn&&aLen>=3&&len>=3&&total<=look){
   const signed=Math.atan2(ax*dz-az*dx,ax*dx+az*dz)*180/Math.PI;
   const angle=Math.abs(signed);
   if(angle>=27){const dir=signed>0?'right':'left',u=angle>146,slight=angle<55;
    turn={kind:u?'back':dir,text:u?'迴轉':dir==='right'?(slight?'靠右行駛':'右轉'):(slight?'靠左行駛':'左轉'),dist:total};}
  }
  if(len>=3){ax=dx/len;az=dz/len;aLen=len;}
  total+=len;
 }
 if(!turn&&total<55){const stop=points.at(-1)?.transitStop;
  turn={kind:stop?'transfer':'finish',text:({ferry:'前往渡輪碼頭',tunnel:'進入海底隧道',swim:'前往下水處'})[stop]||'接近目的地',dist:total};}
 return {total,turn};
}
// Build a single compact atlas once (also when the scene explicitly invalidates it).
// No full-city rescan in the driving loop; building shading follows real footprint and height.
export function bakeAtlas(makeCanvas,src){
 const {bounds:b,shores,roads,parks,towers,blocks=[],decks,sites=[],boats=[],stops=[],tram=[],boom,doors=[]}=src;
 const A=ATLAS_SCALE,atlas=makeCanvas(Math.ceil((b.maxX-b.minX)*A),Math.ceil((b.maxZ-b.minZ)*A)),g=atlas.getContext('2d');
 g.setTransform(A,0,0,A,-b.minX*A,-b.minZ*A);
 const poly=(pts,closed=true)=>{g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);if(closed)g.closePath();};
 g.fillStyle='#4e7480';g.fillRect(b.minX,b.minZ,b.maxX-b.minX+3,b.maxZ-b.minZ+3);
 for(const p of shores){poly(p);g.fillStyle='#7b7d7e';g.fill();g.lineWidth=2;g.strokeStyle='#849294';g.stroke();}
 g.fillStyle='#587567';for(const r of parks)g.fillRect(...r);
 for(const s of sites)if(s.id===49||s.id===50){g.fillStyle='#597767';g.fillRect(s.x-s.w/2,s.z-s.d/2,s.w,s.d);}
 g.fillStyle='#839092';for(const d of decks)g.fillRect(...d);
 if(boom){g.lineWidth=boom.w||4.8;g.strokeStyle='#84918f';poly([[boom.x,boom.z],[boom.a,boom.b]],false);g.stroke();}
 // Roads use exactly the source centreline and declared widths; a lighter casing, then all
 // interiors, keeps connected junctions legible instead of drawing seams across intersections.
 g.lineJoin=g.lineCap='round';
 for(let layer=0;layer<2;layer++)for(const [,width,pts]of roads){
  if(!pts?.length)continue;g.strokeStyle=layer===0?'#727477':width>=14?'#a6a294':'#9b9b9a';
  g.lineWidth=width+(layer===0?1.8:0);poly(pts,false);g.stroke();
 }
 for(const [,width,pts]of roads)if(width>=16){g.strokeStyle='#9b978b';g.lineWidth=1.3;poly(pts,false);g.stroke();}
 const block=(x,z,w,d,h)=>{
  if(!(w>1&&d>1))return;
  const bevel=clamp(Math.sqrt(Math.max(1,h||10))*.24,.8,3.2);
  g.fillStyle='#636771';g.fillRect(x+bevel,z-bevel,w,d);
  g.fillStyle=h>65?'#727884':'#747a82';g.fillRect(x,z,w,d);
  if(w>=5&&d>=5){g.strokeStyle='#646b75';g.lineWidth=.72;g.strokeRect(x,z,w,d);g.strokeStyle='#878b90';g.beginPath();g.moveTo(x+.45,z+.45);g.lineTo(x+.45,z+d-.45);g.lineTo(x+w-.45,z+d-.45);g.stroke();}
 };
 for(const [x,z,w,d,h]of towers)block(x-w/2,z-d/2,w,d,h);
 for(const o of blocks)if(o.minY==null&&o.topY>3&&o.maxX-o.minX>=4&&o.maxZ-o.minZ>=4&&!/摩天樓/.test(o.label||''))block(o.minX,o.minZ,o.maxX-o.minX,o.maxZ-o.minZ,o.topY);
 for(const o of doors){g.fillStyle='#c5cba5';g.fillRect(o.doorX-1.25,o.doorZ-1.25,2.5,2.5);}
 if(tram.length>1){poly(tram,false);g.strokeStyle='#8eaa92';g.lineWidth=1.1;g.stroke();}
 for(const [x,z]of stops){g.fillStyle='#577b7c';g.beginPath();g.arc(x,z,2.3,0,Math.PI*2);g.fill();g.strokeStyle='#bbc5bd';g.lineWidth=.8;g.stroke();}
 for(const t of boats){g.save();g.fillStyle='#a1aaab';g.translate(t.x,t.z);g.rotate(-t.a);g.fillRect(-t.w/2,-t.l/2,t.w,t.l);g.restore();}
 return atlas;
}
const groundAtY=(y,cy)=>{const d=cy-y;return d/(DEPTH-K*d);};
export function makeRadarView(p,yaw,drive,speed,b){
 const scale=drive?2.15/(1+clamp(Math.abs(speed)/72,0,.48)):2.45;
 const cy=H*(drive?.774:.65),far=groundAtY(0,cy),near=groundAtY(H,cy),fx=-sin(yaw),fz=-cos(yaw),rx=-fz,rz=fx;
 const corners=[];for(const f of [far,near])for(const side of [-1,1]){
  const u=side*W*.5*(1+f*K);
  corners.push({x:(fx*f+rx*u)/scale,z:(fz*f+rz*u)/scale});
 }
 const loX=Math.min(...corners.map(t=>t.x)),hiX=Math.max(...corners.map(t=>t.x)),loZ=Math.min(...corners.map(t=>t.z)),hiZ=Math.max(...corners.map(t=>t.z));
 const cx=clamp(p.x,b.minX-loX,b.maxX-hiX),cz=clamp(p.z,b.minZ-loZ,b.maxZ-hiZ);
 const at=(x,z)=>{const dx=x-cx,dz=z-cz,f=(dx*fx+dz*fz)*scale,u=(dx*rx+dz*rz)*scale,q=1/(1+f*K);
  return {x:W*.5+u*q,y:cy-DEPTH*f*q,front:1+f*K>.05};};
 return {cx,cz,fx,fz,rx,rz,cy,scale,far,near,loX,hiX,loZ,hiZ,at};
}
export function fitRadar(p,yaw,drive,speed,b){
 let v=makeRadarView(p,yaw,drive,speed,b),h=v.at(p.x,p.z);
 // At an extreme corner an arbitrarily rotated viewport cannot both contain the player
 // and stay inside the chart. Select a local map-north bearing there, not a fake centred pin.
 if(!h.front||h.x<1||h.x>W-1||h.y<1||h.y>H-1){
  // North-up orthographic inset is only used at the play boundary. It fits even exactly
  // at a corner; a perspective trapezoid could exclude a genuine edge position.
  const scale=v.scale,cy=H*.5,cx=clamp(p.x,b.minX+W/2/scale,b.maxX-W/2/scale),cz=clamp(p.z,b.minZ+H/2/scale,b.maxZ-H/2/scale);
  return {cx,cz,fx:0,fz:1,rx:1,rz:0,cy,scale,flat:true,loX:-W/2/scale,hiX:W/2/scale,loZ:-H/2/scale,hiZ:H/2/scale,far:H/2,near:-H/2,at:(x,z)=>({x:W/2+(x-cx)*scale,y:cy-(z-cz)*scale,front:true})};
 }
 return v;
}
const circle=(g,x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=c;g.fill();};
const point=(g,x,y,r,fill,stroke='#27343b')=>{circle(g,x,y,r,stroke);circle(g,x,y,Math.max(1,r-1.45),fill);};
// INT16: a bounded north-oriented map tile stays in Canvas2D while its exact
// projective CSS transform follows the current rendered game frame. No full map
// texture upload/resampling per turn. Keep its entire rectangle in front of the
// projective pole, preventing oversized or inverted CSS layers on fast turns.
const PATCH_SCALE=ATLAS_SCALE*2, PATCH_PAD=36, POLE_GUARD=.10;
function patchInFront(v,t){
 if(v.flat)return true;
 const f=v.scale*((v.fx>=0?t.x0-v.cx:t.x1-v.cx)*v.fx+(v.fz>=0?t.z0-v.cz:t.z1-v.cz)*v.fz);
 return 1+K*f>=POLE_GUARD;
}
function patchCovers(v,t,b){
 const x0=Math.max(b.minX,v.cx+v.loX-2),z0=Math.max(b.minZ,v.cz+v.loZ-2),x1=Math.min(b.maxX,v.cx+v.hiX+2),z1=Math.min(b.maxZ,v.cz+v.hiZ+2);
 return t&&t.x0<=x0+1e-7&&t.z0<=z0+1e-7&&t.x1>=x1-1e-7&&t.z1>=z1-1e-7&&patchInFront(v,t);
}
function choosePatch(v,b){
 const a=v.flat?0:K,extent=Math.max(...[v.far,v.near].map(f=>hypot(f,W*.5*(1+f*a))))/v.scale;
 // Axis-aligned square normally covers every bearing at walking speed. A fast
 // vehicle's far-biased frustum may exceed the pole guard: fit its actual
 // quadrilateral bounding box plus safe overscan instead.
 const radius=extent+PATCH_PAD;
 const make=(l,t,r,d)=>({x0:Math.max(b.minX,l),z0:Math.max(b.minZ,t),x1:Math.min(b.maxX,r),z1:Math.min(b.maxZ,d)});
 const circleLimit=v.flat?radius:(1-POLE_GUARD)/(K*v.scale*Math.SQRT2)-1;
 const safeRadius=Math.max(extent,Math.min(radius,circleLimit));
 let t=make(v.cx-safeRadius,v.cz-safeRadius,v.cx+safeRadius,v.cz+safeRadius);
 if(patchCovers(v,t,b))return t;
 for(const pad of [PATCH_PAD,16,2]){
  t=make(v.cx+v.loX-pad,v.cz+v.loZ-pad,v.cx+v.hiX+pad,v.cz+v.hiZ+pad);
  if(patchCovers(v,t,b))return t;
 }
 return t;
}
// Map local canvas coordinates to the exact same world-to-screen projection as
// fitRadar.at(), including the high zoom, boundary fallback and CSS width.
export function radarPlaneMatrix(v,t,scaleX,scaleZ,cssWidth=W){
 const a=v.flat?0:K,dep=v.flat?1:DEPTH,k=cssWidth/W;
 const umx=v.scale*v.rx/scaleX,umz=v.scale*v.rz/scaleZ;
 const fmx=v.scale*v.fx/scaleX,fmz=v.scale*v.fz/scaleZ;
 const u0=v.scale*((t.x0-v.cx)*v.rx+(t.z0-v.cz)*v.rz);
 const f0=v.scale*((t.x0-v.cx)*v.fx+(t.z0-v.cz)*v.fz),q0=1+a*f0;
 return [k*(W*.5*a*fmx+umx),k*(v.cy*a-dep)*fmx,0,a*fmx,
         k*(W*.5*a*fmz+umz),k*(v.cy*a-dep)*fmz,0,a*fmz,
         0,0,1,0,k*(W*.5*q0+u0),k*(v.cy*q0-dep*f0),0,q0];
}
export function createRadar(makeCanvas,plane=null){
 let stage=null,stageG=null,cachedBase=null,lastView=null,lastCSS=null;
 let patch=null,lastGarage=null;
 let lastOverlay=null;
 if(plane)plane.style.willChange='transform';
 function frame(ctx,atlas,b,state){
  const {player:p,gps,drive,speed,heading,vehicleYaw=heading,markers=[],drawGarage}=state;
  const v=fitRadar(p,heading,drive,speed,b), r=ctx.canvas.width/W;
  const a=v.flat?0:K;
  if(plane){
   if(cachedBase!==atlas||lastGarage!==(drawGarage||null)||!patchCovers(v,patch,b)){
    patch=choosePatch(v,b);
    const bw=patch.x1-patch.x0,bh=patch.z1-patch.z0;
    // Grow only in 128px buckets. Frequent crop changes must not allocate
    // and discard a new browser surface per metre or degree of movement.
    const side=Math.max(plane.width,plane.height,128*Math.ceil(Math.max(bw,bh)*PATCH_SCALE/128));
    const pw=side,ph=side;
    if(plane.width!==pw)plane.width=pw;
    if(plane.height!==ph)plane.height=ph;
    patch.sx=pw/bw;patch.sz=ph/bh;
    const g=plane.getContext('2d');
    g.setTransform(1,0,0,1,0,0);
    g.fillStyle='#4e7480';g.fillRect(0,0,pw,ph);
    g.setTransform(patch.sx,0,0,patch.sz,-patch.x0*patch.sx,-patch.z0*patch.sz);
    g.drawImage(atlas,(patch.x0-b.minX)*ATLAS_SCALE,(patch.z0-b.minZ)*ATLAS_SCALE,bw*ATLAS_SCALE,bh*ATLAS_SCALE,patch.x0,patch.z0,bw,bh);
    if(drawGarage)drawGarage(g);
    plane.style.setProperty('--pw',pw+'px');plane.style.setProperty('--ph',ph+'px');
    cachedBase=atlas;lastGarage=drawGarage||null;lastCSS=null;
   }
   const css='matrix3d('+radarPlaneMatrix(v,patch,patch.sx,patch.sz,state.cssWidth||W).join(',')+')';
   if(css!==lastCSS){plane.style.transform=css;lastCSS=css;}
  }else{
   // Standalone Canvas2D export has no DOM plane. Keep the original exact
   // cropped stage and physical-row perspective for image exports/tests.
   const far=v.far+2,near=v.near-2,sw=Math.ceil(W*(1+far*a))+4,sh=Math.ceil(far-near)+2;
   if(!stage||stage.width!==sw||stage.height!==sh){stage=makeCanvas(sw,sh);stageG=stage.getContext('2d');lastView=null;}
   const g=stageG,mid=sw*.5;
   if(!lastView||cachedBase!==atlas||lastView.cx!==v.cx||lastView.cz!==v.cz||lastView.fx!==v.fx||lastView.fz!==v.fz||lastView.scale!==v.scale||lastView.flat!==v.flat){
    const u=v.scale;g.setTransform(1,0,0,1,0,0);g.fillStyle='#4e7480';g.fillRect(0,0,sw,sh);
    g.setTransform(v.rx*u,-v.fx*u,v.rz*u,-v.fz*u,mid-(v.rx*v.cx+v.rz*v.cz)*u,far+(v.fx*v.cx+v.fz*v.cz)*u);
    const x0=Math.max(b.minX,v.cx+v.loX-4),z0=Math.max(b.minZ,v.cz+v.loZ-4),x1=Math.min(b.maxX,v.cx+v.hiX+4),z1=Math.min(b.maxZ,v.cz+v.hiZ+4);
    g.drawImage(atlas,(x0-b.minX)*ATLAS_SCALE,(z0-b.minZ)*ATLAS_SCALE,(x1-x0)*ATLAS_SCALE,(z1-z0)*ATLAS_SCALE,x0,z0,x1-x0,z1-z0);
    if(drawGarage)drawGarage(g);
    lastView=v;cachedBase=atlas;
   }
   ctx.setTransform(r,0,0,ctx.canvas.height/H,0,0);ctx.clearRect(0,0,W,H);
   ctx.save();ctx.globalAlpha=.90;const bands=v.flat?1:ctx.canvas.height;
   for(let i=0;i<bands;i++){
    const y0=i*H/bands,y1=(i+1)*H/bands, y=.5*(y0+y1),f0=v.flat?v.cy-y0:groundAtY(y0,v.cy),f1=v.flat?v.cy-y1:groundAtY(y1,v.cy),f=v.flat?v.cy-y:groundAtY(y,v.cy),width=W*(1+f*a);
    ctx.drawImage(stage,mid-width*.5,far-f0,width,f0-f1,0,y0,W,y1-y0+.05);
   }
   ctx.restore();
  }
  const route=analyseRoute(gps,p,speed),mark=(x,z)=>{const c=v.at(x,z);return c.front&&c.x>=-8&&c.y>=-8&&c.x<=W+8&&c.y<=H+8?c:null;};
  const visible=[];
  for(const m of markers){
   const t=mark(m.x,m.z);if(!t)continue;
   let angle=0;
   if(m.type==='ferry'){const q=v.at(m.x-Math.sin(m.yaw||0),m.z-Math.cos(m.yaw||0));angle=Math.atan2(q.x-t.x,t.y-q.y);}
   visible.push([m,t,angle]);
  }
  const h=v.at(p.x,p.z),ahead=v.at(p.x-sin(vehicleYaw)*2,p.z-cos(vehicleYaw)*2);
  const pin={x:clamp(h.x,15,W-15),y:clamp(h.y,15,H-15)};
  const arrow=Math.atan2(ahead.x-h.x,h.y-ahead.y);
  const nx=v.rz,ny=-v.fz,dist=Math.min((W*.5-10)/Math.max(.000001,Math.abs(nx)),(H*.5-10)/Math.max(.000001,Math.abs(ny)));
  const n={x:W*.5+nx*dist,y:H*.5+ny*dist};if(hypot(n.x-pin.x,n.y-pin.y)<23){if(Math.abs(nx)>Math.abs(ny))n.y=clamp(n.y+(n.y<H/2?24:-24),12,H-12);else n.x=clamp(n.x+(n.x<W/2?24:-24),12,W-12);}
  // A fixed-heading walk with no visible dynamic marker can reuse its
  // transparent HUD even as the live base tile glides beneath it. Cache only
  // a sub-pixel 0.05 logical-pixel signature; never cache a changing GPS path.
  const q=x=>Math.round(x*20);
  let overlayKey=null;
  if(plane&&!route){
   overlayKey=[ctx.canvas.width,ctx.canvas.height,q(h.x),q(h.y),q(pin.x),q(pin.y),q(arrow*12),q(n.x),q(n.y),...visible.flatMap(([m,t,angle])=>[m.type,m.col,q(t.x),q(t.y),q(angle*8)])].join('|');
   if(lastOverlay===overlayKey)return {route,player:h,playerBadge:pin,north:n,view:v,planePatch:patch};
  }
  lastOverlay=overlayKey;
  if(plane){ctx.setTransform(r,0,0,ctx.canvas.height/H,0,0);ctx.clearRect(0,0,W,H);}
  for(const [m,t,angle] of visible){
   if(m.type==='ferry'){ctx.save();ctx.translate(t.x,t.y);ctx.rotate(angle);ctx.fillStyle='#abc9c6';ctx.strokeStyle='#456266';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(3.5,-3.5);ctx.lineTo(3.2,6);ctx.lineTo(-3.2,6);ctx.lineTo(-3.5,-3.5);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
   else point(ctx,t.x,t.y,m.type==='taxi'?5.4:3.7,m.col||'#a2c5ca');
  }
  if(route){
   if(!route.water){
    const pts=gps.waypoints,start=Math.max(0,gps.curWpIdx|0);let prev=p;
    ctx.lineCap=ctx.lineJoin='round';
    // Paths are clipped in camera space before perspective division. No ray can reappear
    // reversed across the HUD when the route loops behind the camera.
    const segments=[];
    for(let j=start;j<pts.length;j++){
     let x=prev.x,z=prev.z,xx=pts[j].x,zz=pts[j].z;prev=pts[j];
     if(Math.max(x,xx)<v.cx+v.loX-5||Math.min(x,xx)>v.cx+v.hiX+5||Math.max(z,zz)<v.cz+v.loZ-5||Math.min(z,zz)>v.cz+v.hiZ+5)continue;
     let f=((x-v.cx)*v.fx+(z-v.cz)*v.fz)*v.scale,ff=((xx-v.cx)*v.fx+(zz-v.cz)*v.fz)*v.scale;
     const floor=v.near-15;if(f<floor&&ff<floor)continue;if(f<floor){const t=(floor-f)/(ff-f);x+=(xx-x)*t;z+=(zz-z)*t;f=floor;}else if(ff<floor){const t=(floor-ff)/(f-ff);xx+=(x-xx)*t;zz+=(z-zz)*t;ff=floor;}
     const p0=v.at(x,z),p1=v.at(xx,zz),width=clamp(8.8/(1+Math.max(0,(f+ff)*.5)*a),3.1,9);
     segments.push([p0,p1,width]);
    }
    const h=v.at(p.x,p.z),gradient=ctx.createLinearGradient(0,Math.max(0,h.y-52),0,Math.max(1,h.y));
    gradient.addColorStop(0,'#4ff7dc');gradient.addColorStop(.76,'#45e9cf');gradient.addColorStop(1,'rgba(70,229,204,.56)');
    for(let pass=0;pass<2;pass++){
     ctx.strokeStyle=pass===0?'rgba(62,122,120,.62)':gradient;
     for(const [u,w,size]of segments){ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(w.x,w.y);ctx.lineWidth=size+(pass===0?2:0);ctx.stroke();}
    }
   }
   const dest=route.water?{x:gps.destX,z:gps.destZ}:gps.waypoints.at(-1),d=mark(dest.x,dest.z);
   if(d){point(ctx,d.x,d.y,7,'#e0fcf0');circle(ctx,d.x,d.y,3.4,'#0b776b');}
  }
  // At an exact map edge keep the true projected anchor; inset its badge with a
  // short leader rather than clipping the whole arrow behind the rounded mask.
  if(hypot(pin.x-h.x,pin.y-h.y)>1){ctx.beginPath();ctx.moveTo(h.x,h.y);ctx.lineTo(pin.x,pin.y);ctx.strokeStyle='#edf2ec';ctx.lineWidth=1.8;ctx.stroke();}
  ctx.save();ctx.translate(pin.x,pin.y);ctx.rotate(arrow);point(ctx,0,0,11.2,'#232a2a','#101518');ctx.beginPath();ctx.moveTo(0,-7.8);ctx.lineTo(5.9,5.7);ctx.lineTo(0,3.2);ctx.lineTo(-5.9,5.7);ctx.closePath();ctx.fillStyle='#fafbf6';ctx.fill();ctx.restore();
  point(ctx,n.x,n.y,8.6,'#141c20','#a2a8a6');ctx.fillStyle='#f0f3f1';ctx.textAlign='center';ctx.font='bold 11px sans-serif';ctx.fillText('N',n.x,n.y+3.7);
  return {route,player:h,playerBadge:pin,north:n,view:v,planePatch:patch};
 }
 return {frame};
}
