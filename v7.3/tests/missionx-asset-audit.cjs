// Uses shipped Three.js/GLTFLoader, original byte hashes and real factory.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const game=path.resolve(__dirname,'../game'),dir=path.join(game,'source/vehicle-integration/assets/porsche-mission-x');
const sha=b=>createHash('sha256').update(b).digest('hex');
const images=new Set();
global.window=global;global.self=global;global.ProgressEvent=class{constructor(t,i){Object.assign(this,{type:t},i)}};
global.createImageBitmap=async blob=>{
 const b=Buffer.from(await blob.arrayBuffer());assert.equal(b.toString('ascii',1,4),'PNG');let off=8,blocks=[];
 while(off+12<=b.length){const n=b.readUInt32BE(off),kind=b.toString('ascii',off+4,off+8);if(kind==='IDAT')blocks.push(b.subarray(off+8,off+8+n));off+=12+n}
 assert(zlib.inflateSync(Buffer.concat(blocks)).length>0);images.add(sha(b));return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),close(){}};
};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE:T,GLTFLoader}=HKLIB;
 const {prepareMissionXModel}=await import(pathToFileURL(path.join(game,'light/missionx-presentation.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const integrity=JSON.parse(fs.readFileSync(path.join(dir,'integrity.json'))),raw=fs.readFileSync(path.join(dir,'model.gltf'));
 assert.equal(sha(raw),integrity.splitGLTFSHA256);const j=JSON.parse(raw);assert.match(j.asset.extras.license,/CC-BY-NC-SA-4.0/);
 assert.equal(j.buffers.length,7);assert.equal(j.images.length,49);assert.equal(j.accessors.length,1772);
 const chunks=j.buffers.map(row=>fs.readFileSync(path.resolve(dir,row.uri)));assert(chunks.every(b=>b.length<=7_500_000));assert.equal(sha(Buffer.concat(chunks)),integrity.geometrySHA256);
 // Optional original GLB verifies all individual accessor bytes and 49 image bytes.
 if(process.argv[2]){
  const orig=fs.readFileSync(process.argv[2]);assert.equal(sha(orig),integrity.sourceGLBSHA256);
  const jslen=orig.readUInt32LE(12),o=JSON.parse(orig.subarray(20,20+jslen)),bin=orig.subarray(28+jslen);
  for(let i=0;i<j.accessors.length;i++){
   const a=o.accessors[i],b=j.accessors[i],av=o.bufferViews[a.bufferView],bv=j.bufferViews[b.bufferView],n=a.count*{SCALAR:4,VEC2:8,VEC3:12,VEC4:16}[a.type];
   const start=(av.byteOffset||0)+(a.byteOffset||0),start2=(bv.byteOffset||0)+(b.byteOffset||0);
   assert(bin.subarray(start,start+n).equals(chunks[bv.buffer].subarray(start2,start2+n)));
  }
  for(let i=0;i<j.images.length;i++){
   const v=o.bufferViews[o.images[i].bufferView],start=v.byteOffset||0;
   assert(bin.subarray(start,start+v.byteLength).equals(fs.readFileSync(path.join(dir,j.images[i].uri))));
  }
  assert.deepEqual(j.materials,o.materials);assert.deepEqual(j.meshes,o.meshes);
 }
 const urls=[];for(const row of [...j.buffers,...j.images]){const bytes=fs.readFileSync(path.join(dir,row.uri));assert.equal(sha(bytes),integrity.imageSHA256[row.uri]||integrity.bufferSHA256[row.uri]);row.uri=URL.createObjectURL(new Blob([bytes],{type:row.mimeType||'application/octet-stream'}));urls.push(row.uri)}
 const start=performance.now(),source=await new GLTFLoader().parseAsync(JSON.stringify(j),'');urls.forEach(URL.revokeObjectURL);const loaded=performance.now();
 assert.equal(images.size,new Set(Object.values(integrity.imageSHA256)).size);
 const car=prepareMissionXModel(source,T,s=>s.clone(true));const ms=performance.now()-loaded,u=car.userData;
 const meshes=o=>{const a=[];o.traverse(x=>{if(x.isMesh)a.push(x)});return a},all=meshes(car),bound=o=>new T.Box3().setFromObject(o,true);
 const dims=bound(car).getSize(new T.Vector3()),contacts=u.wheels.map(o=>bound(o).min.y);
 assert.equal(u.modelId,'porsche_mission_x');assert.equal(u.sourceMeshes,217);assert.equal(u.sourceTriangles,590774);
 assert.equal(u.renderTriangles,582253);assert.equal(all.reduce((n,o)=>n+o.geometry.index.count/3,0),582253);
 assert(all.length<180);assert.equal(all.length,u.renderMeshes);
 assert(all.every(o=>o.userData.su7DynamicPart));
 assert(Math.abs(dims.z-4.5587)<.005&&Math.abs(dims.x-2.0347)<.005);assert(contacts.every(x=>Math.abs(x-.004)<.00002));
 assert.equal(u.wheels.length,4);assert.equal(u.frontSteer.length,2);
 const paint=all.filter(o=>o.material.userData.isCarBodyPaint);assert(paint.length>=4&&paint.every(o=>o.material.clearcoat===1&&o.geometry.attributes.su7Scuff));
 const glass=all.filter(o=>o.material.userData.hkVehicleGlass);assert(glass.length>=3&&glass.every(o=>o.material.transparent&&!o.material.depthWrite&&o.material.opacity<.2));
 const tyre=u.wheels.map(o=>meshes(o).find(x=>x.material.name.includes('tyre tread')));assert(tyre.every(o=>o&&o.material.map&&o.material.normalMap&&o.material.metalness===0&&o.material.roughness>.8));
 for(let i=0;i<4;i++){
  const cal=u.calipers[i].matrixWorld.clone(),m=u.wheels[i].matrixWorld.clone();u.wheels[i].rotation.x=1.6;car.updateMatrixWorld(true);
  assert.deepEqual(u.calipers[i].matrixWorld.elements,cal.elements);assert.notDeepEqual(u.wheels[i].matrixWorld.elements,m.elements);u.wheels[i].rotation.x=0;
 }
 const rear=u.wheels[2].matrixWorld.clone();u.frontSteer[0].rotation.y=.33;car.updateMatrixWorld(true);assert.deepEqual(u.wheels[2].matrixWorld.elements,rear.elements);u.frontSteer[0].rotation.y=0;
 const doors=[u.sedanDoorFR,u.sedanDoorFL],closed=doors.map(bound),dtris=doors.map(o=>meshes(o).reduce((n,x)=>n+x.geometry.index.count/3,0));
 assert(doors.every(o=>meshes(o).some(x=>x.material.userData.hkVehicleGlass)&&meshes(o).some(x=>x.material.userData.isCarBodyPaint)));
 assert(dtris.every(n=>n>16000));
 const state={doorsOpen:true};for(let i=0;i<100;i++)u.updateRoadDoors(state,1/60);car.updateMatrixWorld(true);
 const open=doors.map(bound);assert(open[0].max.y>closed[0].max.y+.25);assert(open[1].max.y>closed[1].max.y+.25);
 assert(open[0].min.x<closed[0].min.x-.25&&open[1].max.x>closed[1].max.x+.25);assert(open.every(a=>a.min.y>.004));
 state.doorsOpen=false;state.driverDoorAutoOpen=true;state._autoCloseDriverDoorTimer=.4;
 for(let i=0;i<100;i++)u.updateRoadDoors(state,1/60);assert.equal(state.driverDoorAutoOpen,false);assert.equal(u.doorOpenBlend,0);
 car.updateMatrixWorld(true);assert(bound(doors[0]).min.distanceTo(closed[0].min)<.0001);
 assert(u.fpvEyeOffset.right<0);assert(meshes(u.steeringWheelNode).reduce((n,x)=>n+x.geometry.index.count/3,0)>58000);
 assert(Object.values(u.su7Lamps).every(a=>a.length>0));const c={mesh:car,curSpd:16,lightsOn:true,turnSignal:-1};updateSu7Lamps(c,true,0);for(const k of ['head','brake','left'])assert(u.su7Lamps[k].every(m=>m.emissiveIntensity>0));c.curSpd=-2;updateSu7Lamps(c,false,0);assert(u.su7Lamps.reverse.every(m=>m.emissiveIntensity>0));
 u.scuffSu7Contact(-.8,.05,25);assert(paint.some(o=>o.geometry.attributes.su7Scuff.array.some(v=>v>0)));u.clearSu7Scuffs();assert(paint.every(o=>o.geometry.attributes.su7Scuff.array.every(v=>v===0)));
 // Independent full retained triangle area and UV integrals. Re-centering,
 // individual wheel contact correction, and rigid group changes cannot alter area.
 const measure=(scene,original)=>{
  const sums=new Float64Array(4),p=new T.Vector3(),q=new T.Vector3(),r=new T.Vector3(),n=new T.Vector3(),tmp=new T.Vector3(),N=new T.Matrix3(),C=new T.Vector3();
  const scale=new T.Matrix4().makeScale(-100,100,-100);scene.updateMatrixWorld(true);
  scene.traverse(o=>{
   if(!o.isMesh)return;
   const g=o.geometry,I=g.index.array,P=g.attributes.position,U=g.attributes.uv,A=g.attributes.normal,F=original?scale.clone().multiply(o.matrixWorld):o.matrixWorld;N.getNormalMatrix(F);
   const sign=F.determinant()<0?-1:1;let runs=o.userData.mxTriangleRuns,ri=0,left=original?runs[1]:0;
   for(let k=0;k<I.length;k+=3){
    if(original){if(left===0){ri+=2;left=runs[ri+1];}left--;if(runs[ri]==='skip')continue;}
    const a=I[k],b=I[k+1],c=I[k+2];
    p.fromBufferAttribute(P,a).applyMatrix4(F);q.fromBufferAttribute(P,b).applyMatrix4(F);r.fromBufferAttribute(P,c).applyMatrix4(F);
    const area=C.crossVectors(q.sub(p),r.sub(p)).length()*.5;sums[0]+=area;
    if(U){sums[1]+=(U.getX(a)+U.getX(b)+U.getX(c))*area;sums[2]+=(U.getY(a)+U.getY(b)+U.getY(c))*area}
    if(A){n.fromBufferAttribute(A,a).applyNormalMatrix(N).add(tmp.fromBufferAttribute(A,b).applyNormalMatrix(N)).add(tmp.fromBufferAttribute(A,c).applyNormalMatrix(N));sums[3]+=sign*C.dot(n)/6;}
   }
  });return sums;
 };
 const src=measure(source.scene,true),dst=measure(car,false);
 for(let i=0;i<src.length;i++)assert(Math.abs(src[i]-dst[i])<Math.max(.002,Math.abs(src[i])*.000002),'geometry area / UV / orientation lane '+i+' '+src[i]+' vs '+dst[i]);
 const ranges=xs=>xs.map(x=>[x.min.toArray(),x.max.toArray()]);
 console.log(JSON.stringify({sourceMeshes:u.sourceMeshes,sourceTriangles:u.sourceTriangles,renderTriangles:u.renderTriangles,renderMeshes:u.renderMeshes,originalImageCount:j.images.length,uniquePNGsDecoded:images.size,contacts,dimensions:dims.toArray(),wheelRadii:u.wheelRadii,doorTris:dtris,sourceRetainedSurfaceM2:src[0],runtimeSurfaceM2:dst[0],closedDoors:ranges(closed),openDoors:ranges(open),parseMs:Math.round(loaded-start),rigMs:Math.round(ms),status:'PASS; source bytes, materials, actual wheel and door geometry, timing, lamps, paint/normal maps and contact'},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
