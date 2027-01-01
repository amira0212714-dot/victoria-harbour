// Actual shipped Three.js GLTFLoader and exact asset bytes. Node image decoder
// validates the authored PNG payload; browser/GPU fidelity is a separate check.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const game=path.resolve(__dirname,'../game'),dir=path.join(game,'source/vehicle-integration/assets/rolls-royce-phantom-extended');
const sha=b=>createHash('sha256').update(b).digest('hex');const images=[];
global.window=global;global.self=global;global.ProgressEvent=class{constructor(t,i){Object.assign(this,{type:t},i)}};
global.createImageBitmap=async blob=>{
 const b=Buffer.from(await blob.arrayBuffer());assert.equal(b.toString('ascii',1,4),'PNG');let off=8,blocks=[];
 while(off+12<=b.length){const n=b.readUInt32BE(off),kind=b.toString('ascii',off+4,off+8);if(kind==='IDAT')blocks.push(b.subarray(off+8,off+8+n));off+=12+n}
 assert(zlib.inflateSync(Buffer.concat(blocks)).length>0);images.push(sha(b));return {width:b.readUInt32BE(16),height:b.readUInt32BE(20),close(){}};
};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE:T,GLTFLoader}=HKLIB;
 const {preparePhantomModel}=await import(pathToFileURL(path.join(game,'light/phantom-presentation.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const integrity=JSON.parse(fs.readFileSync(path.join(dir,'RIG-VALIDATION.json')));const j=JSON.parse(fs.readFileSync(path.join(dir,'model.gltf'),'utf8'));
 assert.match(j.asset.extras.author,/ig.ghazigfx/);assert.match(j.asset.extras.license,/CC-BY-4.0/);assert.equal(j.buffers.length,11);
 const urls=[];for(const row of [...j.buffers,...j.images]){const bytes=fs.readFileSync(path.resolve(dir,row.uri));if(row.byteLength){assert.equal(bytes.length,row.byteLength);assert(bytes.length<8e6)}else assert.equal(sha(bytes),integrity.imageSHA256);row.uri=URL.createObjectURL(new Blob([bytes],{type:row.mimeType||'application/octet-stream'}));urls.push(row.uri)}
 const start=performance.now(),source=await new GLTFLoader().parseAsync(JSON.stringify(j),'');urls.forEach(URL.revokeObjectURL);const afterLoad=performance.now();
 assert.deepEqual(images,[integrity.imageSHA256]);const originalMaterials=[];source.scene.traverse(o=>{if(o.isMesh)originalMaterials.push(o.material)});
 const car=preparePhantomModel(source,T,s=>s.clone(true));const prepMs=performance.now()-afterLoad;const u=car.userData,all=[];car.traverse(o=>{if(o.isMesh)all.push(o)});
 assert.equal(u.modelId,'rolls_royce_phantom_extended');assert.equal(all.length,59);assert.equal(all.reduce((s,m)=>s+m.geometry.index.count/3,0),774741);
 assert(all.every(o=>o.userData.su7DynamicPart));assert(all.every(m=>!originalMaterials.includes(m.material)));
 const bound=o=>new T.Box3().setFromObject(o),dims=bound(car).getSize(new T.Vector3()),contacts=u.wheels.map(w=>bound(w).min.y);
 assert(Math.abs(dims.z-5.982)<.002&&dims.x>2.13&&dims.x<2.17&&dims.y>1.63&&dims.y<1.66);assert(contacts.every(x=>Math.abs(x-.004)<.0001));
 assert.equal(u.frontSteer.length,2);assert.equal(u.rearSteer.length,2);assert(u.wheelRadii.every(x=>x>.395&&x<.397));
 const meshlist=o=>{const q=[];o.traverse(n=>{if(n.isMesh)q.push(n)});return q};
 for(let i=0;i<4;i++){const tyres=meshlist(u.wheels[i]).filter(o=>o.material.name.includes('rubber tread'));assert(tyres.length>=1&&tyres.every(o=>o.material.color.r<.04&&o.material.roughness>.8&&o.material.metalness===0));
 const badge=u.hubcaps[i].matrixWorld.clone();u.wheels[i].rotation.x=2.75;car.updateMatrixWorld(true);assert.deepEqual(u.hubcaps[i].matrixWorld.elements,badge.elements);u.wheels[i].rotation.x=0}
 const cabin=all.filter(m=>m.material.name.includes('cabin'));assert(cabin.length>=5&&cabin.every(o=>o.material.color.r<.05&&o.material.roughness>.7));
 const glass=all.filter(m=>m.material.userData.hkVehicleGlass);assert(glass.length===7&&glass.every(o=>o.material.transparent&&!o.material.depthWrite&&o.material.opacity<.25));
 const paint=all.filter(m=>m.material.userData.isCarBodyPaint);assert(paint.length>=6&&paint.every(o=>o.material.clearcoat===1&&o.geometry.attributes.su7Scuff));
 const wheels0=u.wheels.map(o=>o.getWorldPosition(new T.Vector3()));u.su7SprungBody.rotation.x=.055;u.su7SprungBody.rotation.z=.068;car.updateMatrixWorld(true);u.wheels.forEach((o,i)=>assert(o.getWorldPosition(new T.Vector3()).distanceTo(wheels0[i])<1e-9));u.su7SprungBody.rotation.set(0,0,0);car.updateMatrixWorld(true);
 const rear=u.wheels[2].matrixWorld.clone();u.frontSteer[0].rotation.y=.33;car.updateMatrixWorld(true);assert.deepEqual(u.wheels[2].matrixWorld.elements,rear.elements);u.frontSteer[0].rotation.y=0;car.updateMatrixWorld(true);
 const doors=[u.sedanDoorFR,u.sedanDoorFL,u.sedanDoorRL,u.sedanDoorRR],doorTris=doors.map(d=>{const q=meshlist(d);assert(q.some(x=>x.material.userData.hkVehicleGlass)&&q.some(x=>x.material.userData.isCarBodyPaint)&&q.some(x=>x.material.name.includes('cabin')));return q.reduce((s,x)=>s+x.geometry.index.count/3,0)});
 const closed=doors.map(bound);u.updateRoadDoors({doorsOpen:true},1);car.updateMatrixWorld(true);assert(u.sedanDoorRL.rotation.y>1&&u.sedanDoorRR.rotation.y<-1);
 const opened=doors.map(bound);assert(opened[0].min.x<closed[0].min.x-.3&&opened[1].max.x>closed[1].max.x+.3&&opened[2].min.x<closed[2].min.x-.3&&opened[3].max.x>closed[3].max.x+.3);
 u.updateRoadDoors({doorsOpen:false},1);const auto={doorsOpen:false,driverDoorAutoOpen:true,_autoCloseDriverDoorTimer:.6};u.updateRoadDoors(auto,.2);assert(u.sedanDoorFR.rotation.y<-.8&&u.sedanDoorFL.rotation.y===0&&u.sedanDoorRL.rotation.y===0&&u.sedanDoorRR.rotation.y===0);assert(Math.abs(auto._autoCloseDriverDoorTimer-.4)<1e-6);u.updateRoadDoors(auto,.5);assert(!auto.driverDoorAutoOpen&&u.doorOpenBlend===0);car.updateMatrixWorld(true);assert(meshlist(u.steeringWheelNode).reduce((s,o)=>s+o.geometry.index.count/3,0)===3056);
 const c={mesh:car,curSpd:16,lightsOn:true,turnSignal:-1};updateSu7Lamps(c,true,0);for(const name of ['head','brake','left'])assert(u.su7Lamps[name].length&&u.su7Lamps[name].every(m=>m.emissiveIntensity>0),'lamp '+name);c.curSpd=-1;updateSu7Lamps(c,false,0);assert(u.su7Lamps.reverse.length&&u.su7Lamps.reverse[0].emissiveIntensity>0);
 u.scuffSu7Contact(-1,.12,22);assert(paint.some(o=>o.geometry.attributes.su7Scuff.array.some(v=>v>0)));u.clearSu7Scuffs();assert(paint.every(o=>o.geometry.attributes.su7Scuff.array.every(v=>v===0)));
 console.log(JSON.stringify({sourceTriangles:integrity.sourceTriangles,renderTriangles:integrity.repackedTriangles,renderMeshes:all.length,dimensionsMetres:dims.toArray(),tyreContacts:contacts,wheelRadii:u.wheelRadii,wheelCenters:wheels0.map(v=>v.toArray()),doorTris,parseMS:Math.round(afterLoad-start),rigMS:Math.round(prepMs),paint:paint.length,glass:glass.length,lamps:Object.fromEntries(Object.entries(u.su7Lamps).map(([k,v])=>[k,v.length])),status:'PASS'},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
