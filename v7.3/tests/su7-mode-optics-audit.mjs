import {createRoadFleet} from '../game/light/road-fleet.mjs';
// Exercise the shipping entry, exit, doors, damage and optics on the authentic model.
// No duplicate vehicle logic: extract complete game functions; inject only surroundings/UI.
export function cityBindings(code,sky){
 const m=code.slice(code.indexOf('const hkProbes=await')).match(/const glsl=`([\s\S]*?)`;\s*return \{envs,restore,street:/);
 if(!m?.[1].includes('${skyRead74}'))throw Error('street shader source changed');
 return {day:{value:.8},probes:{glsl:m[1].replace('${skyRead74}',sky),street:{hkLaneD:{value:null},hkLaneN:{value:null},vault74:{value:null}}}};
}
export function shaderVariants(T,car){
 const meshes=[92,155].map(n=>car.getObjectByName('Object_'+n));
 return meshes.map(o=>{const m=o.material,sh={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};
 m.onBeforeCompile(sh);return {name:m.name,vertex:sh.vertexShader,fragment:sh.fragmentShader,chunk:T.ShaderChunk}});
}
export function checkOptics(T,root,code,city,updateSu7Lamps){
 const ok=(v,m)=>{if(!v)throw Error(m)},take=(x,y)=>{const a=code.indexOf(x),b=code.indexOf(y,a+x.length);ok(a>=0&&b>a,'missing game function '+x);return code.slice(a,b)},noop=()=>{},clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const wear=take('const hkWearByRoot=','// A13.'),act=take('function animateHKVehicleParts(', '// 建立雙岸全柏油'),enter=take('function toggleEnterExitHKVehicle(','let __crossHarbourInProgress'),exit=take('function forceImmediateExitVehicle(','function resetAllTransientPlayerActions('),impact=take('function registerImpact(c,speed','function updateWear34(');
 let cuts=0,events=[];const hud={classList:{add:noop,remove:noop},style:{}},car={mesh:root,title:'SU7',kind:'xiaomi_su7_ultra',_su7Integration:{},curSpd:0,yaw:0,halfL:2.55,halfW:.99,durability:100},player={mode:'outdoor',pos:new T.Vector3(),radius:.3},hkGTA={cars:[car]},wr={impactCD:0};
 const deps={roadFleet:createRoadFleet(()=>{throw Error('An existing SU7 must not load a second model')}),THREE:T,playerState:player,playerRig:{root:{visible:true}},hkTube:{},hkGTA,window:{__notifyCameraTeleportCut:()=>cuts++},hkRememberOutdoor:noop,document:{getElementById:()=>hud},tpsCamera:{pitch:0,yaw:0},clamp,showToast:noop,wear34:wr,bounded71:(x,cap=100)=>Number.isFinite(x)?clamp(x,0,cap):cap,GROUND_Y:1.75,hkRoadY:()=>1.75,resetSu7Integration:noop,resolveWorldCollisions:noop,updateSu7Lamps,cancelSimEventsByTag:noop,scheduleSimEvent:(dt,fn)=>events.push(fn)};
 const api=Function(...Object.keys(deps),"'use strict';let pendingCarBoarding=false;\n"+[wear,act,exit,enter,impact].join('\n')+"\nreturn {enter:toggleEnterExitHKVehicle,act:animateHKVehicleParts,wear:hkVehicleWear,hit:registerImpact};")(...Object.values(deps));
 const paint=[],panes=[];let meshes=0;root.traverse(o=>{if(!o.isMesh)return;meshes++;if(o.material.userData.isCarBodyPaint)paint.push(o);if(o.material.name==='SU7 tinted clear glazing')panes.push(o)});
 ok(paint.length===8&&panes.length===6,'authored optics inventory');
 const coatings=paint.map(o=>[o.material,o.geometry,o.geometry.index,o.material.polygonOffsetFactor]),glass=panes.map(o=>[o.material,o.geometry.index.count]);
 const checkPanels=()=>{paint.forEach((o,i)=>{const [m,g,index,depth]=coatings[i];ok(o.visible&&o.material===m&&o.geometry===g&&g.index===index&&m.isMeshPhysicalMaterial&&m.clearcoat===1&&m.polygonOffsetFactor===depth,'paint/draw changed: '+o.name)});panes.forEach((o,i)=>{const [m,n]=glass[i];ok(o.visible&&o.material===m&&o.geometry.index.count===n&&m.transparent&&m.depthWrite===false&&m.forceSinglePass,'pane lost: '+o.name)});ok(root.visible,'hidden root')};
 const marked=()=>paint.reduce((r,o)=>r+o.geometry.attributes.su7Scuff.array.reduce((s,x)=>s+(x>0),0),0),verts=paint.reduce((r,o)=>r+o.geometry.attributes.su7Scuff.count,0);
 const lens=(m)=>{const s={vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}};m.onBeforeCompile(s);ok(s.uniforms.hkLaneD===city.probes.street.hkLaneD&&s.uniforms.vault74===city.probes.street.vault74&&s.uniforms.su7Day===city.day,'city uniform lost');return s};
 for(const o of paint){const sh=lens(o.material);ok(sh.fragmentShader.includes('clearcoatRadiance += su7Environment(')&&sh.fragmentShader.includes('gl_FragColor.a=.45;')&&sh.vertexShader.includes('vSu7Scuff=su7Scuff'),'clearcoat shader')}
 const alphas={};for(const o of panes){const m=o.material,s=lens(m);ok(s.fragmentShader.includes('refSU7*fSU7')&&s.fragmentShader.includes('aSU7=fSU7+(1.-fSU7)*tintSU7')&&m.opacity===(o.name==='Object_166'?.14:o.name==='Object_168'?.255:.23),'Fresnel/absorption '+o.name);alphas[o.name]=m.opacity}
 checkPanels();ok(marked()===0,'initial stripes');
 api.enter(car);ok(player.mode==='driving_car'&&hkGTA.drivingCar===car&&cuts===1,'entry history/state');api.act(car,1/60,false,1);
 const opened=root.userData.sedanDoorFR.rotation.y;ok(opened<-.6&&Math.abs(root.userData.sedanDoorFL.rotation.y)<1.e-5,'incorrect driver door');
 car.curSpd=19;car.steerAngle=.15;for(let i=0;i<180;i++)api.act(car,1/60,false,1+i/60);
 checkPanels();ok(marked()===0&&Math.abs(root.userData.sedanDoorFR.rotation.y)<.001&&car.durability===100,'unhurt driving');
 // A saved low-health car without a recorded collision must never synthesize nose/door stripes.
 car.durability=75;api.wear(car);checkPanels();ok(marked()===0&&root.userData.wearStage===1,'saved wear state');
 api.hit(car,4,[-1,0]);ok(marked()===0&&car.durability===75,'low-speed mark');
 api.hit(car,25,[-1,0]);api.wear(car);checkPanels();
 const changed=marked();ok(changed>0&&changed<verts*.15&&car.durability<75,'contact not localized '+changed);
 root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),v=new T.Vector3();let wrong=0;
 for(const o of paint){const a=o.geometry.attributes.su7Scuff.array,P=o.geometry.attributes.position,x=inv.clone().multiply(o.matrixWorld);for(let i=0;i<a.length;i++)if(a[i]){v.fromBufferAttribute(P,i).applyMatrix4(x);if(v.x>-.2||Math.abs(v.z)>.85)wrong++}}
 ok(!wrong,'scuff leaked to other side');
 car.durability=20;api.wear(car);checkPanels();ok(marked()===changed&&root.userData.wearStage===2,'severe wear swapped paint');
 api.enter();ok(events.length===1,'delayed exit');events.shift()();ok(player.mode==='outdoor'&&player.pos.x<0&&hkGTA.drivingCar===null&&cuts===2,'exit side/history');
 for(let i=0;i<200;i++)api.act(car,1/60,false,5+i/60);checkPanels();ok(Math.abs(root.userData.sedanDoorFR.rotation.y)<.001,'parked door left open');
 root.userData.clearSu7Scuffs();car.durability=100;api.wear(car);checkPanels();ok(!marked(),'repair clears scuffs');
 return {stages:'parked → board → 3 seconds steering → saved wear → low speed → local left hit → severe wear → exit → parked → repair: PASS',meshes,paintNodes:paint.length,panes:alphas,driverDoorOpeningRadians:opened,historyCuts:cuts,contactChanged:changed,paintVertices:verts,oppositeSideScuffs:wrong,stageMeshAndMaterialReferencesStable:true};
}
