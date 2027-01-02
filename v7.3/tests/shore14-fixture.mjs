import fs from 'node:fs';import assert from 'node:assert/strict';
import {shoreMask14,dryBank14,shoreShader14,arrivalNear14,mapDeckPolygons,tessellateMapSea,mapDepthRange,constrainMapView,mapGroundBounds} from '../game/light/map-view.mjs';
const {THREE:T}=Function(fs.readFileSync('assets/engine.js','utf8')+';return HKLIB')();
const src=fs.readFileSync('light/game.js','utf8');
const extract=src.slice(src.indexOf('const k3barriers=[];'),src.indexOf('    window.__kowRoadRows='));
const {shores,water,banks,wc,boom,bounds}=Function('THREE',extract+'return {shores:[k3.d.poly,i4.d.poly],water:hkMap.waterRect,banks:hkMap.banks,wc:hkSites5.byId[47],boom:i4.boom,bounds:hkMap.config.bounds};')(T);
const W=2100,H=1876,x0=-2100,z0=-2200,step=2,edge=Uint8Array.from({length:W*H},(_,i)=>(i*39)%256);
const data=shoreMask14(shores,W,H,x0,z0,step,edge);for(let i=0;i<edge.length;i++)assert.equal(data[2*i],edge[i]);
function ref(x,z){
 // Independent Three point ray against triangulated geometry below.
 return shores.some(p=>p.reduce((hit,[ax,az],i)=>{let [bx,bz]=p[(i+1)%p.length];return az>z!==bz>z&&x<ax+(z-az)/(bz-az)*(bx-ax)?!hit:hit},false))
}
function sample(x,z){
 const u=Math.max(0,Math.min(W-1,(x-x0)/2-.5)),v=Math.max(0,Math.min(H-1,(z-z0)/2-.5)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 const g=(i,j)=>data[2*(Math.min(W-1,i)+W*Math.min(H-1,j))+1]/255;
 return (g(i,j)*(1-a)+g(i+1,j)*a)*(1-b)+(g(i,j+1)*(1-a)+g(i+1,j+1)*a)*b;
}
let near=0,far=0;
const check=(x,z)=>{const g=x<x0||x>x0+W*step||z<z0||z>z0+H*step?.5:sample(x,z),a=g>=.999||(g>.001&&dryBank14(x,z,shores)),b=ref(x,z);assert.equal(a,b,`shore ${x},${z} g=${g}`);if(g>.001&&g<.999)near++;else far++};
for(let x=x0+.63;x<2100;x+=13.93)for(let z=z0+.24;z<1550;z+=19.37)check(x,z);
for(const p of shores)for(let i=0;i<p.length;i++){const [x,z]=p[i],[a,b]=p[(i+1)%p.length],dx=a-x,dz=b-z,l=Math.hypot(dx,dz);if(l===0)continue;
 for(let f=.001;f<1;f+=.007)for(const o of [-5,-2.01,-.5,-.015,.015,.5,2.01,5])check(x+f*dx-o*dz/l,z+f*dz+o*dx/l)}
for(const x of [x0-200,x0-.001,x0+W*step+.001,x0+W*step+250])for(let z=z0-100;z<z0+H*step+100;z+=3.31){check(x,z);assert(!ref(x,z));}
for(const z of [z0-200,z0-.001,z0+H*step+.001,z0+H*step+250])for(let x=x0-100;x<x0+W*step+100;x+=3.31){check(x,z);assert(!ref(x,z));}
for(const [x,z]of [[-33,-300],[-320,-325],[105,-220],[-225,-419],[-400,-575],[200,-400]])assert(!dryBank14(x,z,shores),'ferry channel must remain wet');
assert.equal(arrivalNear14(.05,0,340,450),.05);
assert(arrivalNear14(.05,1,340,370)>8);
assert(arrivalNear14(.05,1,340,2)===.52);
assert.equal(arrivalNear14(.05,1,340,0),.52);
const pos=(p,y=.715)=>{const v=p.map(([x,z])=>new T.Vector2(x,z));return T.ShapeUtils.triangulateShape(v,[]).flatMap(t=>t.reverse().flatMap(i=>[v[i].x,y,v[i].y]))};
const terrain=shores.flatMap(p=>pos(p));const [sx,sz,sw,sh]=water;
const ocean=pos([[sx,sz],[sx+sw,sz],[sx+sw,sz+sh],[sx,sz+sh]],0);
const decks=mapDeckPolygons(shores,banks,wc,boom),actualSea=[...tessellateMapSea(water,decks).positions];
const cases=[];const w=720,h=400;
const cam=new T.PerspectiveCamera(49,w/h,.52,14000);
for(const [eye,look,n] of [[[122,343,-381],[-65,5,70],arrivalNear14(.05,1,340,370)],[[122,343,-381],[-65,5,70],.52],[[43,3,45],[0,0,900],.08],[[0,600,-1400],[150,0,400],.52]]){
 cam.position.set(...eye);cam.lookAt(...look);cam.updateMatrixWorld(true);cam.near=.05;cam.updateProjectionMatrix();const old=[...cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements];cam.near=n;cam.updateProjectionMatrix();
 cases.push({eye,look,old,vp:[...cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements],near:n,kind:'normal'});
}
for(const [x,z,pitch,yaw]of [[-33,150,88,0],[-480,-720,78,.7]]){
 const st={x,z,d:1e8,pitch,yaw};constrainMapView(st,mapGroundBounds(bounds,water),w/h);const a=pitch*Math.PI/180,k=st.d*Math.cos(a),eye=[st.x+Math.sin(yaw)*k,st.d*Math.sin(a),st.z+Math.cos(yaw)*k],look=[st.x,0,st.z];
 cam.fov=42;cam.position.set(...eye);cam.lookAt(...look);cam.updateMatrixWorld(true);cam.near=mapDepthRange(eye[1],st.d).near;cam.updateProjectionMatrix();
 cases.push({eye,look,near:cam.near,vp:[...cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements],kind:'map'});
}
const pip=(x,z,p)=>p.reduce((hit,[a,b],i)=>{const [c,d]=p[(i+1)%p.length];return b>z!==d>z&&x<a+(z-b)*(c-a)/(d-b)?!hit:hit},false);
const probeGen=spec=>{const matrix=new T.Matrix4().fromArray(spec.vp),inverse=matrix.clone().invert(),points=new Map();
 const dry=(x,z)=>ref(x,z)||(spec.kind==='map'&&decks.slice(2).some(p=>pip(x,z,p)));
 for(let x=x0+51;x<x0+sw-20;x+=55)for(let z=z0+61;z<z0+sh-20;z+=49){
  const land=dry(x,z),p=new T.Vector3(x,land?.715:0,z).applyMatrix4(matrix);if(Math.abs(p.x)>.85||Math.abs(p.y)>.85||Math.abs(p.z)>=1)continue;
  const px=Math.floor((p.x+1)*w*.5),py=Math.floor((p.y+1)*h*.5),eye=new T.Vector3(...spec.eye),
   direction=new T.Vector3((px+.5)*2/w-1,(py+.5)*2/h-1,0).applyMatrix4(inverse).sub(eye);
  if(direction.y>=0)continue;
  const at=y=>eye.clone().addScaledVector(direction,(y-eye.y)/direction.y),
    g=at(.715),sea=at(0),actual=dry(g.x,g.z);
  const chosen=actual?g:sea;
  if(chosen.x<sx+20||chosen.x>sx+sw-20||chosen.z<sz+20||chosen.z>sz+sh-20)continue;
  if(![-12,12].every(a=>[-12,12].every(b=>dry(chosen.x+a,chosen.z+b)===actual)))continue;
  // Ground and sea planes can have very different XZ close to a grazing
  // horizon. Do not compare a projected sample that crosses a shoreline.
  if(actual!==dry(sea.x,sea.z))continue;
  points.set(px+':'+py,[px,py,actual?'land':'sea']);
 }return [...points.values()]};
cases.forEach(c=>c.points=probeGen(c));
for(const c of cases)assert(c.points.length>5);
if(process.argv.includes('--json')){
 const path=process.argv[process.argv.indexOf('--json')+1];fs.writeFileSync(path,data);console.log(JSON.stringify({w,h,terrain,ocean,actualSea,decks:decks.slice(2).flatMap(p=>pos(p)),cases,shader:shoreShader14(shores),texture:[W,H]}));
}else console.log(JSON.stringify({coastSamples:near+far,analyticBoundary:near,fastInterior:far,redBytesUnchanged:edge.length,safeArrivalNear:arrivalNear14(.05,1,340,370),tests:'PASS',cases:cases.map(c=>[c.kind,c.points.length,c.near])}));
