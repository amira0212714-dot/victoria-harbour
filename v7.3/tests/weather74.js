// Run last on a disposable test page. Exercise the loaded game's simulation,
// without rendering an image or replacing its interpolation functions.
() => {
 const {hkGTA:g,globals:u,skySystem74:s,waterMat:{uniforms:w},scene,renderer,hkRainLayer:ground}=lab;
 const read=()=>[u.uCloudCover.value,u.uRainIntensity.value,scene.fog.density,ground.wet,ground.pool,
  renderer.toneMappingExposure,s.wave.value,s.wind,u.uDaylight.value,u.uSunsetGlow.value,u.uLightning.value];
 const frames=[],errors=[];
 g.clockMin=600;g.timeFlowMode='paused';g.lightningTimer=1000;g.lightningFlash=0;
 let previous=read(),steps=0,worst=previous.map(()=>0);
 for(const target of ['clear','cloudy','fog','rain','storm','typhoon','clear']){
  lab.setHKWeather(target,false);
  const cfg=lab.WEATHER_PRESETS[target];
  for(let i=0;i<300;i++){
   lab.updateHKWorldSystems(1/30,++steps/30);
   const a=read();
   for(let j=0;j<a.length;j++)worst[j]=Math.max(worst[j],Math.abs(a[j]-previous[j]));
   const physical=s.sun.value;
   if(!a.every(Number.isFinite)||w.uAirColour.value!==scene.fog.color||w.uAirDensity.value!==a[2]||
     w.vault74!==s.shared.vault74||w.wave74.value!==a[6]||Math.abs(w.uHarbourLight.value.dot(physical))<.999999||
     a[5]<.8299||a[5]>1.1601)errors.push([target,i,a]);
   if(i===0||i===29||i===149||i===299)frames.push({target,tick:i+1,a});
   previous=a;
  }
  if(Math.abs(previous[0]-cfg.cloud)>.001||Math.abs(previous[1]-cfg.rain)>.001)errors.push([target,'preset']);
 }
 const dry=frames.at(-1).a,storm=frames.at(-5).a;
 if(!(dry[3]>0&&dry[3]<storm[3]&&dry[4]>dry[3]&&dry[4]<storm[4]))errors.push(['dry-down']);
 if(worst[0]>.025||worst[1]>.033||worst[2]>.00005||worst[5]>.015)errors.push(['jump',worst]);
 return {steps,columns:'cloud rain fog wet pool exposure wave wind day dusk lightning',worst,frames,errors};
}
