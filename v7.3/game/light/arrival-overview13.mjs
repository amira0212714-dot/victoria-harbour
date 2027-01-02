// Arrival 13: read-only, low-detail 3D architectural model of this game's actual Hong Kong.
// All geometry is baked OFFLINE from the world/plot data. No Three/WebGL, title-time loads,
// simulation, geographic lookup, fake progress or renderer changes. This is not a screenshot.
import packed from './arrival-geometry13.mjs';
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),mix=(a,b,q)=>a+(b-a)*q,SZ=24;
export function unpackScene13(){
 const raw=atob(packed),nums=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer);let i=0;
 const n=()=>nums.getInt16((i++)*2,true),rows=()=>Array.from({length:n()},()=>Array.from({length:n()},n));
 const shores=rows(),roads=rows(),parks=rows(),decks=rows(),buildings=rows(),trees=rows(),models=Array.from({length:n()},rows);
 if(i*2!==nums.byteLength)throw Error('arrival chart length');
 return {shores,roads,parks,decks,buildings,trees,models};
}
function pairs(vals){const a=[];for(let i=0;i<vals.length;i+=2)a.push([vals[i],vals[i+1]]);return a}
const box=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
const boxC=(x,z,w,d)=>box(x-w/2,z-d/2,w,d);
const rect=(g,p)=>{g.beginPath();for(let i=0;i<p.length;i++)i?g.lineTo(p[i][0],p[i][1]):g.moveTo(...p[0]);g.closePath()};
function vector(c,fn){return 'rgb('+c.map(x=>clamp(Math.round(fn(x)),0,255)).join(',')+')'}
function modelView(w,h){
 // Same orientation and physical vantage as the entrance crane; full-rate renderer can pick
 // a collision-safe alternate rail on a restored save. Keeping the ground plane in perspective
 // is essential: road widths and the foreshortening of every storey are in WORLD metres.
 const eye=[126,381,-368],at=[47,0,243],az=Math.atan2(at[0]-eye[0],at[2]-eye[2]),sa=Math.sin(az),ca=Math.cos(az);
 const dip=Math.atan2(eye[1]-at[1],Math.hypot(at[0]-eye[0],at[2]-eye[2])),sd=Math.sin(dip),cd=Math.cos(dip),F=h/(2*Math.tan(46*Math.PI/360)),cy=h*.47;
 function cam(x,y,z){x-=eye[0];z-=eye[2];y-=eye[1];const v=x*sa+z*ca;return [x*-ca+z*sa,-y*cd-v*sd,v*cd-y*sd]}
 const screen=p=>[w*.50+F*p[0]/p[2],cy+F*p[1]/p[2]];
 const point=(x,y,z)=>screen(cam(x,y,z));
 function polygon(coords,height=0){
  let a=coords.map(p=>cam(p[0],p.length===3?p[1]:height,p.at(-1))),v=[];
  for(let j=0;j<a.length;j++){const p=a[j],q=a[(j+1)%a.length],yes=p[2]>=12,other=q[2]>=12;
   if(yes)v.push(p);if(yes!==other){const t=(12-p[2])/(q[2]-p[2]);v.push([mix(p[0],q[0],t),mix(p[1],q[1],t),12])}}
  return v.map(screen);
 }
 return {eye,cam,point,polygon,focus:point(-33,1,54)};
}
const tar=[110,115,116],silt=[183,182,170],clay=[233,233,224],pale=[215,219,215],glass=[131,151,154],stone=[183,174,155];
function rng(seed){return()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export function bakePlate13(canvas,scene,texture,mat=false){
 const g=canvas.getContext('2d',{alpha:false}),w=canvas.width,h=canvas.height,V=modelView(w,h),L=w/1200;
 const fill=(arr,col)=>{if(arr.length<3)return;rect(g,arr);g.fillStyle=col;g.fill()};
 const ground=(pts,col,y=0)=>fill(V.polygon(pts,y),col);
 function line(a,b,col,width=1){g.strokeStyle=col;g.lineWidth=width;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}
 const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,mat?'#c2d1d0':'#e3e7e4');grad.addColorStop(.52,mat?'#96b3b4':'#dee4e1');grad.addColorStop(1,mat?'#769da3':'#d1dcd9');g.fillStyle=grad;g.fillRect(0,0,w,h);
 // Bay light: thin highlights stay flat on the water (covered by the real shore polygon).
 const random=rng(93);for(let i=0;i<Math.min(4200,w*2.1);i++){
  const x=random()*w,y=random()*h;g.fillStyle=mat?'rgba(228,234,219,'+(.08+random()*.25)+')':'rgba(255,255,249,'+(.12+random()*.18)+')';
  g.fillRect(x,y,(1+random()*12)*(.35+y/h)*L,.5+random()*.32*L)
 }
 for(const a of scene.shores){const p=pairs(a);ground(p,mat?'#898f87':'#bdc7c1',-2);ground(p,mat?'#bdb7a7':'#dfdfd5',1)}
 for(const [x,z,b,d]of scene.parks)ground(box(x,z,b,d),mat?'#8e9c80':'#cbd3c6',1.2);
 for(const [x,z,b,d]of scene.decks)ground(box(x,z,b,d),mat?'#aba293':'#d7d9cd',1.25);
 // Project metric-width road polygons, including diagonal ground streets; no axis-aligned grid.
 for(const r of scene.roads){const pts=pairs(r.slice(1));for(let j=1;j<pts.length;j++){
  const [x,z]=pts[j-1],[u,v]=pts[j],dx=u-x,dz=v-z,ds=Math.hypot(dx,dz)||1,nx=-dz/ds*r[0]/2,nz=dx/ds*r[0]/2;
  ground([[x+nx,z+nz],[u+nx,v+nz],[u-nx,v-nz],[x-nx,z-nz]],mat?(r[0]>=16?'#8a8c86':'#9d9e92'):'#c4c8be',1.22);
  if(r[0]>=14&&V.cam((x+u)/2,1,(z+v)/2)[2]>70){g.setLineDash([3.1*L,4.8*L]);line(V.point(x,1.3,z),V.point(u,1.3,v),mat?'rgba(239,224,180,.55)':'rgba(253,253,242,.55)',Math.max(.46,L*.65));g.setLineDash([])}
 }}
 const rows=[];for(const b of scene.buildings){
  const [x,z,ww,dd,bh,id,sz,turn]=b;let height=bh,levels=[];
  if(Math.hypot(x-43,z-68)<2)continue; // old clock site is excluded; its replacement is below.
  const full=scene.models[id];if(full){
   const scale=sz/2000,sn=[0,1,0,-1][turn&3],cs=[1,0,-1,0][turn&3];
   levels.push([boxC(x,z,ww,dd),1,1+bh,-1]);
   for(const [a,b,...p]of full){
    const ring=pairs(p).map(([u,v])=>[x+(u*cs+v*sn)*scale,z+(v*cs-u*sn)*scale]);height=1+bh+b*scale;
    levels.push([ring,1+bh+a*scale,height,id]);
   }
  }else levels.push([boxC(x,z,ww,dd),1,1+height,-1]);
  const mid=V.cam(x,0,z),roof=V.point(x,height,z),base=V.point(x,0,z),rad=900*(ww+dd+25)/Math.max(80,mid[2])*L;
  if(mid[2]<15||Math.max(base[1],roof[1])< -rad||Math.min(base[1],roof[1])>h+rad||roof[0]<-rad||roof[0]>w+rad)continue;
  rows.push({x,z,id,levels,k:mid[2],bh,height,ww,dd});
 }
 // Clock tower dimensions from v6/geo/kcr, x43 z68 (not the displaced legacy procedural site).
 // Architectural LOD retains its brick shaft, contrasting dial storey, octagonal lantern and mast.
 const clockLevels=[];for(const [y,t,wide,round]of [[1,3,10.5,0],[3,8,6.5,0],[8,31,5.9,0],[31,36,7.0,0],[36,39,6.6,0],[39,43.4,4.6,1],[43.4,45.2,2.4,1],[45.2,50.5,.36,1]]){
  const ring=round?Array.from({length:8},(_,i)=>[43+wide*.5*Math.cos(i*Math.PI/4),68+wide*.5*Math.sin(i*Math.PI/4)]):boxC(43,68,wide,wide);
  clockLevels.push([ring,y,t,-2]);
 }
 rows.push({x:43,z:68,id:-2,levels:clockLevels,k:V.cam(43,0,68)[2],height:50.5,ww:10.5,dd:10.5});
 rows.sort((a,b)=>b.k-a.k);
 // A geometrically projected contact shadow (shared sun direction), not a blurred outline.
 for(const b of rows){const [r]=b.levels[0],ux=-b.height*.30,uz=b.height*.14;ground([...r,[r[2][0]+ux,r[2][1]+uz],[r[3][0]+ux,r[3][1]+uz],[r[0][0]+ux,r[0][1]+uz]],mat?'rgba(45,54,60,.21)':'rgba(92,103,101,.15)',1.4)}
 for(const [x,z,palm]of scene.trees){const cc=V.cam(x,1,z);if(cc[2]<50)continue;const a=V.point(x,1,z),b=V.point(x,palm?9:7,z),r=Math.max(.55,Math.abs(b[1]-a[1])*.34);if(b[0]<-8||b[0]>w+8||b[1]<-8||b[1]>h+8)continue;
  line(a,b,mat?'#898777':'#b2b7ab',Math.max(.6,L));g.fillStyle=mat?'#798b71':'#c2cdbb';g.beginPath();g.ellipse(b[0],b[1],r*1.1,r,0,0,7);g.fill()}
 const fScale=texture?texture.width/(16*SZ):1;
 for(const B of rows)for(const [ring,bottom,top,id] of B.levels){
  const len=ring.length;if(len<3||top-bottom<.06)continue;
  const roofPts=V.polygon(ring,top);
  const plaster=id===-2?(bottom===8?[166,116,97]:[208,199,172]):id<0?silt:(id%5<3?glass:stone);
  for(let j=0;j<len;j++){
   const [x,z]=ring[j],[u,v]=ring[(j+1)%len],ux=u-x,uz=v-z,n=Math.hypot(ux,uz)||1,nx=uz/n,nz=-ux/n;
   if(nx*(V.eye[0]-x)+nz*(V.eye[2]-z)<=0)continue;
   const poly=V.polygon([[x,bottom,z],[u,bottom,v],[u,top,v],[x,top,z]]);
   if(poly.length!==4)continue;
   const illum=.85+.16*(nx*.89-nz*.45);fill(poly,vector(mat?plaster:pale,k=>k*illum));
   const [bl,br,tr,tl]=poly,aw=Math.hypot(tr[0]-tl[0],tr[1]-tl[1]),ah=Math.hypot(tl[0]-bl[0],tl[1]-bl[1]);
   if(mat&&texture&&id>=0&&aw*ah>30&&aw>2&&ah>4){
    g.save();rect(g,poly);g.clip();g.globalAlpha=.48;g.transform((tr[0]-tl[0])/SZ,(tr[1]-tl[1])/SZ,(bl[0]-tl[0])/SZ,(bl[1]-tl[1])/SZ,...tl);
    g.drawImage(texture,(id%16)*SZ*fScale,(id/16|0)*SZ*fScale,SZ*fScale,SZ*fScale,-.3,-.3,SZ+.7,SZ+.7);g.restore();
   }
   if(mat&&aw>5&&ah>6&&id>=0){const count=Math.min(26,Math.floor((top-bottom)/3.7));g.beginPath();for(let m=1;m<count;m++){const t=m/count;g.moveTo(mix(bl[0],tl[0],t),mix(bl[1],tl[1],t));g.lineTo(mix(br[0],tr[0],t),mix(br[1],tr[1],t))}g.strokeStyle='rgba(218,223,213,.35)';g.lineWidth=Math.max(.42,L*.58);g.stroke()}
   if(id===-2&&bottom===31){const p=V.point((x+u)/2,33.65,(z+v)/2);g.beginPath();g.arc(...p,Math.max(.6,Math.min(aw*.24,ah*.32)),0,7);g.fillStyle=mat?'#f5eacf':'#fbfaf0';g.fill()}
  }
  fill(roofPts,vector(mat?(id<0?[194,187,168]:[186,183,170]):clay,k=>k*(.975+.024*Math.sin(B.x+B.z))));
  if(roofPts.length>2){rect(g,roofPts);g.strokeStyle=mat?'rgba(231,224,199,.48)':'rgba(255,255,245,.65)';g.lineWidth=.54*L;g.stroke()}
 }
 // Atmospheric perspective restores depth to distant blocks. No boundary card, skyline photo,
 // text or fake percentage is painted over the geometry.
 const haze=g.createLinearGradient(0,0,0,h*.59);
 haze.addColorStop(0,mat?'rgba(215,218,202,.46)':'rgba(243,244,234,.37)');haze.addColorStop(1,'rgba(230,235,222,0)');g.fillStyle=haze;g.fillRect(0,0,w,h*.59);
 return {buildings:rows.length,focus:V.focus};
}
export function compose13(g,white,paint,q,scratch){
 const w=white.width,h=white.height;
 g.drawImage(white,0,0);if(!paint||q<=0)return;
 if(q>=.999){g.drawImage(paint,0,0);return}
 const c=scratch.getContext('2d'),[x,y]=modelView(w,h).focus,t=clamp(q),end=Math.hypot(Math.max(x,w-x),Math.max(y,h-y)/.69),feather=Math.max(20,.115*end),r=t*(end+2*feather)-feather;
 if(r+feather<=0)return;
 c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='copy';c.drawImage(paint,0,0);c.globalCompositeOperation='destination-in';c.save();c.translate(x,y);c.scale(1,.69);
 const gr=c.createRadialGradient(0,0,Math.max(0,r-feather),0,0,Math.max(1,r+feather));gr.addColorStop(0,'#000');gr.addColorStop(1,'transparent');c.fillStyle=gr;c.fillRect(-w*2,-h*3,w*4,h*6);c.restore();c.globalCompositeOperation='source-over';
 g.drawImage(scratch,0,0);
}
function surface13(w,h){
 if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function arrivalDriver13(out,notify,make=surface13){
 let white,paint,scratch,scene,tex,timer=0,paintJob=0,to=0,shown=0,dead=false,reduced=false,ready=false;
 const ctx=out.getContext('2d',{alpha:false});if(!ctx)throw Error('2D unavailable');
 function screen(){if(dead||!white)return;compose13(ctx,white,paint,shown,scratch)}
 function motion(){timer=0;if(dead||!paint)return;shown=reduced?to:Math.min(to,shown+.085);screen();if(to-shown>.001)timer=setTimeout(motion,64)}
 function wake(){if(!dead&&!timer&&paint&&to-shown>.001)timer=setTimeout(motion,0)}
 function rebake(){if(dead||!white)return;clearTimeout(paintJob);paintJob=setTimeout(()=>{if(dead)return;try{paint=make(out.width,out.height);bakePlate13(paint,scene,tex,true);screen();wake()}catch{notify('material-failed')}},0)}
 return {
  size(w,h,rm=false){if(dead)return;reduced=rm;
   if(w===out.width&&h===out.height&&white)return;
   out.width=w;out.height=h;scene||=unpackScene13();white=make(w,h);paint=null;scratch=make(w,h);
   const stats=bakePlate13(white,scene,null,false);screen();if(!ready){ready=true;notify('first',stats)}rebake();
  },
  texture(t){if(dead){t?.close?.();return}tex?.close?.();tex=t;rebake()},
  progress(p){if(!Number.isFinite(p)||dead)return;to=Math.max(to,clamp(p/100));wake()},
  dispose(){if(dead)return;dead=true;clearTimeout(timer);clearTimeout(paintJob);tex?.close?.();tex=white=paint=scratch=scene=null},
 };
}
const inWorker=typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope;
async function actualSurfaces(signal){
 const r=await fetch(new URL('./arrival-surfaces13.webp',import.meta.url),{signal});if(!r.ok)throw Error('surfaces '+r.status);
 return createImageBitmap(await r.blob());
}
if(inWorker){
 let driver,abort;
 self.onmessage=e=>{const m=e.data;
  try{if(m.cmd==='open'){abort=new AbortController();driver=arrivalDriver13(m.canvas,(event,stats)=>self.postMessage({event,stats}));driver.size(m.w,m.h,m.rm);
    actualSurfaces(abort.signal).then(t=>driver?.texture(t)).catch(()=>{});
   }else if(m.cmd==='size')driver?.size(m.w,m.h,m.rm);
   else if(m.cmd==='progress')driver?.progress(m.p);else if(m.cmd==='stop'){abort?.abort();driver?.dispose();self.close()}
  }catch{self.postMessage({event:'error'})}
 };
}
export function mountArrivalOverview(host,{reducedMotion=false}={}){
 if(!host)throw Error('Missing arrival host');
 let cvs,worker,driver,observer,closed=false,started=false,first,settled=false,timer,safety,resizeTimer,p=0,abort=new AbortController();
 const firstPaint=new Promise(r=>first=r);
 function done(ok,stats){if(settled)return;settled=true;clearTimeout(safety);first(ok);if(ok)host.dataset.overview='painted';if(stats)host.dataset.buildings=String(stats.buildings)}
 function viewport(){const r=host.getBoundingClientRect();let w=Math.max(1,Math.round(r.width||innerWidth)),h=Math.max(1,Math.round(r.height||innerHeight));
  const s=Math.min(devicePixelRatio||1,1.35,(started?1000:1440)/Math.max(w,h),Math.sqrt((started?560000:1152000)/(w*h)));return [Math.max(1,Math.round(w*s)),Math.max(1,Math.round(h*s))]}
 function canvas(){cvs=document.createElement('canvas');cvs.setAttribute('aria-hidden','true');cvs.style.cssText='display:block;width:100%;height:100%;';host.replaceChildren(cvs)}
 function fallback(){if(closed||started)return;started=true;worker?.terminate();worker=null;canvas();
  try{driver=arrivalDriver13(cvs,(event,stats)=>{if(event==='first')done(true,stats)});driver.size(...viewport(),reducedMotion);driver.progress(p);
   if(typeof createImageBitmap==='function')actualSurfaces(abort.signal).then(t=>driver?.texture(t)).catch(()=>{});
  }catch{done(false)}
 }
 function resize(){if(closed)return;const [w,h]=viewport();if(worker)worker.postMessage({cmd:'size',w,h,rm:reducedMotion});else driver?.size(w,h,reducedMotion)}
 function teardown(){if(closed)return;closed=true;done(false);abort.abort();observer?.disconnect();clearTimeout(resizeTimer);clearTimeout(timer);clearTimeout(safety);
  worker?.terminate();worker=null;driver?.dispose();driver=null;host.replaceChildren();host.dataset.overview='stopped'}
 function reveal(){if(closed)return;host.style.opacity='0';if(reducedMotion)teardown();else timer=setTimeout(teardown,360)}
 host.style.opacity='1';host.style.transition=reducedMotion?'none':'opacity 320ms ease-out';host.dataset.overview='starting';canvas();
 try{
  if(typeof Worker!=='function'||!cvs.transferControlToOffscreen)throw Error('main fallback');
  const off=cvs.transferControlToOffscreen(),[w,h]=viewport();worker=new Worker(new URL('./arrival-overview13.mjs',import.meta.url),{type:'module',name:'harbour-architectural-view'});
  worker.onmessage=e=>{if(e.data.event==='first')done(true,e.data.stats);else if(e.data.event==='error')fallback()};
  worker.onerror=fallback;worker.postMessage({cmd:'open',canvas:off,w,h,rm:reducedMotion},[off]);safety=setTimeout(fallback,1100);
 }catch{fallback()}
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(resize,100)});observer.observe(host)}
 return {firstPaint,progress(value){if(closed||!Number.isFinite(value))return;p=Math.max(p,clamp(value,0,100));if(worker)worker.postMessage({cmd:'progress',p});else driver?.progress(p)},reveal,dispose:teardown};
}
