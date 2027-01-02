// Run from v7.3/game: node ../tests/pier-int16.mjs
// Real authored shore polygon + actual terminal mesh construction/colliders and movement solver.
// Only texture generation and the non-geometric rigid mesh batching are stubbed.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {T as THREE} from './engine.mjs';
const src=fs.readFileSync('light/game.js','utf8');
const piece=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i);return src.slice(i,j)};
const GROUND_Y=.75,window={},clamp=THREE.MathUtils.clamp;
const map=piece('const k3barriers=[];','    window.__kowRoadRows=');
const addBox=piece('      function addBoxCollider(','      const promenadeGroup =');
const terminal=piece('      window.terminalTurnstiles = [];','      buildStarFerryPassengerTerminal(promenadeGroup,hkKow.terminal);');
const resolver=piece('    const SPATIAL_CELL=hkMap.config.cellSize;','        function resolveInteriorCollisions(');
const ground=piece('    function getSupportFloorYAt(','    // 2) 【核心功能：主動觸發戰鬥滑鏟');
const mat=new THREE.MeshStandardMaterial(),tex=new THREE.Texture();
const mats={archSurfaceTex:{woodDiff:tex,woodRough:tex,woodNorm:tex,stoneDiff:tex,stoneNorm:tex,brushedMetalDiff:tex,brushedMetalRough:tex},
 metalAtriumAssets:{titaniumDiff:tex,titaniumNorm:tex},matSilverFrame:mat,planterStoneMat:mat,matPodiumGlass:mat,groundPBR:{clockDialTex:tex},brushedSteelMat:mat,castIronMat:mat,SHARED_PROP_VC_MAT:mat};
const playerState={paidOctopusTst:false,paidOctopusCentral:false,colliderHeight:1.75,mode:'outdoor'},hkGTA={cars:[]};
const deps={THREE,window,GROUND_Y,clamp,playerState,hkGTA,...mats,streetAssets:{makeNeonSignTexture:()=>tex},interactivePortals:[],
 bakeRigidSubtreeToSingleMesh:()=>{},hkFinish28:()=>{},old6:()=>{},hkMarineRail:m=>m,createArchitecturalGlassMat:()=>mat,createGlowingMarkerRing:()=>new THREE.Group(),hkRoadY:()=>GROUND_Y};
const app=Function(...Object.keys(deps),map+addBox+terminal+resolver+ground+`
 const terminalRoot=new THREE.Group();buildStarFerryPassengerTerminal(terminalRoot,hkKow.terminal);
 return {k3,i4,hkMap,hkKow,hkIsl,worldColliders,marineObstacleAABBs,resolveWorldCollisions,getSupportFloorYAt,terminalRoot};`)(...Object.values(deps));
