import {plant,rooms,foliage,dressWindows,bindWindows} from './night.js';
// Measured on the existing C3 plots. Coordinates are in metres, y is relative to the 0.715 deck.
// This layer never edits the navigation graph, seating anchors, colliders or vehicle simulation.
import {MeshoptDecoder} from '../p1/lib/mesh.js';
import {site,coverage,fetchSet,fade} from './quarter.js';
import {plot,finish} from './centralTower.js';
const PI=Math.PI,H=PI/2,clamp=x=>Math.max(0,Math.min(1,x)),deckY=.715;
export function layout(tst,legacy=[]){
 const rows=[];
 function add(id,x,z,a=0,s=1,h=0){rows.push({id,x,z,a,s,h})}
 const planter=(x,z,a,b,tree='')=>{
   add('bed'+b,x,z,a);
   for(const r of [-1.63,-.63,.58,1.61]){
     if(tree&&Math.abs(r)<1)continue;
     add('shrub'+(r>0?b:1-b),x+r*Math.cos(a),z-r*Math.sin(a),r*2.26+a,.73+.14*Math.cos(r*2.72+b),.543)
   }
   if(tree)add(tree,x,z,x*2.1+z*.4,.93+.058*Math.sin(x+z),.528)
 };
 // Tactile ridges point along the path. End caps mark the crossing.
 function walk(x,z,a,n){
  for(let i=0;i<n;i++)add('guide'+(i<2||i>=n-2?1:0),x+Math.sin(a)*.30*i,z+Math.cos(a)*.30*i,a,1,-.015)
 }
 if(tst){
  for(const {id,x,z,yaw}of legacy){
   if(id==='bed')planter(x,z,yaw,x<60?0:1);
   else add(id+'0',x,z,id==='bench'?yaw+PI:yaw)
  }
  const a=Math.atan2(30,93);
  for(let j=0;j<11;j++){
    const d=39.6+2.4*j;
    add('quay'+(j%2),-43+d*Math.cos(a)+.4*Math.sin(a),38-d*Math.sin(a)+.4*Math.cos(a),a)
  }
  // The old basin is 5.62 x 28.24. Leave a walking aisle on both sides.
  for(const s of [-1,1]){
    const x=43+s*6.63;
    for(let i=0;i<4;i++){
      let z=29.9+9.03*i;
      planter(x,z,H,(s===1?0:1),'palm'+((i+(s<0?1:0))%2));
      if(i<3)add('bench0',x,z+4.43,-s*H);
    }
    for(let z of [25.7,43.3,60.8])add('lamp0',43+8.85*s,z,H);
    add('bin0',x,25.95);add('potted0',43+5.8*s,74.84);
    for(let z of [30,42.3,54.67])add('drain0',43+3.44*s,z,H,1,-.019);
    for(let z of [36,52])add('lid0',43+11.2*s,z,.69,1,-.021);
  }
  for(const [x,z]of [[6,42],[10,62],[14,82],[18,100],[70,31.5],[84,31.5],[66,53.8],[82,54.7],[23,47]])
    planter(x,z,0,x%4===0?1:0,'tree'+(x%4===0?1:0));
  for(const [x,z,a] of [[11,44,PI],[11,65,H],[21,100,-H],[66,51,PI],[82,52,PI],[54,40.8,PI],[81,40.8,PI]])add('bench1',x,z,a);
  for(const [x,z]of [[15,32],[18,58],[24,77],[60,59],[76,59],[89.6,64],[54.9,84],[25,99]])add('lamp0',x,z);
  for(const x of [63,69.2,77,83])add('potted1',x,63.3);
  for(const x of [32,47.9])add('potted0',x,77.3);
  walk(57.1,68,0,61);
  for(let x=8;x<92;x+=11.5)add('bar0',x,110.21+.0748*x);
  for(let x=28;x<47;x+=2.10)add('kerb0',x,111.48+.0748*x,-.0747,1,-.084);
  add('street0',24,111.4,0);add('hydrant0',7,108.5,PI);add('power0',89,99.52,-H);
  add('ring0',3,24.74,.312);add('ring1',19.78,19.41,.312);
  for(const x of [11,53,84])add('postLight0',x,111.5+.0748*x,-H);
 }else{
  for(const s of [-1,1]){
   for(const z of [-1288,-1300.6,-1311.8]){
    const x=s===-1?-527.85:-486.73;
    planter(x,z,H,1,'tree'+(z===-1300.6?1:0))
   }
   const x=-506.9+s*15.4;
   planter(x,-1271.9,0,1,'tree'+(s>0?1:0));
   add('bench1',x,-1274.52,PI);
   add('bin1',x+2.93*s,-1274.08);
   for(let z of [-1276.7,-1294.5,-1306.4,-1318.7])add('postLight1',s<0?-527.6:-486.81,z,H);
   add('lid1',x,-1268.16,.22,1,-.021);
  }
  for(const x of [-524,-513.21,-501.59,-490.23]){
   planter(x,-1326.7,0,1,'tree'+(x<-512?1:0));add('bench1',x,-1324.69);
   add('postLight1',x,-1330.22);
  }
  for(const x of [-548,-537,-531])add('potted1',x,-1274.2);
  for(const x of [-522,-518,-515.25,-498.55,-495.8,-491.8])add('bar1',x,-1277.2);
  for(const x of [-516,-511.5,-502,-495])add('drain1',x,-1272.2,0,1,-.019);
  add('street1',-485,-1268.8,-H);add('hydrant0',-482.79,-1272,PI);add('power1',-529.5,-1328,H);
  walk(-513.2,-1266.1,H,43);
 }
 return rows
}
const file=n=>new URL('./street/'+n,import.meta.url).href;
async function read(n,json=false){
 const r=await fetch(file(n),{signal:AbortSignal.timeout?.(24000)});
 if(!r.ok)throw Error(n+' '+r.status);
 return json?r.json():r.arrayBuffer();
}
export function installStreets({T,scene,GLTFLoader,renderer,city,probes,mobile,globals,legacy=[],shore=[]}){
 const driver=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const status=window.__street6={tst:{phase:'idle'},central:{phase:'idle'}};
 const packs=new Map(),geo=n=>{
  if(!packs.has(n))packs.set(n,read(n+'.glb').then(a=>driver.parseAsync(a,'')).then(g=>{
   g.scene.updateMatrixWorld(true);return g.scene
  }).catch(e=>{packs.delete(n);throw e}));
  return packs.get(n)
 };
 const day=globals.uDaylight;
 async function create(tst,state,pos){
   const center=tst?site:plot,details=layout(tst,legacy),byId=new Map(),mats=new Set();
   const root=new T.Group();root.name=center.id+' / Streets';root.position.set(center.x,deckY,center.z);
   const [lib,pavement,trees,quay,blocks,k]=await Promise.all([read('surfaces.json',true),geo('pavement'),geo('trees'),tst?geo('quay'):null,
      tst?Promise.all([0,1,2,3].map(i=>geo('terrace-'+i))):[],city.loadK()]);
   for(const p of details){
    if(Math.abs(p.x-center.x)>50||Math.abs(p.z-center.z)>50)throw Error('outside '+p.id);
    if(!byId.has(p.id))byId.set(p.id,[]);
    byId.get(p.id).push(p);
   }
   const models=new Map();
   const visit=m=>m.traverse(o=>{if(o.isMesh){
    if(!o.geometry.attributes.color||!o.geometry.attributes.uv||!lib[o.material.name])throw Error('invalid street mesh '+o.name);
    mats.add(o.material.name);
   }});
   for(const id of byId.keys()){
    const m=pavement.getObjectByName(id)||trees.getObjectByName(id)||quay?.getObjectByName(id);
    if(!m)throw Error('missing asset '+id);
    models.set(id,m);visit(m)
   }
   for(const m of blocks)visit(m);
   const params=new Map([...mats].map(key=>[key,lib[key].slice(1)]));
   const sources=[...new Set([...params.values()].map(v=>v[0]))];
   const [maps,atlas,garden]=await Promise.all([fetchSet(T,renderer,mobile,k,sources),tst?rooms(T,renderer,k):null,foliage(T,renderer,k)]);
   const cards=new Map();
   for(const id of byId.keys())if(/^(palm|tree)/.test(id)){
    const tex=await k._createTexture(await read(id+'.ktx2'));
    tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.needsUpdate=true;
    cards.set(id,tex);
   }
   const group=()=>{const node=new T.Group();root.add(node);return {node,range:{value:new T.Vector2(0,1)},cache:new Map()}};
   const coast=group(),grove=group(),far=group(),misc=group(),small=group(),lights=[],farTints=[],glowLocations=[];
   function material(key,b){
    if(!b.cache.has(key)){
     const mat=finish(T,params,maps,b.range,key,false,probes,day);
     mat.name=center.id+' / '+key;
     if(key==='canopy')mat.side=T.DoubleSide;
     if(key==='light'||key==='silver'){
      mat.emissive.setHex(key==='light'?0xffe3b8:0xb5deff);
      lights.push([mat,key==='light'?2.24:.19]);
     }
     b.cache.set(key,mat)
    }
    return b.cache.get(key)
   }
   const empty=new T.Matrix4(),tmp=new T.Object3D(),mx=new T.Matrix4();
   function batch(b,id,geo,mat,items,base=empty,offset=0,shadow=true){
    const mesh=new T.InstancedMesh(geo,mat,items.length);
    mesh.name=id+' / '+mat.name;mesh.receiveShadow=mesh.castShadow=shadow;
    for(let i=0;i<items.length;i++){
     const p=items[i];tmp.position.set(p.x-center.x,p.h+p.s*offset,p.z-center.z);
     tmp.rotation.set(0,p.a,0);tmp.scale.setScalar(p.s);tmp.updateMatrix();
     mesh.setMatrixAt(i,mx.multiplyMatrices(tmp.matrix,base))
    }
    plant(T,mesh,id,base,globals.uTime,day,garden);mesh.computeBoundingSphere();mesh.userData.p1Block=true;b.node.add(mesh);
   }
   for(const [id,data]of byId){
    const tall=cards.has(id),low=/^(guide|kerb|lid|drain)/.test(id);
    const b=id.startsWith('quay')?coast:tall?grove:low?small:misc;
    models.get(id).traverse(o=>{
     if(o.isMesh)batch(b,id,o.geometry,material(o.material.name,b),data,o.matrixWorld,0,!low);
    });
    if(/^(lamp|postLight)/.test(id))glowLocations.push(...data);
    if(!tall)continue;
    const h=id.startsWith('tree')?8.5:13;
    const mat=new T.MeshBasicMaterial({map:cards.get(id),alphaTest:.34,side:T.DoubleSide});
    mat.name='baked crown';fade(mat,far.range);farTints.push(mat);
    const screen=mat.onBeforeCompile;mat.customProgramCacheKey=()=>'v6.crown.2';
    mat.onBeforeCompile=sh=>{
     screen(sh);
     sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>',`
      vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      mvPosition.xy+=position.xy*length(instanceMatrix[0].xyz);
      gl_Position=projectionMatrix*mvPosition;`)
    };
    // Block-compressed images cannot use UNPACK_FLIP_Y_WEBGL.
    const plane=new T.PlaneGeometry(h,h);
    for(let j=0;j<4;j++)plane.attributes.uv.setY(j,1-plane.attributes.uv.getY(j));
    batch(far,id+'-far',plane,mat,data,empty,h/2,false);
   }
   // A single instanced light pass per plaza. Its falloff is evaluated from the
   // lamp height, without a canvas light map or a new dynamic point light per pole.
   let spill;
   if(glowLocations.length){
    const glow=new T.ShaderMaterial({
     depthWrite:false,transparent:true,blending:T.AdditiveBlending,uniforms:{uDaylight:day},
     vertexShader:`varying vec2 delta;
     void main(){delta=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
     fragmentShader:`uniform float uDaylight;varying vec2 delta;
     void main(){
      float d=dot(delta,delta);float pool=(1.-smoothstep(4.,25.,d))*pow(1.+d/10.,-1.5);
      gl_FragColor=vec4(vec3(.46,.297,.118)*pool,.46*(1.-smoothstep(.03,.79,uDaylight)));
     }`
    });
    const plane=new T.PlaneGeometry(10,10);plane.rotateX(-H);
    batch(misc,'light spill',plane,glow,glowLocations,empty,.011,false);spill=glow;
   }
   const levels=blocks.map((m,idx)=>{
     m.userData.windows=dressWindows(T,m,atlas,true,idx);
     const b=group();b.node.add(m);
     m.traverse(o=>{
      if(!o.isMesh)return;
      o.material=material(o.material.name,b);bindWindows(o,atlas,day);o.userData.p1Block=true;o.receiveShadow=true;
     });return b
   });
   function set(b,lo,hi,cast){
     b.node.visible=hi>lo;
     if(!b.node.visible)return;
     b.range.value.set(lo,hi);
     if(cast!==undefined&&b.cast!==cast){b.cast=cast;b.node.traverse(o=>{if(o.isMesh&&o.receiveShadow)o.castShadow=cast})}
   }
   function tick(p,map=false){
    const d=Math.hypot(p.x-center.x,p.z-center.z,Math.max(0,p.y-8)),night=1-day.value;
    const u=clamp((d-103)/31);
    if(spill)spill.visible=day.value<.79;
    // Aerial views use the real resident crown meshes; front-facing tree cards
    // and proximity fading cannot describe an overhead view of the street.
    if(map){set(grove,0,1);set(far,0,0);set(misc,0,1);set(small,0,1);}else{
     set(grove,0,1-u,u<.5);set(far,1-u,clamp((492-d)/74));
     set(misc,0,clamp((185-d)/48),d<130);set(small,0,clamp((93-d)/17));
    }
    for(const mat of farTints)mat.color.setRGB(1-.80*night,1-.76*night,1-.66*night);
    for(const [m,v]of lights)m.emissiveIntensity=.015+night*v;
    if(!levels.length)return;
    const depth=Math.hypot(Math.max(0,Math.abs(p.x-57)-29),Math.max(0,Math.abs(p.z-87)-21),Math.max(0,p.y-59));
    const weights=coverage(depth);
    let a=0;for(let j=0;j<4;j++){const z=a+weights[j];set(levels[j],a,z,map?undefined:weights[j]>=.5&&depth<163);a=z}
   }
   tick(pos());root.updateMatrixWorld(true);root.matrixAutoUpdate=root.matrixWorldAutoUpdate=false;
   if(tst){
    city.replaceTerraces();
    // Keep interaction/collision records, permanently detach their superseded visuals.
    for(const old of legacy){old.o.visible=false;old.o.removeFromParent()}
    for(const o of shore){o.visible=false;o.removeFromParent()}
    state.retired=legacy.filter(old=>!old.o.parent).length+shore.filter(o=>!o.parent).length;
   }
   scene.add(root);Object.assign(state,{phase:'ready',placements:details.length,models:byId.size,textures:sources.length*3+cards.size});
   return tick;
 }
 const tasks=[site,plot].map((c,i)=>{
   const state=i?status.central:status.tst;
   let live,busy,last,next=0;
   const run=(pos,force=false)=>{
    last=pos;
    if(live){live(pos);return}
    if(busy||performance.now()<next)return busy;
    const anchor=i?window.__boc06:window.__vh06;
    if(anchor?.phase!=='ready'||(!force&&Math.hypot(c.x-pos.x,c.z-pos.z)>460))return;
    state.phase='streaming';delete state.error;
    busy=create(!i,state,()=>last).then(run=>{live=run}).catch(e=>{
     console.warn('streets',e);state.phase='fallback';state.error=String(e);next=performance.now()+30000
    }).finally(()=>{busy=null});
    return busy;
   };
   run.mapView=pos=>{if(live&&(pos||last))live(pos||last,!!pos);};return run;
 });
 return {update(pos){const a=tasks[0](pos),b=tasks[1](pos);return a||b},
  mapView(pos){for(const run of tasks)run.mapView(pos);},
  preload:pos=>Promise.all([tasks[0](pos,true),tasks[1](pos)])}
}
