// Stable game/save ids. Arrays of live city objects are never vehicle identities.
export const ROAD_FLEET=Object.freeze([
  {kind:'xiaomi_su7_ultra',title:'Xiaomi SU7 Ultra · Nürburgring',short:'SU7 Ultra',button:'quickDriveSU7Btn',
   plate:'SU7 Ultra',color:'#2dd4bf',x:-13.6,z:64.6,yaw:.30,
   asset:'source/vehicle-integration/assets/xiaomi-su7-ultra/source/xiaomi_su7_ultra_nurburgring.gltf'},
  {kind:'mercedes_amg_gt_black_series',title:'Mercedes-AMG GT Black Series · 2021',short:'AMG GT Black Series',button:'quickDriveAMGBtn',
   plate:'AMG GT',color:'#ff974a',x:-21.5,z:64.6,yaw:.30,
   asset:'source/vehicle-integration/assets/mercedes-amg-gt-black-series/model.gltf'},
  {kind:'porsche_cayenne_turbo_gt',title:'Porsche Cayenne Turbo GT · 2022',short:'Cayenne Turbo GT',button:'quickDriveCayenneBtn',
   plate:'TURBO GT',color:'#adacf8',x:-5.7,z:64.6,yaw:.30,
   asset:'source/vehicle-integration/assets/porsche-cayenne-turbo-gt/model.gltf'},
  {kind:'porsche_911_gt3_rs',title:'Porsche 911 GT3 RS · Weissach',short:'911 GT3 RS',button:'quickDriveGT3Btn',
   plate:'GT3 RS',color:'#f47284',x:-29.4,z:64.6,yaw:.30,strictParking:true,doorLabel:'🚪雙門[O]',
   asset:'source/vehicle-integration/assets/porsche-911-gt3-rs/model.gltf'},
  {kind:'porsche_mission_x',title:'Porsche Mission X · 2023 概念車',short:'Mission X',button:'quickDriveMissionXBtn',
   plate:'MISSION X',color:'#fbbf24',x:2.2,z:64.6,yaw:.30,strictParking:true,doorLabel:'🚪勒芒式車門[O]',
   asset:'source/vehicle-integration/assets/porsche-mission-x/model.gltf'},
  {kind:'rolls_royce_phantom_extended',title:'Rolls-Royce Phantom Extended Series II · 2022',short:'Phantom Extended',button:'quickDrivePhantomBtn',
   plate:'PHANTOM',color:'#93c5fd',x:-37.5,z:64.6,yaw:.30,strictParking:true,doorLabel:'🚪對開四門[O]',
   asset:'source/vehicle-integration/assets/rolls-royce-phantom-extended/model.gltf'}
].map(Object.freeze));
export const ROAD_BY_KIND=new Map(ROAD_FLEET.map(v=>[v.kind,v]));
// Individual failure is retryable. An unfinished request cannot teleport a player who picked another car.
export function createRoadFleet(build,onState=()=>{}){
  const cars=new Map(),loading=new Map(),saved=new Map();let intent=0;
  const ensure=kind=>{
    const def=ROAD_BY_KIND.get(kind);
    if(!def)return Promise.resolve(null);
    if(cars.has(kind))return Promise.resolve(cars.get(kind));
    if(loading.has(kind))return loading.get(kind);
    const task=Promise.resolve().then(()=>build(def)).then(car=>{
      if(!car||car.kind!==kind||!car.mesh)throw Error('Mismatched/missing vehicle: '+kind);
      cars.set(kind,car);onState(def,'ready');return car;
    }).catch(e=>{onState(def,'failed',e);return null;}).finally(()=>loading.delete(kind));
    loading.set(kind,task);onState(def,'loading');return task;
  };
  return {cars,saved,ensure,begin:()=>++intent,current:(n)=>n===intent,
    cancelSavedDriver(){for(const v of saved.values())v.driving=false;},
    keepUnloaded(snapshot){
      for(const [kind,record] of saved)if(!snapshot.some(x=>x.kind===kind))snapshot.push({...record});
    }
  };
}
