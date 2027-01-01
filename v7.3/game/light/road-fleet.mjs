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
   asset:'source/vehicle-integration/assets/porsche-cayenne-turbo-gt/model.gltf'}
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
