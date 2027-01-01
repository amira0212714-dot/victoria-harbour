// Runs against the shipping Three.js r162/GLTFLoader/AMG presentation (not an OBJ proxy).
// npm i --no-save @napi-rs/canvas, then node v7.3/tests/amg-asset-audit.cjs.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {loadImage}=require('@napi-rs/canvas');
const game=path.resolve(__dirname,'../game'),dir=path.join(game,'source/vehicle-integration/assets/mercedes-amg-gt-black-series');
global.window=global;global.self=global;global.ProgressEvent=class {constructor(type,init){Object.assign(this,{type},init)}};
let decoded=0;global.createImageBitmap=async blob=>{const im=await loadImage(Buffer.from(await blob.arrayBuffer()));assert(im.width>1&&im.height>1);decoded++;return im};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{const {THREE:T,GLTFLoader,SkeletonUtils}=HKLIB;
 const {prepareAmgModel}=await import(pathToFileURL(path.join(game,'light/amg-presentation.mjs')));
 const {updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const json=JSON.parse(fs.readFileSync(path.join(dir,'model.gltf'),'utf8')),urls=[];
 assert(json.asset.extras.license.includes('CC-BY-NC-SA-4.0'));assert.equal(json.images.length,29);
 for(const r of [...json.buffers,...json.images]){
  assert(!r.uri.includes('..')&&!r.uri.includes(':'));const bytes=fs.readFileSync(path.join(dir,r.uri));if(r.byteLength)assert.equal(bytes.length,r.byteLength);
  r.uri=URL.createObjectURL(new Blob([bytes],{type:r.uri.endsWith('.png')?'image/png':'application/octet-stream'}));urls.push(r.uri);
 }
 const src=await new GLTFLoader().parseAsync(JSON.stringify(json),'');urls.forEach(u=>URL.revokeObjectURL(u));assert.equal(decoded,29);
 let origT=0;src.scene.traverse(o=>{if(o.isMesh)origT+=o.geometry.index.count/3});assert.equal(origT,230426);
 const {cityBindings}=await import(pathToFileURL(path.join(__dirname,'su7-mode-optics-audit.mjs'))),
 {skyRead74}=await import(pathToFileURL(path.join(game,'light/atmosphere.js'))),city=cityBindings(fs.readFileSync(path.join(game,'light/game.js'),'utf8'),skyRead74);
 const root=prepareAmgModel(src,T,s=>SkeletonUtils.clone(s),city),u=root.userData;
 const box=()=>new T.Box3().setFromObject(root,true),dimensions=box().getSize(new T.Vector3()),near=(a,b,t,msg)=>assert(Math.abs(a-b)<t,msg+' '+a+' vs '+b);
 near(dimensions.x,2.074,.009,'width');near(dimensions.y,1.291,.009,'height');near(dimensions.z,4.6,.012,'length');near(box().min.y,.004,.001,'contact');
 const mesh=[];root.traverse(o=>{if(o.isMesh&&o.visible)mesh.push(o)});let drawn=0;for(const o of mesh){assert(o.userData.su7DynamicPart);drawn+=o.geometry.index.count/3}
 assert.equal(drawn,230426-70-497);assert.equal(u.wheels.length,4);assert.equal(u.frontSteer.length,2);assert.equal(u.paintMats.length,1);assert.equal(u.fpvEyeOffset.right,-.425);
 const eachWheel=u.wheels.map((w,i)=>{const v=w.getWorldPosition(new T.Vector3()),b=new T.Box3().setFromObject(w,true);assert(i<2?v.z<0:v.z>0);assert(i%2?v.x>0:v.x<0);assert(Math.abs(v.y-u.wheelRadii[i])<.02);assert(b.min.y>=.0039&&b.min.y<.012);return v});
 near(eachWheel[2].z-eachWheel[0].z,2.6294,.0001,'wheelbase');near(eachWheel[1].x-eachWheel[0].x,1.656,.0001,'F track');near(eachWheel[3].x-eachWheel[2].x,1.658,.0001,'R track');
 const eligible=o=>o.material.userData.hkVehicleGlass,cabin=mesh.filter(o=>o.userData.vhSourceNode===90),paint=mesh.filter(o=>o.material.userData.isCarBodyPaint);
 assert.equal(cabin.length,5);assert(cabin.every(o=>eligible(o)&&o.material.transparent&&!o.material.depthWrite&&o.material.forceSinglePass&&o.material.transmission===0&&o.material.opacity>.09&&o.material.opacity<.24));
 assert(paint.length===3&&paint.every(o=>o.material.clearcoat===1&&o.geometry.attributes.su7Scuff));
 const tyre=mesh.filter(o=>o.userData.vhPart==='rubber');assert.equal(tyre.length,4);assert(tyre.every(o=>o.material.metalness===0&&o.material.roughness>.8&&o.material.map&&o.material.normalMap));
 const cabinTex=mesh.filter(o=>o.userData.vhSourceNode===74);assert(cabinTex.every(o=>o.material.map&&o.material.normalMap&&o.material.emissiveMap&&!o.material.transparent));
 const lens={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 cabin[0].material.onBeforeCompile(lens);assert(lens.fragmentShader.includes('su7Environment')&&lens.uniforms.hkLaneD===city.probes.street.hkLaneD);
 const layer={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 paint[0].material.onBeforeCompile(layer);assert(layer.vertexShader.includes('vSu7Scuff=su7Scuff')&&layer.fragmentShader.includes('clearcoatRadiance += su7Environment'));
 const mark=()=>paint.reduce((sum,o)=>sum+o.geometry.attributes.su7Scuff.array.filter(x=>x>0).length,0);
 const point=(o)=>o.getWorldPosition(new T.Vector3());const cal=[];
 for(let i=0;i<4;i++){const obj=u.amgWheelHolders[i].children.find(o=>o.userData.vhSourceNode===[7,15,23,31][i]);assert(obj);const child=[];obj.traverse(o=>{if(o.isMesh)child.push(o)});assert.equal(child.length,3);cal.push([child[0],child[0].matrixWorld.clone()])}
 u.su7SprungBody.rotation.set(-.105,0,.08);root.updateMatrixWorld(true);for(let j=0;j<4;j++)assert(eachWheel[j].distanceTo(point(u.wheels[j]))<1e-6);u.su7SprungBody.rotation.set(0,0,0);
 for(let i=0;i<4;i++)u.wheels[i].rotation.x=1.3+i;root.updateMatrixWorld(true);for(const [obj,M] of cal)assert(obj.matrixWorld.equals(M),'caliper rotated WITH the wheel');
 for(let i=0;i<2;i++)u.frontSteer[i].rotation.y=.40-i*.09;root.updateMatrixWorld(true);assert(!cal[0][0].matrixWorld.equals(cal[0][1])&&!cal[1][0].matrixWorld.equals(cal[1][1]));assert(cal[2][0].matrixWorld.equals(cal[2][1]));
 const vertex=(o,i)=>new T.Vector3().fromBufferAttribute(o.geometry.attributes.position,i).applyMatrix4(o.matrixWorld);
 const doorTest=(door,sign)=>{const skin=door.children.find(o=>o.userData.vhSourceNode===82),clear=door.children.find(o=>o.userData.vhSourceNode===90),liner=door.children.find(o=>o.userData.vhSourceNode===74);
  assert(skin&&clear&&liner);const a=skin.geometry.attributes.position;let far=0;for(let n=1;n<a.count;n++)if(vertex(skin,n).z>vertex(skin,far).z)far=n;const before=vertex(skin,far);door.rotation.y=sign*1.02;root.updateMatrixWorld(true);const after=vertex(skin,far);assert((after.x-before.x)*sign>.77);door.rotation.y=0;root.updateMatrixWorld(true)};
 doorTest(u.sedanDoorFR,-1);doorTest(u.sedanDoorFL,1);const sw=u.steeringWheelNode.children[0];assert.equal(sw.geometry.index.count/3,7342);
 const old=sw.matrixWorld.clone();u.steeringWheelNode.rotation.z=.6;root.updateMatrixWorld(true);assert(!sw.matrixWorld.equals(old));
 assert.equal(mark(),0);u.scuffSu7Contact(-1,0,25);const affected=mark();assert(affected>0&&affected<paint.reduce((sum,o)=>sum+o.geometry.attributes.position.count,0)*.12);u.clearSu7Scuffs();assert.equal(mark(),0);
 updateSu7Lamps({mesh:root,lightsOn:true,curSpd:5,turnSignal:-1},true,0);assert(u.su7Lamps.head[0].emissiveIntensity>0&&u.su7Lamps.brake[0].emissiveIntensity>0);assert(u.su7Lamps.left[0].emissiveIntensity>0&&u.su7Lamps.right[0].emissiveIntensity===0);
 assert.equal(u.su7Lamps.left.length,2);assert.equal(u.su7Lamps.right.length,2);assert.equal(u.su7Lamps.reverse.length,1);
 assert.equal(u.su7Lamps.reverse[0].emissiveIntensity,0);
 updateSu7Lamps({mesh:root,lightsOn:false,curSpd:-1.5,turnSignal:1},false,0);assert(u.su7Lamps.reverse[0].emissiveIntensity>0);
 for(const m of u.su7Lamps.left)assert.equal(m.emissiveIntensity,0);for(const m of u.su7Lamps.right)assert(m.emissiveIntensity>0);
 assert(!u.su7Lamps.reverse[0].emissiveMap);assert.equal(mesh.find(o=>o.userData.vhPart==='reverse').geometry.index.count/3,68);
 const clone=prepareAmgModel(src,T,s=>SkeletonUtils.clone(s),city);assert.notEqual(clone.userData.paintMats[0],u.paintMats[0]);
 let countAfterClone=0;src.scene.traverse(o=>{if(o.isMesh)countAfterClone+=o.geometry.index.count/3});assert.equal(countAfterClone,origT);
 console.log(JSON.stringify({three:T.REVISION,imagesDecoded:decoded,sourceMeshes:json.meshes.length,trianglesSource:origT,drawTriangles:drawn,drawMeshes:mesh.length,dimensions:dimensions.toArray(),roadY:u.groundClearance,wheelRadii:u.wheelRadii,doors:[u.sedanDoorFR.children.length,u.sedanDoorFL.children.length],affectedScuffVerts:affected,tests:'PASS'},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
