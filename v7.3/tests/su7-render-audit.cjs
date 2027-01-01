// npm i --no-save @napi-rs/canvas to run outside the supplied tooling.
// Uses shipped Three.js+GLTFLoader and decodes every original image (no WebGL GPU).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {loadImage,createCanvas}=require('@napi-rs/canvas');
const game=path.resolve(__dirname,'../game'),dir=path.join(game,'source/vehicle-integration/assets/xiaomi-su7-ultra/source');
global.window=global;global.self=global;global.ProgressEvent=class {constructor(type,init){Object.assign(this,{type},init)}};
const images=[];global.createImageBitmap=async blob=>{const image=await loadImage(Buffer.from(await blob.arrayBuffer()));images.push([image.width,image.height]);return image};
global.document={createElement(t){assert.equal(t,'canvas');return createCanvas(16,16)}};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE:T,GLTFLoader, SkeletonUtils}=HKLIB, {prepareSu7Model,updateSu7Lamps}=await import(pathToFileURL(path.join(game,'light/su7-presentation.mjs')));
 const json=JSON.parse(fs.readFileSync(path.join(dir,'xiaomi_su7_ultra_nurburgring.gltf'),'utf8')),urls=[];
 for(const row of [...json.buffers,...json.images]){const bytes=fs.readFileSync(path.resolve(dir,row.uri)),type=row.uri.endsWith('png')?'image/png':row.uri.endsWith('jpeg')?'image/jpeg':'application/octet-stream';row.uri=URL.createObjectURL(new Blob([bytes],{type}));urls.push(row.uri)}
 const source=await new GLTFLoader().parseAsync(JSON.stringify(json),'');urls.forEach(u=>URL.revokeObjectURL(u));
 assert.equal(images.length,43);
 const modeAudit=await import(pathToFileURL(path.join(__dirname,'su7-mode-optics-audit.mjs'))),gameSource=fs.readFileSync(path.join(game,'light/game.js'),'utf8');
 const {skyRead74}=await import(pathToFileURL(path.join(game,'light/atmosphere.js'))), city=modeAudit.cityBindings(gameSource,skyRead74);
 const car=prepareSu7Model(source,T,s=>SkeletonUtils.clone(s),city),u=car.userData,mesh=id=>car.getObjectByName('Object_'+id);
 const radii=[],contact=[],mUnique=new Map(),perNode={},indices={};let meshes=0,tris=0;
 car.traverse(o=>{if(!o.isMesh)return;meshes++;assert(o.userData.su7DynamicPart);const m=o.material;mUnique.set(m.name,(mUnique.get(m.name)||0)+1);tris+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;
  // Optional local diagnostic snapshot for independent offline studio reproduction.
  const color=m.color.toArray();perNode[o.name]={name:m.name,base:color,metal:m.metalness,rough:m.roughness,coat:m.clearcoat,alpha:m.opacity,visible:o.visible,bumpScale:m.bumpScale};
  if([50,51,155,158,161,164,166,168].some(i=>o.name==='Object_'+i))indices[o.name]=Array.from(o.geometry.index.array);
 });
 const by=(name,n)=>assert.equal(mUnique.get(name),n,name);
 by('SU7 tread and sidewall rubber',4);by('SU7 graphite forged rim',4);by('SU7 brushed brake disc',4);by('SU7 brake caliper',4);by('SU7 tinted clear glazing',6);
 assert.equal(u.su7DuplicateFacesRemoved,5766);assert.equal(tris,425105);
 // Build fresh position-only triangle sets. This catches a stale trim table
 // that removes 5,766 other triangles while leaving the actual duplicates.
 for(const id of [50,51,155,158,161,164,166,168]){
  const g=mesh(id).geometry,P=g.attributes.position,I=g.index,keys=new Set();
  const pk=Array.from({length:P.count},(_,i)=>[P.getX(i),P.getY(i),P.getZ(i)].join(','));
  for(let k=0;k<I.count;k+=3){const tri=[pk[I.getX(k)],pk[I.getX(k+1)],pk[I.getX(k+2)]].sort().join(':');assert(!keys.has(tri),'coincident skin '+id);keys.add(tri)}
 }
 for(const w of [133,139,145,151]){
  const tire=mesh(w),m=tire.material,uv=tire.geometry.attributes.uv;
  assert.equal(m.metalness,0);assert(m.roughness>.8&&m.color.getHex()<0x3b3b3b);assert(m.bumpMap&&m.map?.isDataTexture);assert(m.map.image.width>=64);
  for(let i=0;i<uv.count;i+=3){const ts=[uv.getX(i),uv.getX(i+1),uv.getX(i+2)];assert(Math.max(...ts)-Math.min(...ts)<4,'cross-seam texture pinching')}
  const b=new T.Box3().setFromObject(tire,true),radius=(b.max.y-b.min.y)/2;radii.push(radius);contact.push(b.min.y);assert(radius>.35&&radius<.37);
 }
 for(const n of [155,158,161,164,166,168]){const m=mesh(n).material;assert(m.transparent&&m.opacity===(n===166?.14:n===168?.255:.23)&&!m.depthWrite&&m.forceSinglePass)}
 for(const n of [19,39,119,174,175,176]){const m=mesh(n).material;assert(m.normalMap);assert(m.emissive.getHex()===0)}
 assert(!mesh(32).visible&&!mesh(49).visible,'blank swatches not drawn');
 assert(mesh(92).material.polygonOffset&&mesh(96).material.polygonOffset);
 assert(mesh(110).material.polygonOffsetFactor<mesh(96).material.polygonOffsetFactor);
 assert.equal(mesh(174).material.normalMap,mesh(53).material.normalMap);
 const sat=mesh(19).material;assert(sat.map&&sat.roughnessMap&&sat.normalMap);
 const before=u.wheels.map(w=>w.getWorldPosition(new T.Vector3()));
 u.su7SprungBody.rotation.set(-.06,0,.045);car.updateMatrixWorld(true);
 for(let i=0;i<4;i++){assert(before[i].distanceTo(u.wheels[i].getWorldPosition(new T.Vector3()))<1e-5)}
 u.updateCluster(68,'D',.4);updateSu7Lamps({mesh:car,curSpd:12,lightsOn:true},true,0);
 assert(mesh(41).material.map.isCanvasTexture);assert(mesh(34).material.emissiveIntensity>0);
 assert.equal(car.position.length(),0);assert.equal(mesh(98),undefined);assert.equal(mesh(94),undefined);
 u.su7SprungBody.rotation.set(0,0,0);car.updateMatrixWorld(true);
 const optics=modeAudit.checkOptics(T,car,gameSource,city,updateSu7Lamps);
 if(process.env.SU7_GLSL)fs.writeFileSync(process.env.SU7_GLSL,JSON.stringify(modeAudit.shaderVariants(T,car)));
 console.log(JSON.stringify(optics,null,2));
 if(process.env.SU7_DIAGNOSTIC)fs.writeFileSync(process.env.SU7_DIAGNOSTIC,JSON.stringify({materials:perNode,indices}));
 console.log(JSON.stringify({three:T.REVISION,decodedImages:images.length,meshes,triangles:tris,duplicateFacesRemoved:u.su7DuplicateFacesRemoved,radii,contact,tests:'materials, ground, geometry, UV, body/wheel separation, live cluster and brake light: PASS'},null,2));
})().catch(e=>{console.error(e);process.exit(1)});