const {k3,hkMap,hkKow,hkIsl,worldColliders,marineObstacleAABBs,resolveWorldCollisions,getSupportFloorYAt}=app;
const r=.42, [px,pz,pw,pl]=hkKow.pier.deck, X=px+pw,Z=pz+pl;
assert.deepEqual([px,pz,pw,pl],[-47.2,0,22.4,38]);
const g=window.terminalTurnstiles[2];assert.equal(g.z,28.5);assert.equal(window.terminalGangways.length,2);
assert.equal(marineObstacleAABBs.length,1);assert.equal(marineObstacleAABBs[0].walkDeck,false);
// Reproduce old invisible sideways clamp, then run the actual new world solver.
const old=p=>{if(Math.abs(p.x+36)<=11&&p.z<=46){p.x=Math.max(-47+r,Math.min(-25-r,p.x));p.z=Math.max(p.z,28.9)}else k3.protect(p,Math.max(.84,r+.38));return p};
const close=(v,w,msg)=>assert(Math.abs(v-w)<1e-7,msg??`${v} != ${w}`);
for(const x of [-46.94,-46.88,-25.12,-25.06]){
 const p={x,z:45.8,y:GROUND_Y};assert(k3.inside(x,p.z)&&k3.edge(x,p.z).dist>=.84);
 const prev=old({...p});assert(Math.abs(prev.x-x)>.1);
 const q={...p};resolveWorldCollisions(q,r);close(q.x,x);close(q.z,p.z);
}
// Walk with 60 Hz-size 6cm increments across the two real open shore approaches.
function follow(a,b,paid=false){
 playerState.paidOctopusTst=paid;
 const p={x:a[0],z:a[1],y:GROUND_Y};const dist=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(dist/.06);
 const dx=(b[0]-a[0])/n,dz=(b[1]-a[1])/n;
 for(let i=0;i<n;i++){p.x+=dx;p.z+=dz;resolveWorldCollisions(p,r);assert(hkMap.isLand(p.x,p.z),`unsupported ${p.x},${p.z}`)}
 return p;
}
for(const [a,b] of [[[-45,45.8],[-47.2,45.8]],[[-26,45.8],[-23.5,45.8]],[[-33,54],[-36,38.6]],[[-36,44],[-36,31.8]]]){
 const q=follow(a,b);close(q.x,b[0]);close(q.z,b[1]);
}
// Compare exact dry shoreline + deck with production water classification around the terminal.
for(const g of window.terminalGangways)g.deployBlend=0;
let wet=0,dry=0,oldFalseDry=0;
for(let x=px-2;x<X+2;x+=.125)for(let z=-2;z<47;z+=.125){
 const ref=k3.inside(x,z)||(x>=px&&x<=X&&z>=pz&&z<=Z);
 assert.equal(hkMap.isLand(x,z),ref,`${x},${z}`);if(ref)dry++;else{wet++;if(z<=46&&z>=-.2&&Math.abs(x+36)<=11.4)oldFalseDry++;}
}
assert(oldFalseDry>100);assert(hkMap.clearSwim(-65,12,.55));assert(!hkMap.clearSwim(-36,12,.55));
// Fare barrier retains all five gates; no generic invisible wall at z=46 or across the seam.
let paidRoutes=0;
for(const gate of window.terminalTurnstiles){
 const stop=follow([gate.x,34],[gate.x,22],false);close(stop.z,gate.z+r+.02);
 const free=follow([gate.x,34],[gate.x,22],true);close(free.x,gate.x);close(free.z,22);paidRoutes++;
}
const rails=worldColliders.filter(b=>b.label==='碼頭側護欄');assert.equal(rails.length,4);
const dockZ=window.terminalGangways[0].worldZ;assert.equal(dockZ,13.5);
assert(rails.every(b=>b.maxZ<dockZ-2||b.minZ>dockZ+2));
const side=follow([-44,8],[-49,8],true);assert(side.x>=px+r+.18);
const end=follow([-36,4],[-36,-2],true);assert(end.z>=r+.25);
// Open gangways: match real transformed plank height, supported capsule and clear exit path.
for(const gangway of window.terminalGangways){
 gangway.deployBlend=1;gangway.group.rotation.z=0;
 const sideSign=gangway.sideSign,cx=hkKow.pier.x;
 const q=follow([cx+sideSign*9,dockZ],[cx+sideSign*13.1,dockZ],true);
 close(q.x,cx+sideSign*13.1);close(q.z,dockZ);
 close(getSupportFloorYAt(q.x,q.z,GROUND_Y),GROUND_Y+.13);
 const limit=follow([q.x,q.z],[cx+sideSign*15,dockZ],true);assert(Math.abs(limit.x-cx)<=13.825-r+1e-7);
 gangway.deployBlend=0;gangway.group.rotation.z=sideSign*.72;
 assert(!hkMap.isLand(q.x,q.z));resolveWorldCollisions(q,r);assert(hkMap.isLand(q.x,q.z));assert(Math.abs(q.x-cx)<=pw*.5-r);
}
// Other shore uses its unchanged terminal gate and ordinary non-pier shores still use land protection.
const isl={x:hkIsl.pier.x,z:-700,y:GROUND_Y};hkMap.walkBounds(isl,hkIsl,r,false,false,false);close(isl.z,-700);
const sea={x:90,z:-5,y:GROUND_Y};hkMap.walkBounds(sea,hkKow,r,false,false,false);assert(k3.inside(sea.x,sea.z));
const drop={x:90,z:-5,y:GROUND_Y};hkMap.walkBounds(drop,hkKow,r,false,true,false);assert.equal(drop.z,-5);
console.log({authoredDeck:[px,pz,pw,pl],originalFalseWallPoints:4,clearLandPaths:4,paidRoutes,waterSamples:wet,landSamples:dry,oldFalseDry,realRailSegments:rails.length,gangwaysTested:2,swimAndIslandPreserved:true});
