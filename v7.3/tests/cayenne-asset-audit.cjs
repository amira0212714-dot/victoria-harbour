// Dependency-free Node: real shipped Three.js/GLTFLoader, production model, all source images/buffers.
// PNG content hashes + zlib decompression are checked here; browser fixture additionally decodes PNGs to GPU.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const game=path.resolve(__dirname,'../game'),dir=path.join(game,'source/vehicle-integration/assets/porsche-cayenne-turbo-gt');
const sha=b=>createHash('sha256').update(b).digest('hex');
const images=new Set();
global.window=global;global.self=global;global.ProgressEvent=class{constructor(t,i){Object.assign(this,{type:t},i)}};
global.createImageBitmap=async blob=>{
 const b=Buffer.from(await blob.arrayBuffer());assert.equal(b.toString('ascii',1,4),'PNG');let off=8,blocks=[];
 while(off+12<=b.length){const n=b.readUInt32BE(off),kind=b.toString('ascii',off+4,off+8);if(kind==='IDAT')blocks.push(b.subarray(off+8,off+8+n));off+=12+n}
 assert(zlib.inflateSync(Buffer.concat(blocks)).length>0);
 images.add(sha(b));return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),close(){}};
};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE:T,GLTFLoader}=HKLIB;
 const {prepareCayenneModel}=await import(pathToFileURL(path.join(game,'light/cayenne-presentation.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const integrity=JSON.parse(fs.readFileSync(path.join(dir,'integrity.json')));const raw=fs.readFileSync(path.join(dir,'model.gltf'));assert.equal(sha(raw),integrity.splitGLTFSHA256);
 const json=JSON.parse(raw);assert.equal(json.asset.extras.author,'Ddiaz Design (https://sketchfab.com/ddiaz-design)');assert.match(json.asset.extras.license,/CC-BY-NC-SA-4.0/);
 assert.equal(json.buffers.length,3);const chunks=json.buffers.map(row=>fs.readFileSync(path.resolve(dir,row.uri)));
 assert(chunks.every(bytes=>bytes.length<=8_000_000));assert.equal(sha(Buffer.concat(chunks)),integrity.geometrySHA256);
 const urls=[];for(const row of [...json.buffers,...json.images]){const bytes=fs.readFileSync(path.resolve(dir,row.uri));assert.equal(sha(bytes),integrity.imageSHA256[row.uri]||integrity.bufferSHA256[row.uri]);row.uri=URL.createObjectURL(new Blob([bytes],{type:row.mimeType||'application/octet-stream'}));urls.push(row.uri)}
 const start=performance.now(),source=await new GLTFLoader().parseAsync(JSON.stringify(json),'');urls.forEach(URL.revokeObjectURL);const afterLoad=performance.now();
 assert.equal(images.size,new Set(Object.values(integrity.imageSHA256)).size);
 const car=prepareCayenneModel(source,T,s=>s.clone(true));const prepMs=performance.now()-afterLoad;
 const u=car.userData,all=[];car.traverse(o=>{if(o.isMesh)all.push(o)});assert.equal(u.modelId,'porsche_cayenne_turbo_gt');assert.equal(u.sourceMeshes,1412);
 assert.equal(all.reduce((s,m)=>s+m.geometry.index.count/3,0),250917);
 assert(all.length<95,'number of draws must be low: '+all.length);assert.equal(all.length,u.renderMeshes);assert(all.every(o=>o.userData.su7DynamicPart));
 const bound=o=>new T.Box3().setFromObject(o,true),a=bound(car);const dims=a.getSize(new T.Vector3()),contacts=u.wheels.map(w=>bound(w).min.y);
 assert(Math.abs(dims.z-4.93972)<.0002&&Math.abs(dims.x-2.19578)<.0002&&Math.abs(dims.y-1.62863)<.0002);assert(contacts.every(x=>Math.abs(x-.004)<.000015));
 assert.equal(u.frontSteer.length,2);assert(u.wheelRadii.every(x=>x>.37&&x<.39));
 const meshlist=o=>{const q=[];o.traverse(n=>{if(n.isMesh)q.push(n)});return q};
 for(let i=0;i<4;i++){
  const tires=meshlist(u.wheels[i]).filter(o=>o.material.name.includes('tread and sidewall'));assert.equal(tires.length,1);const m=tires[0].material;assert(m.map&&m.normalMap&&m.roughness>.8&&m.metalness===0);
  assert.equal(meshlist(u.calipers[i]).length,1);
 }
 const cabins=all.filter(x=>x.material.name.includes('2022InteriorA_Material'));assert(cabins.length>=6&&cabins.every(x=>x.material.map&&x.material.normalMap));
 const glass=all.filter(x=>x.material.userData.hkVehicleGlass);assert(glass.length>=8&&glass.every(x=>x.material.transparent&&!x.material.depthWrite&&x.material.side===T.FrontSide&&x.material.opacity<.20));
 const paint=all.filter(o=>o.material.userData.isCarBodyPaint);assert(paint.length>=6&&paint.every(x=>x.material.clearcoat===1&&x.geometry.attributes.su7Scuff));
 const wheels0=u.wheels.map(o=>o.getWorldPosition(new T.Vector3()));u.su7SprungBody.rotation.x=.055;u.su7SprungBody.rotation.z=.068;car.updateMatrixWorld(true);u.wheels.forEach((o,i)=>assert(o.getWorldPosition(new T.Vector3()).distanceTo(wheels0[i])<1e-9));u.su7SprungBody.rotation.set(0,0,0);car.updateMatrixWorld(true);
 for(let i=0;i<4;i++){const cal=u.calipers[i].matrixWorld.clone();u.wheels[i].rotation.x=2.75;car.updateMatrixWorld(true);assert.deepEqual(u.calipers[i].matrixWorld.elements,cal.elements);u.wheels[i].rotation.x=0}
 const rear=u.wheels[2].matrixWorld.clone();u.frontSteer[0].rotation.y=.33;car.updateMatrixWorld(true);assert.deepEqual(u.wheels[2].matrixWorld.elements,rear.elements);u.frontSteer[0].rotation.y=0;car.updateMatrixWorld(true);
 const doors=[u.sedanDoorFR,u.sedanDoorFL,u.sedanDoorRL,u.sedanDoorRR],doorTris=doors.map(d=>{const q=meshlist(d);assert(q.some(x=>x.material.userData.hkVehicleGlass)&&q.some(x=>x.material.userData.isCarBodyPaint)&&q.some(x=>x.material.name.includes('2022InteriorA_Material')));return q.reduce((s,x)=>s+x.geometry.index.count/3,0)});
 assert(doorTris.every(n=>n>3500));const w=u.wheels[0].matrixWorld.clone(),closed=bound(doors[0]);doors[0].rotation.y=-1;car.updateMatrixWorld(true);assert(bound(doors[0]).min.x<closed.min.x-.34);assert.deepEqual(u.wheels[0].matrixWorld.elements,w.elements);doors[0].rotation.y=0;car.updateMatrixWorld(true);
 const steer=meshlist(u.steeringWheelNode);assert(steer.reduce((s,o)=>s+o.geometry.index.count/3,0)>=7352);assert(u.fpvEyeOffset.right<0&&u.fpvEyeOffset.up>1.30);
 const c={mesh:car,curSpd:16,lightsOn:true,turnSignal:-1};updateSu7Lamps(c,true,0);for(const name of ['head','brake','left'])assert(u.su7Lamps[name].length&&u.su7Lamps[name].every(m=>m.emissiveIntensity>0),'lamp '+name);c.curSpd=-1;updateSu7Lamps(c,false,0);assert(u.su7Lamps.reverse.length&&u.su7Lamps.reverse[0].emissiveIntensity>0);
 u.scuffSu7Contact(-1,.12,22);assert(paint.some(o=>o.geometry.attributes.su7Scuff.array.some(v=>v>0)));u.clearSu7Scuffs();assert(paint.every(o=>o.geometry.attributes.su7Scuff.array.every(v=>v===0)));
 // Compare every triangle's real surface area, integral of UV and original normal incidence,
 // independently of batch order. Compensate handedness of reflected source caliper nodes.
 function measure(scene,adapt){
  const sums=new Float64Array(8),p=new T.Vector3(),q=new T.Vector3(),r=new T.Vector3(),n=new T.Vector3(),N=new T.Matrix3(),cross=new T.Vector3(),v=new T.Vector3(),mat=new T.Matrix4().makeScale(-100,100,-100);
  scene.updateMatrixWorld(true);scene.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,I=g.index.array,P=g.attributes.position,U=g.attributes.uv,A=g.attributes.normal;
   const frame=adapt?o.matrixWorld:mat.clone().multiply(o.matrixWorld);N.getNormalMatrix(frame);const s=frame.determinant()<0?-1:1;
   for(let i=0;i<I.length;i+=3){const a=I[i],b=I[i+1],c=I[i+2];p.fromBufferAttribute(P,a).applyMatrix4(frame);q.fromBufferAttribute(P,b).applyMatrix4(frame);r.fromBufferAttribute(P,c).applyMatrix4(frame);const area=cross.crossVectors(q.sub(p),r.sub(p)).length()*.5;
    sums[0]+=area;sums[1]+=q.lengthSq()+r.lengthSq()+q.distanceToSquared(r);
    if(area>1e-12&&A){n.fromBufferAttribute(A,a).applyNormalMatrix(N);n.add(v.fromBufferAttribute(A,b).applyNormalMatrix(N));n.add(v.fromBufferAttribute(A,c).applyNormalMatrix(N));sums[2]+=s*cross.dot(n)/6;}
    if(U){sums[3]+=(U.getX(a)+U.getX(b)+U.getX(c))*area;sums[4]+=(U.getY(a)+U.getY(b)+U.getY(c))*area}
    if(g.attributes.tangent){const t=g.attributes.tangent;sums[5]+=s*(t.getW(a)+t.getW(b)+t.getW(c))*area;}
   }
  });return Array.from(sums).slice(0,6);
 }
 const src=measure(source.scene,false),out=measure(car,true);for(let i=0;i<src.length;i++)assert(Math.abs(src[i]-out[i])<Math.max(.001,Math.abs(src[i])*.000001),'rig/geometry equality lane '+i+': '+src[i]+' vs '+out[i]);
 console.log(JSON.stringify({sourceMeshes:1412,renderMeshes:all.length,triangles:250917,sourceImages:json.images.length,uniquePngsDecoded:images.size,dimensionsMetres:dims.toArray(),tyreContactMetres:contacts,wheelRadii:u.wheelRadii,vertices:all.reduce((s,m)=>s+m.geometry.attributes.position.count,0),doorTris,sourceSurfaceM2:src[0],runtimeSurfaceM2:out[0],parseMS:Math.round(afterLoad-start),rigMS:Math.round(prepMs),status:'PASS: complete triangle surface, normal orientation, mirrored tangents, UV atlas, doors/wheel controls, lamps, cabin, glass, paint and localized contact'},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
