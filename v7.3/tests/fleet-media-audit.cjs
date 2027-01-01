// Hosted asset transfer regression: real shipped loader and model decoder, no WebGL.
// Usage: node fleet-media-audit.cjs /path/to/vehicle-media/dist
// or --live to fetch exact currently-deployed content from the established vehicle media Site.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {loadImage,createCanvas}=require('@napi-rs/canvas');
const game=path.resolve(__dirname,'../game'),source=process.argv[2],live=source==='--live';
assert(source,'provide local vehicle media dist or --live');
global.window=global;global.self=global;global.ProgressEvent=class {constructor(type,init){Object.assign(this,{type},init)}};
let images=0,requests=0;
global.createImageBitmap=async blob=>{const image=await loadImage(Buffer.from(await blob.arrayBuffer()));images++;return image};
global.document={createElement(t){if(t==='canvas')return createCanvas(16,16);assert.equal(t,'script');return {remove(){}}},head:{appendChild(tag){
 (async()=>{
  try{
   const u=new URL(tag.src);assert.equal(u.origin,'https://victoria-harbour-vehicle-media.firmtruffle32.chatgpt.site');
   assert(/^\/[a-f0-9]{64}\.js$/.test(u.pathname));
   requests++;
   const s=live?await (async()=>{const r=await fetch(u);assert(r.ok,u.href);return await r.text()})():fs.readFileSync(path.join(source,u.pathname.slice(1)),'utf8');
   const m=s.trim().match(/^globalThis\.__vhCarData\("([a-f0-9]{64})","([A-Za-z0-9+/=]+)"\);$/);
   assert(m,'payload wrapper invalid');assert.equal(m[1],u.pathname.slice(1,-3));
   globalThis.__vhCarData(m[1],m[2]);tag.onload();
  }catch(err){console.error(err.message);tag.onerror()}
 })();
}}};
vm.runInThisContext(fs.readFileSync(path.join(game,'assets/engine.js'),'utf8'));
(async()=>{
 const {THREE,GLTFLoader}=HKLIB;
 const {loadHostedCar,loadHostedSu7}=await import(pathToFileURL(path.join(game,'vh-car-media.js')));
 const models=[
  ['SU7',119,()=>loadHostedSu7(GLTFLoader,THREE)],
  ['AMG',39,()=>loadHostedCar(GLTFLoader,THREE,'source/vehicle-integration/assets/mercedes-amg-gt-black-series/model.gltf')],
  ['Cayenne',1412,()=>loadHostedCar(GLTFLoader,THREE,'source/vehicle-integration/assets/porsche-cayenne-turbo-gt/model.gltf')],
  ['GT3 RS',171,()=>loadHostedCar(GLTFLoader,THREE,'source/vehicle-integration/assets/porsche-911-gt3-rs/model.gltf')],
  ['Mission X',217,()=>loadHostedCar(GLTFLoader,THREE,'source/vehicle-integration/assets/porsche-mission-x/model.gltf')],
  ['Phantom Extended',59,()=>loadHostedCar(GLTFLoader,THREE,'source/vehicle-integration/assets/rolls-royce-phantom-extended/model.gltf')]
 ];
 for(const [name,count,run] of models){
  const start=images,before=requests,car=await run();let meshes=0;
  car.scene.traverse(o=>{if(o.isMesh)meshes++});assert.equal(meshes,count,name);
  assert(images>start,name+' decoded no images');
  console.log(name,'mesh count',meshes,'decoded images',images-start,'checksum-verified envelope requests',requests-before);
 }
 console.log('PASS',live?'public hosted vehicle media':'local deployment payloads','real shipped loader and GLTF parser');
})().catch(e=>{console.error(e);process.exitCode=1})
