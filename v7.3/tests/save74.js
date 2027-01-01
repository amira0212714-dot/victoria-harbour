()=>{
 const {hkGTA:g,saveHKGameProgress:save,loadHKGameProgress:load}=lab;
 const store='hk_victoria_harbour_p3_save_v1',old=localStorage.getItem(store),m=g.cash,c=g.clockMin;
 const result=[];
 try{
  for(const clock of [0,600.23456789123,975,1065.1,1439.99999991]){
   g.cash=841;g.clockMin=clock;
   const ok=save(),disk=JSON.parse(localStorage.getItem(store));
   g.cash=12;g.clockMin=234;
   load();
   result.push({ok,clock,stored:disk.clockMin,read:g.clockMin,delta:Math.abs(clock-g.clockMin),cash:g.cash,keys:Object.keys(disk.keyBindings).length});
  }
 }finally{
  if(old===null)localStorage.removeItem(store);else localStorage.setItem(store,old);
  g.cash=m;g.clockMin=c;
 }
 return result
}
