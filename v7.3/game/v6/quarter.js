// The grid clips the existing land triangles. The coastline and the road network are immutable.
import {loadMip13,mipStats13} from './mips13.js';
import { MeshoptDecoder } from '../p1/lib/mesh.js';
const url=file=>new URL(file,import.meta.url).href;
export const site=Object.freeze({id:'TST-C3',x:43,z:68,y:.715});
export async function skylight(){
  return Promise.all(['modern_buildings_night','small_harbour_sunset','simons_town_harbour'].map(async (name,i)=>{
    try{
      const r=await fetch(url('ibl/'+name+'.bin'),{signal:AbortSignal.timeout?.(10000)});
      if(!r.ok)throw Error(name);
      const values=new Float32Array(await r.arrayBuffer());
      if(values.length!==256*128*3)throw Error('invalid HDRI '+name);
      // Match scene exposure and keep the solar disc out of the indirect specular lobe.
      const gain=[.034,.45,1.32][i];
      for(let j=0;j<values.length;j++)values[j]=Math.min(8,Math.max(0,values[j]*gain));
      return values;
    }catch(e){console.warn('KCR sky',e);return null}
  }));
}
export function splitDeck(T,g,center=site,extent=50){
  const mid=[],surround=[];
  const pos=g.attributes.position,uv=g.attributes.uv,idx=g.index;
  const edges=[[0,center.x-extent,1],[0,center.x+extent,-1],[2,center.z-extent,1],[2,center.z+extent,-1]];
  function tris(dest,poly){
    for(let k=2;k<poly.length;k++){
      let [a,b,c]=[poly[0],poly[k-1],poly[k]];
      if(Math.abs((a[0]-b[0])*(c[2]-b[2])-(c[0]-b[0])*(a[2]-b[2]))>1e-7)dest.push(a,b,c);
    }
  }
  for(let i=0;i<(idx?idx.count:pos.count);i+=3){
    let p=[0,1,2].map(j=>{const v=idx?idx.getX(i+j):i+j;return [pos.getX(v),pos.getY(v),pos.getZ(v),uv.getX(v),uv.getY(v)]});
    for(const [ax,k,s] of edges){
      if(!p.length)break;
      const yes=[],no=[];
      for(let j=0;j<p.length;j++){
        const a=p[j],b=p[(j+1)%p.length],u=(a[ax]-k)*s,v=(b[ax]-k)*s;
        (u>=0?yes:no).push(a);
        if((u>=0)!==(v>=0)){
          const t=u/(u-v),cross=a.map((n,h)=>n+(b[h]-n)*t);cross[ax]=k;yes.push(cross);no.push(cross);
        }
      }
      tris(surround,no);p=yes;
    }
    tris(mid,p);
  }
  if(!mid.length||!surround.length)throw Error('Missing plaza or land mesh');
  function geo(arr,inside){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(arr.flatMap(v=>v.slice(0,3)),3));
    g.setAttribute('uv',new T.Float32BufferAttribute(arr.flatMap(v=>inside?[(v[0]-center.x)/2,(v[2]-center.z)/2]:v.slice(3)),2));
    g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
    return g;
  }
  return [geo(mid,true),geo(surround,false)];
}
const spec={
  Shanxi:['granite_tile_04',[1.42,1.37,1.28],.33,.91,0],
  Clay:['red_bricks_04',[1,.92,.88],.60,1,0],
  Graphite:['metal_plate_02',[.22,.26,.29],.15,.67,.71],
  Reed:['concrete_floor_worn_02',[.12,.27,.32],.035,.21,.36],
  Bronze:['metal_plate_02',[1.39,.82,.44],.22,.66,.89],
  Opal:['white_plaster_02',[1.22,1.31,1.31],.16,.41,0],
  Timber:['teak_veneer',[.49,.32,.17],.28,.79,.02],
  Zinc:['metal_plate_02',[.96,1.1,1.17],.12,.57,.80],
  Piazza:['concrete_pavement_02',[1.04,1.063,1.07],.52,.98,0]
};
function stone(T,set,key){
  const [name,c,scale,r,m]=spec[key],{base,normal,orm}=set.get(name);
  const params={color:new T.Color(...c),map:base,normalMap:normal,roughnessMap:orm,roughness:r,metalness:m,aoMap:orm,
    normalScale:new T.Vector2(scale,scale),vertexColors:key!=='Piazza',envMapIntensity:key==='Reed'?1.52:.94};
  if(name==='metal_plate_02')params.metalnessMap=orm;
  const mat=new T.MeshStandardMaterial(params);
  mat.name='KCR / '+key;mat.userData.pack31=true;return mat;
}
export function coverage(d){
  const weights=[0,0,0,0];
  for(const [i,mid,width]of [[0,34,6],[1,149,15],[2,580,48]]){
    if(d>=mid+width)continue;
    const t=Math.max(0,(d-mid+width)/(2*width)),a=t*t*(3-2*t);
    weights[i]=1-a;weights[i+1]=a;return weights;
  }
  return [0,0,0,1];
}
export function fade(mat,range){
  mat.onBeforeCompile=sh=>{
    sh.uniforms.kcrRange=range;
    sh.fragmentShader='uniform vec2 kcrRange;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
     if(kcrRange.x>0.||kcrRange.y<1.){
       float gate=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
       if(gate<kcrRange.x||gate>=kcrRange.y) discard;
     }`);
  };
  mat.customProgramCacheKey=()=>'v6-kcr-screen';
}
function hands(T,root){
  const pivot=new T.Group();root.add(pivot);
  const dark=new T.MeshStandardMaterial({color:0x141e21,metalness:.6,roughness:.33});
  const light=new T.MeshStandardMaterial({color:0xe7cf93,metalness:.48,roughness:.29,emissive:0xcdb380,emissiveIntensity:.08});
  function pointer(size,r){
    const shape=new T.Shape();
    shape.moveTo(-r*.48,-.14);shape.lineTo(-r*.36,size*.53);shape.lineTo(-r,size*.72);shape.lineTo(0,size);
    shape.lineTo(r,size*.72);shape.lineTo(r*.36,size*.53);shape.lineTo(r*.48,-.14);shape.closePath();
    return new T.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:true,bevelSize:.007,bevelThickness:.005,bevelSegments:1});
  }
  const hour=pointer(.81,.072),minute=pointer(1.272,.058),list=[];
  const parts=[new T.InstancedMesh(hour,dark,4),new T.InstancedMesh(minute,dark,4),new T.InstancedMesh(minute,light,4)];
  for(const m of parts){m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);pivot.add(m)}
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,g=new T.Group();g.rotation.y=a;g.position.set(3.263*Math.sin(a),26.35,3.263*Math.cos(a));g.updateMatrix();
    const hHand=new T.Object3D(),mHand=new T.Object3D();mHand.position.z=.033;
    list.push({hHand,mHand,base:g.matrix});
  }
  const A=new T.Matrix4(),tip=new T.Matrix4().makeScale(.65,.96,.27).setPosition(0,0,.022);
  let oldH=NaN,oldM=NaN;
  function sync(){
    if(oldH===list[0].hHand.rotation.z&&oldM===list[0].mHand.rotation.z)return;
    oldH=list[0].hHand.rotation.z;oldM=list[0].mHand.rotation.z;
    for(let i=0;i<4;i++){
      const {hHand,mHand,base}=list[i];hHand.updateMatrix();mHand.updateMatrix();
      parts[0].setMatrixAt(i,A.multiplyMatrices(base,hHand.matrix));
      parts[1].setMatrixAt(i,A.multiplyMatrices(base,mHand.matrix));
      parts[2].setMatrixAt(i,A.multiply(tip));
    }
    for(const m of parts)m.instanceMatrix.needsUpdate=true;
  }
  pivot.traverse(o=>{o.userData.p1Block=true});return {pivot,list,light,sync};
}
export function assemble(T,models,set){
  const group=new T.Group();group.name='TST-C3 / Former KCR Clock Tower';group.position.set(site.x,site.y,site.z);
  const clock=hands(T,group),ranges=[],lamps=[];
  for(const model of models){
    const range={value:new T.Vector2(0,1)};ranges.push(range);
    model.traverse(o=>{
      if(!o.isMesh)return;
      const key=o.material.name;
      const mat=stone(T,set,key);fade(mat,range);
      if(key==='Opal'){mat.emissive.setHex(0xffeccb);lamps.push(mat)}
      o.material.dispose();o.material=mat;o.userData.p1Block=true;o.receiveShadow=true;
    });group.add(model);
  }
  function update(pos,day,map=false){
    const d=Math.hypot(pos.x-site.x,pos.z-site.z,Math.max(0,pos.y-44)),ws=coverage(d);
    let t=0;
    for(let i=0;i<4;i++){
      const m=models[i];m.visible=ws[i]>0;
      if(m.visible){
        ranges[i].value.set(t,t+ws[i]);
        const shadow=ws[i]>=.5&&d<180;
        if(!map&&m.userData.hasShadow!==shadow){m.userData.hasShadow=shadow;m.traverse(o=>{if(o.isMesh)o.castShadow=shadow})}
      }
      t+=ws[i];
    }
    clock.pivot.visible=d<580;if(clock.pivot.visible)clock.sync();
    for(const m of lamps)m.emissiveIntensity=.06+.63*(1-day);
    clock.light.emissiveIntensity=.045+.5*(1-day);
  }
  return {group,clock,update};
}
const banksOfTextures=new WeakMap();
export async function fetchSet(T,renderer,mobile,loader,requested){
  if(!banksOfTextures.has(renderer))banksOfTextures.set(renderer,{sets:new Map(),queue:[],inUse:0});
  const bank=banksOfTextures.get(renderer),limit=mobile?2:3;
  const names=[...new Set(requested||Object.values(spec).map(a=>a[0]))];
  // All callers on this renderer share BOTH in-flight and finished material
  // sets. Never dispose another caller's maps if an unrelated texture fails.
  function pump(){
    while(bank.inUse<limit&&bank.queue.length){
      const run=bank.queue.shift();bank.inUse++;
      run().finally(()=>{bank.inUse--;pump()});
    }
  }
  const obtain=name=>{
    const small=mobile&&['Patisserie','Timepiece','Binding','Page','Porcelain','Quayside'].includes(name),key=(small?'lite-':'')+name;
    if(bank.sets.has(key)){mipStats13().joined++;return bank.sets.get(key)}
    let yes,no;const job=new Promise((a,b)=>{yes=a;no=b});bank.sets.set(key,job);
    bank.queue.push(async()=>{
      const textures={};
      try{for(const kind of ['base','normal','orm']){
        const tex=await loadMip13(T,loader,url('tex/'+key+'-'+kind+'.ktx2'),AbortSignal.timeout?.(22000));
        textures[kind]=tex;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.flipY=false;tex.colorSpace=kind==='base'?T.SRGBColorSpace:T.NoColorSpace;
        tex.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),mobile?8:16);tex.needsUpdate=true;
      }yes(textures);}
      catch(e){Object.values(textures).forEach(t=>t.dispose());bank.sets.delete(key);no(e);}
    });
    pump();return job;
  };
  return new Map(await Promise.all(names.map(async n=>[n,await obtain(n)])));

}
export function install({T,GLTFLoader,scene,renderer,city,deck,legacy,mobile,globals,wet,ripples}){
  const original=city?.buildings.find(b=>b.label==='尖沙咀鐘樓'&&b.x===site.x&&b.z===site.z);
  if(!original||!deck||!legacy||!city.replaceClock)return;
  const state={cell:site.id,phase:'idle'};window.__vh06=state;
  let active=null,opening=null,retry=0,last;
  async function build(){
    state.phase='streaming';
    const l=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const models=await Promise.all([0,1,2,3,'basin'].map(async i=>{
      const r=await fetch(url('geo/'+(i==='basin'?i:'kcr-'+i)+'.glb'),{signal:AbortSignal.timeout?.(18000)});
      if(!r.ok)throw Error('kcr-'+i);return (await l.parseAsync(await r.arrayBuffer(),'')).scene;
    }));
    const set=await fetchSet(T,renderer,mobile,await city.loadK());
    const pool=models.pop();
    const view=assemble(T,models,set);
    reflectingPool(T,pool,set,globals,ripples,view);
    const [plaza,rest]=splitDeck(T,deck.geometry),paver=stone(T,set,'Piazza');
    const tile=new T.Mesh(plaza,wet(paver,false,.024,.14));
    tile.name='Kowloon TST-C3 • cropped promenade';tile.userData.k3base=true;tile.userData.p1Block=true;tile.receiveShadow=true;
    tile.material.polygonOffset=true;tile.material.polygonOffsetFactor=tile.material.polygonOffsetUnits=2;
    tile.position.copy(deck.position);tile.quaternion.copy(deck.quaternion);tile.scale.copy(deck.scale);

    for(let i=0;i<4;i++){
      const old=window.__clockTowerHands?.[i];
      if(old){view.clock.list[i].mHand.rotation.z=old.mHand.rotation.z;view.clock.list[i].hHand.rotation.z=old.hHand.rotation.z;}
    }
    view.update(last,globals.uDaylight.value);
    // Commit all four levels and the ground in the same turn, retaining P4 on network failure.
    if(!deck.parent||!legacy.parent)throw Error('KCR anchor was pruned');
    city.replaceClock(original);
    const old=deck.geometry;deck.geometry=rest;deck.parent.add(tile);tile.updateMatrixWorld(true);window.__harbourGroundSlabs.push(tile);
    scene.add(view.group);legacy.visible=false;
    if(window.__clockTowerUplight){
      const l=window.__clockTowerUplight;
      view.group.attach(l);l.updateMatrix();l.matrixWorldAutoUpdate=true;l.updateMatrixWorld(true);
    }
    window.__clockTowerHands=view.clock.list;
    // The P4 tower and procedural clock were replaced, not alternate LODs.
    legacy.removeFromParent();window.__clockTowerDialMat=null;
    old.dispose();active=view;state.phase='ready';state.retired=!legacy.parent;delete state.error;
  }
  function update(pos,force=false){
    last=pos;
    if(active){active.update(pos,globals.uDaylight.value);return}
    if(!opening&&(force||Math.hypot(pos.x-site.x,pos.z-site.z)<460)&&performance.now()>retry)
      opening=build().catch(e=>{state.phase='fallback';state.error=String(e);console.warn('KCR',e);retry=performance.now()+30000;opening=null});
    return opening;
  }
  return {update,preload:pos=>update(pos,true),mapView:pos=>{if(active&&(pos||last))active.update(pos||last,globals.uDaylight.value,!!pos);}};
}
function reflectingPool(T,pool,set,globals,ripples,landmark){
  pool.position.set(0,0,-25.65);pool.name='Clock Tower • reflecting pool';
  const curb=stone(T,set,'Shanxi');curb.color.setRGB(.18,.221,.25);curb.roughness=.55;
  const trim=stone(T,set,'Bronze'),nozzle=stone(T,set,'Opal');
  nozzle.emissive.setHex(0xf7cf9d);
  const surface=new T.MeshPhysicalMaterial({
    color:0x173a44,metalness:.26,roughness:.102,envMapIntensity:1.3,ior:1.333,reflectivity:.43,vertexColors:true
  });
  // Reuse the wind spectrum as a pair of tangent slopes. No additional render pass.
  surface.onBeforeCompile=sh=>{
    sh.uniforms.vhClockRipples={value:ripples};sh.uniforms.vhClockTime=globals.uTime;
    sh.vertexShader='varying vec2 kcrPoolUv;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nkcrPoolUv=uv;');
    sh.fragmentShader='uniform sampler2D vhClockRipples;uniform float vhClockTime;varying vec2 kcrPoolUv;\n'+sh.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 aa=texture2D(vhClockRipples,kcrPoolUv*.62+vec2(.012,.018)*vhClockTime).xy-.5;
      vec2 bb=texture2D(vhClockRipples,kcrPoolUv.yx*1.47+vec2(-.027,.009)*vhClockTime).yx-.5;
      vec2 grad=(aa+bb*.52)*.14;
      normal=normalize(normal+mat3(viewMatrix)*vec3(grad.x,0.,grad.y));`);
  };
  const palette={Basalt:curb,Edge:trim,Nozzle:nozzle,Water:surface};
  pool.traverse(o=>{
    if(!o.isMesh)return;
    const m=palette[o.material.name];if(!m)throw Error('pool material '+o.material.name);
    o.material.dispose();o.material=m;o.receiveShadow=true;o.userData.p1Block=true;
  });
  landmark.group.add(pool);
  const run=landmark.update;
  landmark.update=(pos,day)=>{run(pos,day);nozzle.emissiveIntensity=.08+(1-day)*2.6};
}
export function inspection(T,frames,params,choose){
  const key=params.get('view');
  const central=key?.startsWith('boc');
  const views=central?{bocTower:'全景',bocGate:'入口',bocCrown:'塔頂',bocWalk:'街角',bocGarden:'樹蔭',bocCourt:'鄰樓'}:
    {kcrVista:'中軸',kcr:'全景',kcrWalk:'林蔭道',kcrPlaza:'街廓',kcrDoor:'入口',kcrFace:'鐘面',kcrPaving:'地面',kcrPool:'水池',kcrQuay:'海堤'};
  const local=Object.keys(frames).filter(f=>/^(boc|kcr)[A-E][1-5]$/.test(f)&&f.startsWith(central?'boc':'kcr')).sort();
  const extraViews={"kcrRooms": "C4 · 街上望窗", "kcrWindows": "C4 · 窗前近景", "kcrQuayside": "C4 · 海濱街景", "kcrWind": "C3 · 棕櫚", "kcrLeaves": "C3 · 樹冠",kcrBakeB2:"B2 · 西餅近看",kcrBookB2:"B2 · 皮書近看",kcrDiscB2:"B2 · 黑膠近看",bocDialB3:"B3 · 錶盤近看",kcrTeaB2:"B2 · 茶具近看",kcrCrustB2:"B2 · 酥皮特寫",kcrPagesB2:"B2 · 書頁特寫",kcrGrooveB2:"B2 · 唱片特寫",bocFaceB3:"B3 · 懷錶特寫","kcrVinylB2": "B2 · 唱片店", "kcrBooksB2": "B2 · 書局", "kcrTerraceB3": "B3 · 街邊茶座", "kcrCafeB3": "B3 · 茶餐廳", "kcrCanopyB3": "B3 · 桌邊", "kcrFendersC2": "C2 · 護舷", "bocRecordC4": "C4 · 唱片店", "bocTableB3": "B3 · 外座", "bocWatchesB3": "B3 · 鐘錶店", "bocAwningC4": "C4 · 簷篷"};
  Object.assign(extraViews,{"kcrNearC2":"C2 · 碼頭輪胎護舷","kcrNearC4":"C4 · 茶餐廳","kcrNearB3":"B3 · 唱片","kcrNearD3":"D3 · 海濱救生圈","kcrNearB2":"B2 · 書局","kcrNearB4":"B4 · 西餅","kcrNearD2":"D2 · 港內航道浮標","kcrNearD4":"D4 · 海濱救生圈","kcrNearC1":"C1 · 海濱救生圈","kcrNearC5":"C5 · 唱片","kcrNearA3":"A3 · 茶餐廳","kcrNearE3":"E3 · 港內航道浮標","kcrNearB1":"B1 · 海濱救生圈","kcrNearB5":"B5 · 涼茶","kcrNearD1":"D1 · 港內航道浮標","kcrNearD5":"D5 · 海濱救生圈","kcrNearA2":"A2 · 書局","kcrNearA4":"A4 · 鐘錶","kcrNearE2":"E2 · 港內航道浮標","kcrNearE4":"E4 · 港內航道浮標","kcrNearA1":"A1 · 唱片","kcrNearA5":"A5 · 涼茶","kcrNearE1":"E1 · 港內航道浮標","kcrNearE5":"E5 · 港內航道浮標","bocNearC2":"C2 · 木座椅","bocNearC4":"C4 · 西餅","bocNearB3":"B3 · 茶餐廳","bocNearD3":"D3 · 茶餐廳","bocNearB2":"B2 · 茶餐廳","bocNearB4":"B4 · 唱片","bocNearD2":"D2 · 鐘錶","bocNearD4":"D4 · 書局","bocNearC1":"C1 · 書局","bocNearC5":"C5 · 木座椅","bocNearA3":"A3 · 涼茶","bocNearE3":"E3 · 鐘錶","bocNearB1":"B1 · 鐘錶","bocNearB5":"B5 · 涼茶","bocNearD1":"D1 · 涼茶","bocNearD5":"D5 · 唱片","bocNearA2":"A2 · 鐘錶","bocNearA4":"A4 · 西餅","bocNearE2":"E2 · 涼茶","bocNearE4":"E4 · 茶餐廳","bocNearA1":"A1 · 唱片","bocNearA5":"A5 · 書局","bocNearE1":"E1 · 西餅","bocNearE5":"E5 · 西餅"}); // Per-cell merchandise
  const closeups=Object.keys(extraViews).filter(k=>k.startsWith(central?'boc':'kcr')&&frames[k]);
  local.unshift(...closeups);
  if((!Object.hasOwn(views,key)&&!local.includes(key))||params.get('check')!=='1')return;
  let shot=false,active=key,stamp=0;
  const bar=document.createElement('div');bar.id='inspectKcr';bar.hidden=true;
  bar.style.cssText='position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#102529e8;border:1px solid #ffffff20;box-shadow:0 5px 25px #00161950;padding:4px;border-radius:12px;z-index:20001;white-space:nowrap;pointer-events:auto;max-width:94vw;overflow-x:auto;scrollbar-width:thin';
  const buttons=new Map();
  function add(label,fn){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.style.cssText='border:0;background:none;color:white;border-radius:8px;padding:0 clamp(5px,1.3vw,12px);font:600 clamp(12px,1.8vw,14px) system-ui;min-height:40px;cursor:pointer';
    b.addEventListener('click',fn);bar.append(b);return b;
  }
  const cells=document.createElement('select');
  cells.setAttribute('aria-label','選擇街區');cells.style.cssText='font:600 14px system-ui;background:#193737;color:white;border:1px solid #6b999b;border-radius:7px;min-height:39px;padding:4px 7px';
  cells.add(new Option(central?'中銀 C3':'鐘樓 C3',central?'bocTower':'kcrVista'));
  for(const f of local)cells.add(new Option(extraViews[f]||((central?'港島 ':'尖沙咀 ')+f.slice(-2)),f));
  cells.onchange=()=>{select(cells.value);choose(frames[cells.value])};bar.append(cells);
  function select(name){
    cells.value=local.includes(name)?name:cells.options[0].value;
    active=name;
    for(const [k,b]of buttons){
      b.style.color=k===name?'#102529':'#eff8f8';b.style.background=k===name?'#afe4d6':'transparent';b.setAttribute('aria-pressed',String(k===name));
    }
  }
  for(const [name,label]of Object.entries(views)){
    buttons.set(name,add(label,()=>{select(name);choose(frames[name]);}));
  }
  add(central?'尖沙咀':'中銀',()=>{
    const u=new URL(location.href);u.searchParams.delete('district');u.searchParams.set('view',central?'kcrVista':'bocTower');location.assign(u.href);
  });
  add('物件與材質',()=>location.assign(new URL('catalogue.html',import.meta.url).href));
  const capture=add('儲存截圖',()=>{shot=true});
  for(const e of ['pointerdown','pointerup','touchstart','touchend','mousedown','click','keydown'])bar.addEventListener(e,x=>x.stopPropagation());
  select(active);document.body.append(bar);
  return {
    close(){bar.remove()},
    draw(canvas){
      if(!window.__hkReady)return;
      if(bar.hidden)bar.hidden=false;
      if(performance.now()>stamp){
        const landmark=(central?window.__boc06:window.__vh06)?.phase;
        const phase=landmark==='ready'?window.__street6?.[central?'central':'tst']?.phase:landmark;
        const district=window.__district6?.[(central?'HK-':'TST-')+(['kcrRooms','kcrWindows','kcrQuayside'].includes(active)?'C4':active.slice(-2))];
        const extra=local.includes(active)&&!['kcrLeaves','kcrWind'].includes(active);
        const ready=phase==='ready'&&(!extra||district?.ready);
        capture.disabled=!ready;
        if(extra&&district?.error){capture.textContent='保留舊景';stamp=performance.now()+350;return}
        capture.textContent=capture.disabled?(phase==='fallback'?'載入失敗':'載入中'):'儲存截圖';
        stamp=performance.now()+350;
      }
      if(!shot)return;shot=false;
      const name='Victoria-Harbour-V6-'+active+'.png';
      canvas.toBlob(blob=>{
        if(!blob)return;const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;
        link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      },'image/png');
    }
  };
}
