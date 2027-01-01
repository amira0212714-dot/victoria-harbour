// Exact production GLTFLoader + original split asset + GT3 presentation test.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {loadImage}=require('@napi-rs/canvas');
const game=path.resolve(__dirname,'../game'),dir=path.join(game,'source/vehicle-integration/assets/porsche-911-gt3-rs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
global.window=global;global.self=global;global.ProgressEvent=class {constructor(type,init){Object.assign(this,{type},init)}};
let decoded=0;global.createImageBitmap=async blob=>{const im=await loadImage(Buffer.from(await blob.arrayBuffer()));assert(im.width>1&&im.height>1);decoded++;return im};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{const {THREE:T,GLTFLoader,SkeletonUtils}=HKLIB;
 const {prepareGT3Model}=await import(pathToFileURL(path.join(game,'light/gt3-presentation.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const json=JSON.parse(fs.readFileSync(path.join(dir,'model.gltf'),'utf8')),split=JSON.parse(fs.readFileSync(path.join(dir,'split-images.json'),'utf8')),hashes=JSON.parse(fs.readFileSync(path.join(dir,'source-images.sha256.json'),'utf8')),urls=[];
 assert.equal(json.images.length,44);assert.equal(json.asset.extras.author,'VTDAT23');assert(json.asset.extras.license.includes('CC-BY-4.0'));
 for(const r of [...json.buffers,...json.images]){
  assert(!r.uri.includes('..')&&!r.uri.includes(':'));
  const s=split[r.uri],bytes=s?Buffer.concat(s.parts.map(p=>fs.readFileSync(path.join(dir,p)))):fs.readFileSync(path.join(dir,r.uri));
  if(s){assert.equal(bytes.length,s.size);assert.equal(hash(bytes),s.sha256);assert(s.parts.every(p=>fs.statSync(path.join(dir,p)).size<8e6))}
  if(r.byteLength)assert.equal(bytes.length,r.byteLength);else assert.equal(hash(bytes),hashes[r.uri]);
  r.uri=URL.createObjectURL(new Blob([bytes],{type:r.uri.endsWith('.png')?'image/png':'application/octet-stream'}));urls.push(r.uri)
 }
 const src=await new GLTFLoader().parseAsync(JSON.stringify(json),'');urls.forEach(u=>URL.revokeObjectURL(u));assert.equal(decoded,44);
 let origT=0,origM=0;src.scene.traverse(o=>{if(o.isMesh){origM++;origT+=o.geometry.index.count/3}});assert.equal(origT,824904);assert.equal(origM,171);
 const {cityBindings}=await import(pathToFileURL(path.join(__dirname,'su7-mode-optics-audit.mjs'))),
 {skyRead74}=await import(pathToFileURL(path.join(game,'light/atmosphere.js'))),city=cityBindings(fs.readFileSync(path.join(game,'light/game.js'),'utf8'),skyRead74);
 const root=prepareGT3Model(src,T,s=>SkeletonUtils.clone(s),city),u=root.userData;
 const box=()=>new T.Box3().setFromObject(root,true),dimensions=box().getSize(new T.Vector3()),near=(a,b,t,msg)=>assert(Math.abs(a-b)<t,msg+' '+a+' vs '+b);
 near(dimensions.x,2.025,.009,'width');near(dimensions.y,1.279,.009,'height');near(dimensions.z,4.609,.012,'length');near(box().min.y,.004,.001,'ground');
 const mesh=[];root.traverse(o=>{if(o.isMesh&&o.visible)mesh.push(o)});let drawn=0;for(const o of mesh){assert(o.userData.su7DynamicPart);drawn+=o.geometry.index.count/3}
 assert.equal(drawn,824904-6818);assert.equal(u.wheels.length,4);assert.equal(u.frontSteer.length,2);assert.equal(u.rearSteer.length,2);assert.equal(u.paintMats.length,1);
 const eachWheel=u.wheels.map((w,i)=>{const v=w.getWorldPosition(new T.Vector3()),b=new T.Box3().setFromObject(w,true);assert(i<2?v.z<0:v.z>0);assert(i%2?v.x>0:v.x<0);assert(Math.abs(v.y-u.wheelRadii[i])<.01);near(b.min.y,.004,.001,'wheel contact '+i);return v});
 near(eachWheel[2].z-eachWheel[0].z,2.45710665,.0001,'wheelbase');near(eachWheel[1].x-eachWheel[0].x,1.60363966,.0001,'F track');near(eachWheel[3].x-eachWheel[2].x,1.57046795,.0001,'R track');
 const cabin=mesh.filter(o=>o.material.userData.hkVehicleGlass),paint=mesh.filter(o=>o.material.userData.isCarBodyPaint),tyres=mesh.filter(o=>o.material.name==='GT3 genuine textured dark tyre');
 assert.equal(cabin.length,4);assert(cabin.every(o=>o.material.transparent&&!o.material.depthWrite&&o.material.forceSinglePass&&o.material.transmission===0));
 assert(paint.length===3&&paint.every(o=>o.material.clearcoat===1&&o.material.normalMap&&o.geometry.attributes.su7Scuff));
 assert.equal(tyres.length,4);assert(tyres.every(o=>o.material.metalness===0&&o.material.roughness>.8&&o.material.map&&o.material.normalMap));
 const lens={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 cabin[0].material.onBeforeCompile(lens);assert(lens.fragmentShader.includes('su7Environment')&&lens.uniforms.hkLaneD===city.probes.street.hkLaneD);
 const layer={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 paint[0].material.onBeforeCompile(layer);assert(layer.vertexShader.includes('vSu7Scuff=su7Scuff')&&layer.fragmentShader.includes('clearcoatRadiance += su7Environment'));
 const mark=()=>paint.reduce((sum,o)=>sum+o.geometry.attributes.su7Scuff.array.filter(x=>x>0).length,0);
 const point=o=>o.getWorldPosition(new T.Vector3());
 const beforeCal=u.calipers.map(o=>o.children[0].matrixWorld.clone());
 u.su7SprungBody.rotation.set(-.105,0,.08);root.updateMatrixWorld(true);for(let j=0;j<4;j++)assert(eachWheel[j].distanceTo(point(u.wheels[j]))<1e-6);u.su7SprungBody.rotation.set(0,0,0);
 for(let i=0;i<4;i++)u.wheels[i].rotation.x=1.3+i;root.updateMatrixWorld(true);for(let i=0;i<4;i++)assert(u.calipers[i].children[0].matrixWorld.equals(beforeCal[i]));
 u.frontSteer[0].rotation.y=.4;u.frontSteer[1].rotation.y=.31;u.rearSteer[0].rotation.y=-.06;u.rearSteer[1].rotation.y=-.06;root.updateMatrixWorld(true);
 for(let i=0;i<4;i++)assert(!u.calipers[i].children[0].matrixWorld.equals(beforeCal[i])); 
 const vertex=(o,i)=>new T.Vector3().fromBufferAttribute(o.geometry.attributes.position,i).applyMatrix4(o.matrixWorld);
 for(const [door,sign] of [[u.sedanDoorFR,-1],[u.sedanDoorFL,1]]){
  const skin=door.children.find(o=>o.material.userData.isCarBodyPaint),clear=door.children.find(o=>o.material.userData.hkVehicleGlass);
  assert(skin&&clear);assert(door.children.length>=10);
  let ix=0;const a=skin.geometry.attributes.position;for(let n=1;n<a.count;n++)if(vertex(skin,n).z>vertex(skin,ix).z)ix=n;
  const before=vertex(skin,ix);door.rotation.y=sign*1.02;root.updateMatrixWorld(true);const after=vertex(skin,ix);assert((after.x-before.x)*sign>.77);
  door.rotation.y=0;root.updateMatrixWorld(true);
 }
 const sw=u.steeringWheelNode.children[0],old=sw.matrixWorld.clone();u.steeringWheelNode.rotation.z=.6;root.updateMatrixWorld(true);assert(!sw.matrixWorld.equals(old));
 assert.equal(mark(),0);u.scuffRoadContact(-.95,0,25);const affected=mark();assert(affected>0&&affected<paint.reduce((sum,o)=>sum+o.geometry.attributes.position.count,0)*.25);u.clearRoadScuffs();assert.equal(mark(),0);
 for(const name of ['head','brake','reverse','left','right'])assert(u.su7Lamps[name].length>0,name);
 updateSu7Lamps({mesh:root,lightsOn:true,curSpd:5,turnSignal:-1},true,0);assert(u.su7Lamps.head[0].emissiveIntensity>0&&u.su7Lamps.brake[0].emissiveIntensity>0);assert(u.su7Lamps.left[0].emissiveIntensity>0&&u.su7Lamps.right[0].emissiveIntensity===0);
 updateSu7Lamps({mesh:root,lightsOn:false,curSpd:-1.5,turnSignal:1},false,0);assert(u.su7Lamps.reverse[0].emissiveIntensity>0);
 assert(u.su7Lamps.left.every(m=>m.emissiveIntensity===0));assert(u.su7Lamps.right.every(m=>m.emissiveIntensity>0));
 let after=0;src.scene.traverse(o=>{if(o.isMesh)after+=o.geometry.index.count/3});assert.equal(after,origT);
 console.log(JSON.stringify({three:T.REVISION,imagesDecoded:decoded,sourceMeshes:origM,trianglesSource:origT,drawTriangles:drawn,drawMeshes:mesh.length,dimensions:dimensions.toArray(),roadY:u.groundClearance,wheelRadii:u.wheelRadii,doors:[u.sedanDoorFR.children.length,u.sedanDoorFL.children.length],affectedScuffVerts:affected,lamps:Object.fromEntries(Object.entries(u.su7Lamps).map(([k,v])=>[k,v.length])),tests:'PASS'},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
