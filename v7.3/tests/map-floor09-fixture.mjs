// Actual world coastline + authored deck footprint and production map camera.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {mapDeckPolygons,tessellateMapSea,createMapSeaGeometry,mapGroundBounds,constrainMapView,mapDepthRange} from '../game/light/map-view.mjs';
const {THREE:T}=Function(fs.readFileSync('assets/engine.js','utf8')+';return HKLIB')();
const src=fs.readFileSync(new URL('../game/light/game.js',import.meta.url),'utf8');
const poly=k=>JSON.parse(src.match(new RegExp('const '+k+'=\\(\\(\\)=>\\{\\s*const d=(\\{.*?\\}), segs=','s'))[1]).poly;
const shores=[poly('k3'),poly('i4')],water=JSON.parse(src.match(/const waterRect=(\[-2100,-2200,4200,3750\])/)[1]);
const banks=[{pier:{deck:[-47.2,0,22.4,38]}},{pier:{deck:[-573.2,-708,22.4,38]}}];
const sites=JSON.parse(src.match(/const sites=(\[.*?\]),byId=/)[1]);const wc=sites.find(s=>s.id===47);
const dx=390,dz=24,l=Math.hypot(dx,dz),boom={x:1009,z:-817,a:1399,b:-793,u:dx/l,v:dz/l,w:4.8};
const polygons=mapDeckPolygons(shores,banks,wc,boom),geo=tessellateMapSea(water,polygons);
assert.ok(geo.area>0&&geo.area<water[2]*water[3]);
const bound=mapGroundBounds({minX:-1850,maxX:1930,minZ:-2190,maxZ:1550},water);
const mesh=new T.Mesh(createMapSeaGeometry(T,water,polygons),new T.MeshBasicMaterial());
mesh.updateMatrixWorld();const ray=new T.Raycaster();
const inside=(x,z,p)=>p.reduce((inside,[a,b],i)=>{const [c,d]=p[(i+1)%p.length];return ((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))?!inside:inside},false);
const dry=(x,z)=>polygons.some(p=>inside(x,z,p));
let n=0,land=0,sea=0;
for(let x=water[0]+3.37;x<water[0]+water[2];x+=19.13)for(let z=water[1]+2.53;z<water[1]+water[3];z+=17.37){
 ray.set(new T.Vector3(x,20,z),new T.Vector3(0,-1,0));
 const got=ray.intersectObject(mesh).length>0;
 assert.equal(got,!dry(x,z),JSON.stringify({x,z,got}));n++;if(got)sea++;else land++;
}
const positions=p=>{
 const points=p.map(([x,z])=>new T.Vector2(x,z));
 return T.ShapeUtils.triangulateShape(points,[]).flatMap(t=>t.reverse().flatMap(i=>[points[i].x,.715,points[i].y]));
};
const terrain=polygons.flatMap(positions);
const actualSea=[...geo.positions];
const [x0,z0,w,h]=water,x1=x0+w,z1=z0+h;
const fullSea=[x0,0,z0,x0,0,z1,x1,0,z1,x0,0,z0,x1,0,z1,x1,0,z0];
const underwater=[];
const rectangles=[];
for(const [x,z]of [[-30,-300],[-250,-390],[300,-440],[-560,-480],[120,-360],[100,-400]]){
 if(dry(x,z))continue;
 const y=-.08,w=45,d=28;rectangles.push([x,z]);
 underwater.push(x-w,y,z-d,x-w,y,z+d,x+w,y,z+d,x-w,y,z-d,x+w,y,z+d,x+w,y,z-d);
}
const W=480,H=270,aspect=W/H,cases=[];
for(const spec of [{x:-33,z:150,d:360,pitch:80,yaw:0},{x:-33,z:-260,d:1e8,pitch:88,yaw:Math.PI/2},{x:-560,z:-720,d:1e8,pitch:78,yaw:Math.PI/2},{x:429,z:-859,d:1000,pitch:56,yaw:.35}]){
 const st={...spec};constrainMapView(st,bound,aspect);
 const camera=new T.PerspectiveCamera(42,aspect,1,14000),p=st.pitch*Math.PI/180,c=st.d*Math.cos(p);
 camera.position.set(st.x+Math.sin(st.yaw)*c,st.d*Math.sin(p),st.z+Math.cos(st.yaw)*c);camera.lookAt(st.x,0,st.z);
 camera.updateMatrixWorld(true);camera.updateProjectionMatrix();
 const vp=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements.slice(),clip=mapDepthRange(camera.position.y,st.d);
 camera.near=clip.near;camera.far=clip.far;camera.updateProjectionMatrix();
 const fixed=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements.slice();
 // Screen probe at a true interior floor point, far from shore/deck boundaries.
 const probes=[];
 for(let x=x0+37;x<x1;x+=55)for(let z=z0+31;z<z1;z+=55){
  const v=new T.Vector3(x,dry(x,z)?.715:0,z).project(camera);
  if(Math.abs(v.x)>.88||Math.abs(v.y)>.88||v.z>=1)continue;
  const want=dry(x,z);
  if(![-12,12].every(a=>[-12,12].every(b=>dry(x+a,z+b)===want)))continue;
  const px=Math.floor((v.x+1)*.5*W),py=Math.floor((v.y+1)*.5*H);
  if(Math.min(px,py,W-px,H-py)<4)continue;
  probes.push([px,py,want?'land':'sea']);
 }
 for(const [x,z]of rectangles){
  const v=new T.Vector3(x,0,z).project(camera);
  if(Math.abs(v.x)<.8&&Math.abs(v.y)<.8)probes.push([Math.floor((v.x+1)*.5*W),Math.floor((v.y+1)*.5*H),'sea']);
 }
 cases.push({distance:st.d,eyeY:camera.position.y,near:clip.near,vp,fixed,probes});
}
if(process.argv.includes('--json'))console.log(JSON.stringify({W,H,terrain,actualSea,fullSea,underwater,cases}));
else console.log('Actual water triangle raycast classification:',n,'shore/deck',land,'sea',sea,'triangles',geo.positions.length/9,'area',geo.area.toFixed(3),'; camera cases',cases.map(c=>[c.distance.toFixed(1),c.near.toFixed(2),c.probes.length]));
