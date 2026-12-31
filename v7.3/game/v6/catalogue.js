// The catalogue uses the game GLB decoder, transcoder, PBR definition and renderer.
// Bounds are measured before centring for the contact sheet.
import {MeshoptDecoder} from '../p1/lib/mesh.js'
import {fetchSet,skylight} from './quarter.js'
import {finish} from './centralTower.js'
import {KTX2Loader} from '../p1/lib/ktx.js'
async function get(name,json=false){
 const r=await fetch(new URL('./street/'+name,import.meta.url))
 if(!r.ok)throw Error(name+' '+r.status)
 return json?r.json():r.arrayBuffer()
}
export async function catalogue(T,GLTFLoader,renderer){
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const kt=new KTX2Loader().setTranscoderPath(new URL('../p1/lib/',import.meta.url).href).setWorkerLimit(2).detectSupport(renderer)
 const [presets,meta,sky]=await Promise.all([get('surfaces.json',true),get('catalogue.json',true),skylight()])
 const packs=new Map(),items=new Map(),mats=new Map()
 const params=new Map(Object.entries(presets).map(([id,arr])=>[id,arr.slice(1)]))
 const range={value:new T.Vector2(0,1)}
 const scene=new T.Scene(),orbit=new T.Group(),camera=new T.PerspectiveCamera(31,1,.02,15)
 scene.add(orbit);scene.background=new T.Color(0x23313b)
 const hemi=new T.HemisphereLight(0xecf4ff,0xaaa9a9,1.35),sun=new T.DirectionalLight(0xfff1db,3.5)
 sun.position.set(-3,6,4);scene.add(hemi,sun)
 if(sky[2]){
   const a=sky[2],d=new Uint16Array(256*128*4)
   for(let i=0;i<d.length;i++)d[i]=i%4===3?0x3c00:T.DataUtils.toHalfFloat(a[3*(i>>2)+i%4])
   const hdr=new T.DataTexture(d,256,128,T.RGBAFormat,T.HalfFloatType)
   hdr.mapping=T.EquirectangularReflectionMapping;hdr.needsUpdate=true;scene.environment=hdr
 }
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.96
 const list=[...Object.keys(meta).filter(id=>/^(workshop|trees|pavement|highstreet|atelier)$/.test(meta[id].pack)),...Object.keys(presets)]
 async function load(id){
  if(items.has(id))return items.get(id)
  const row=meta[id],keys=row?row.surfaces:[id]
  const sets=await fetchSet(T,renderer,!!globalThis.matchMedia?.("(pointer: coarse)").matches,kt,[...new Set(keys.map(k=>params.get(k)[0]))])
  for(const key of keys)if(!mats.has(key)){
    const m=finish(T,params,sets,range,key,false,null,{value:1})
    if(key==='canopy')m.side=T.DoubleSide
    mats.set(key,m)
  }
  const node=new T.Group();let triangles=0
  if(row){
    if(!packs.has(row.pack)){
      const g=await loader.parseAsync(await get(((row.pack==='highstreet'||row.pack==='atelier')?'../district/':'')+row.pack+'.glb'),'')
      g.scene.updateMatrixWorld(true);packs.set(row.pack,g.scene)
    }
    const src=packs.get(row.pack).getObjectByName(id)
    if(!src)throw Error(id+' missing')
    const objs=[src]
    if(id.startsWith('vitrine'))objs.push(packs.get(row.pack).getObjectByName('stock'+id.slice(-1)+'0'))
    for(const part of objs)part.traverse(o=>{
     if(!o.isMesh)return
     const g=o.geometry
     if(!['position','normal','uv','color'].every(k=>g.attributes[k]?.count===g.attributes.position.count)||!mats.has(o.material.name))throw Error('attributes '+id)
     triangles+=g.index.count/3
     let mat=mats.get(o.material.name)
     if(id.startsWith('vitrine')&&o.material.name==='silver'){
      mat=mat.clone();mat.transparent=true;mat.depthWrite=false;mat.opacity=.25;mat.roughness=.32
     }
     const copy=new T.InstancedMesh(g,mat,1)
     copy.setMatrixAt(0,o.matrixWorld);copy.computeBoundingSphere()
     node.add(copy)
    })
  }else{
    const m=mats.get(id).clone();m.vertexColors=false
    const g=new T.SphereGeometry(.64,64,32)
    // 2 m across the central arc. Keep a single visible seam on the back.
    const uv=g.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*4/presets[id][6],uv.getY(j)*2/presets[id][6])
    const ball=new T.Mesh(g,m);ball.rotation.y=-1.57;node.add(ball)
  }
  const box=new T.Box3().setFromObject(node,true)
  const scale=1/box.getBoundingSphere(new T.Sphere()).radius
  if(!Number.isFinite(scale)||scale<=0)throw Error(id+' extent')
  if(row){
    const a=row.bounds,expected=new T.Vector3(a[1][0]-a[0][0],a[1][2]-a[0][2],a[1][1]-a[0][1])
    const delta=box.getSize(new T.Vector3()).distanceTo(expected)
    if(delta>.008)throw Error(id+' size drift '+delta)
    if(triangles!==row.triangles)console.log('meshopt',id,triangles,row.triangles)
  }
  node.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale)
  node.scale.setScalar(scale);items.set(id,node);return node
 }
 function draw(node,az=.53,pitch=.32,zoom=1,aspect=1,day=1){
   if(orbit.children[0]!==node){orbit.clear();orbit.add(node)}
   camera.aspect=aspect;camera.updateProjectionMatrix()
   const r=4.13/zoom/Math.min(1,aspect)
   camera.position.set(r*Math.sin(az)*Math.cos(pitch),r*Math.sin(pitch),r*Math.cos(az)*Math.cos(pitch))
   camera.lookAt(0,0,0);sun.position.set(day===1?-3:6,day===1?6:1,day===1?4:1)
   renderer.render(scene,camera)
 }
 return {list,load,draw,meta,presets}
}
