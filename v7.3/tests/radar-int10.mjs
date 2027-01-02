// Run: node v7.3/tests/radar-int10.mjs. Optional --png=/tmp/map.png and --fixture=/tmp/ref.json.
// Production Three camera, shipped Hong Kong chart and real Canvas2D. Not a GPU/FPS benchmark.
import fs from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
import {RADAR_W as W,RADAR_H as H,ATLAS_SCALE,bakeAtlas,createRadar,formatDistance,fitRadar,analyseRoute} from '../game/light/harbour-radar.mjs';
const require=createRequire(import.meta.url),{createCanvas}=require('@napi-rs/canvas');
const src=fs.readFileSync(new URL('../game/light/game.js',import.meta.url),'utf8');
const {THREE:T}=Function(fs.readFileSync(new URL('../game/assets/engine.js',import.meta.url),'utf8')+';return HKLIB')();
const start=src.indexOf('const k3barriers=[];'),end=src.indexOf('    window.__kowRoadRows=');assert(start>0&&end>start);
const makeSource=Function('THREE',src.slice(start,end)+`return {bounds:hkMap.config.bounds,shores:[k3.d.poly,i4.d.poly],roads:[...k3.d.roads,...i4.d.roads],parks:hkMap.config.mapParks,towers:[...k3.d.towers,...i4.d.towers.map(([x,z,w,d,h])=>[x,z-420,w,d,h])],decks:[...hkMap.banks.map(b=>b.pier.deck),[hkSites5.byId[47].x-hkSites5.byId[47].w/2,hkSites5.byId[47].z-hkSites5.byId[47].d/2,hkSites5.byId[47].w,hkSites5.byId[47].d]],sites:hkSites5.sites,boats:hkSites5.boats,stops:hkMap.config.metro,tram:hkMap.config.tramStops.map(x=>[x,hkIsl.roads.tramZ]),boom:i4.boom};`);
const chart=makeSource(T),b=chart.bounds;assert(chart.towers.length>800&&chart.roads.length>40);
const atlas=bakeAtlas(createCanvas,chart),ctx=createCanvas(W,H).getContext('2d'),r=createRadar(createCanvas);
const pix=(x,y,g=ctx)=>[...g.getImageData(Math.max(0,Math.round(x)),Math.max(0,Math.round(y)),1,1).data];
const city=(x,z)=>pix((x-b.minX)*ATLAS_SCALE,(z-b.minZ)*ATLAS_SCALE,atlas.getContext('2d')).slice(0,3);
assert.deepEqual(city(-230,-370),[78,116,128]);assert.deepEqual(city(-36,16),[131,144,146]);
assert.deepEqual(city(0,-2100),[88,117,103]);
let cameraChecks=0,edgeCases=0;
for(const [x,z]of [[-33,54],[254,212],[-496,-1270],[b.minX+1,b.maxZ-1],[b.maxX-1,b.minZ+1]]){
 for(const drive of [false,true])for(let i=0;i<36;i++){
  const h=i*Math.PI/18,v=fitRadar({x,z},h,drive,i,b),at=v.at(x,z);assert(at.x>=-.001&&at.x<=W+.001&&at.y>=-.001&&at.y<=H+.001);
  assert(v.cx+v.loX>=b.minX-.01&&v.cx+v.hiX<=b.maxX+.01&&v.cz+v.loZ>=b.minZ-.01&&v.cz+v.hiZ<=b.maxZ+.01);
  if(v.flat){edgeCases++;continue;}
  const dep=.83,ch=Math.sqrt(1-dep*dep),L=ch/.00165,D=L/v.scale;
  const cam=new T.PerspectiveCamera(2*Math.atan(H/(2*L))*180/Math.PI,W/H,.1,10000);
  cam.position.set(v.cx-v.fx*D*ch,D*dep,v.cz-v.fz*D*ch);cam.lookAt(v.cx,0,v.cz);cam.updateMatrixWorld();cam.projectionMatrix.elements[9]=2*v.cy/H-1;
  for(const [dx,dz]of [[0,0],[20,0],[0,19],[39,-22]]){
   const c=new T.Vector3(v.cx+dx,0,v.cz+dz).project(cam),q=v.at(v.cx+dx,v.cz+dz);
   assert(Math.abs((c.x+1)*W/2-q.x)<1e-7&&Math.abs((1-c.y)*H/2-q.y)<1e-7);cameraChecks++;
  }
 }
}
const p={x:0,z:190},nav=(wps)=>({active:true,curWpIdx:0,waypoints:wps}),turn=nav([{x:0,z:142},{x:95,z:142}]);
assert.equal(analyseRoute(turn,p).turn.kind,'right');assert.equal(analyseRoute(nav([{x:0,z:142},{x:-95,z:142}]),p).turn.kind,'left');
assert.equal(analyseRoute(nav([{x:0,z:142},{x:0,z:190}]),p).turn.kind,'back');
assert.equal(analyseRoute(nav([{x:0,z:170,transitStop:'ferry'}]),p).turn.text,'前往渡輪碼頭');
assert.equal(analyseRoute(nav([{x:0,z:90},{x:0,z:0}]),p).turn,null);assert.equal(analyseRoute({},p),null);
assert.equal(analyseRoute({active:true,waterMark:true,destX:0,destZ:90},p).total,100);
assert.equal(formatDistance(1360),'1.36 km');assert.equal(formatDistance(33.8),'34 m');
const ink=g=>{const a=g.getImageData(0,0,W,H).data;let n=0,blank=0;for(let j=0;j<a.length;j+=4){if(a[j+3]<200)blank++;if(a[j]<140&&a[j+1]>210&&a[j+2]>155)n++;}return [n,blank];};
const state={player:p,gps:turn,drive:true,speed:3,heading:0,vehicleYaw:0,markers:[]};
const a=r.frame(ctx,atlas,b,state);assert.equal(a.player.x,202);assert(Math.abs(a.player.y-H*.774)<1e-6);
let [cyan,blank]=ink(ctx);assert(cyan>300&&blank===0,`cyan=${cyan}, blank=${blank}`);
assert(pix(a.player.x,a.player.y)[0]>220);
const clear=r.frame(ctx,atlas,b,{...state,gps:null});assert.equal(clear.route,null);assert.equal(ink(ctx)[0],0);
const west=r.frame(ctx,atlas,b,{...state,gps:null,heading:Math.PI/2});assert(a.north.y>H*.9&&west.north.x<W*.08);
// Production browser-plane path: check its CSS 4x4 homography numerically against the
// same Three-tested projection at three real CSS widths and verify stationary cache reuse.
const plane=createCanvas(1,1),ps={setProperty(k,v){this[k]=v;}};plane.style=ps;
const domRadar=createRadar(createCanvas,plane);let planeChecks=0,cacheDraws=0;const drawGarage=()=>cacheDraws++;
for(const width of [115,163.8,404.2]){
 const cfg={...state,cssWidth:width,heading:.84,vehicleYaw:.84,drawGarage};
 const result=domRadar.frame(ctx,atlas,b,cfg),v=result.view;
 const m=new T.Matrix4().fromArray(plane.style.transform.slice(9,-1).split(',').map(Number)),patch=result.planePatch;
 for(const [dx,dz]of [[0,0],[18,29],[-9,13],[11,-4]]){
  const u=(v.cx+dx-patch.x0)*patch.sx,y=(v.cz+dz-patch.z0)*patch.sz;
  const t=new T.Vector4(u,y,0,1).applyMatrix4(m),q=v.at(v.cx+dx,v.cz+dz);
  assert(Math.abs(t.x/t.w-q.x*width/W)<1e-7&&Math.abs(t.y/t.w-q.y*width/W)<1e-7);planeChecks++;
 }
}
assert.equal(cacheDraws,1);
for(const x of [b.minX,b.maxX])for(const z of [b.minZ,b.maxZ]){
 const {player,playerBadge}=domRadar.frame(ctx,atlas,b,{...state,player:{x,z},gps:null,heading:.21});
 assert(player.x>=-1e-6&&player.y>=-1e-6&&player.x<=W+1e-6&&player.y<=H+1e-6);
 assert(playerBadge.x>=15&&playerBadge.x<=W-15&&playerBadge.y>=15&&playerBadge.y<=H-15);
}
const waypoints=[{x:254,z:246},{x:254,z:175},{x:254,z:141},{x:505,z:246}];
const sample={player:waypoints[0],gps:nav(waypoints.slice(1)),drive:true,speed:18,heading:0,vehicleYaw:0,markers:[]};
const fixture=process.argv.find(v=>v.startsWith('--fixture='));if(fixture)fs.writeFileSync(fixture.slice(10),JSON.stringify({chart,sample}));
r.frame(ctx,atlas,b,sample);const png=process.argv.find(v=>v.startsWith('--png='));if(png)fs.writeFileSync(png.slice(6),ctx.canvas.toBuffer('image/png'));
console.log(JSON.stringify({towerFootprints:chart.towers.length,roadPaths:chart.roads.length,parkPlots:chart.parks.length,atlas:[atlas.width,atlas.height],physicalCameraCrossChecks:cameraChecks,cornerFallbacks:edgeCases,cueTests:9,browserPlaneChecks:planeChecks,stationaryCityBlits:cacheDraws,routePixels:cyan,noRoutePixels:0,transparentHoles:blank}));
