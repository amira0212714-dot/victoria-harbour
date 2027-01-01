from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,time,base64,json,os
out=Path(sys.argv[1]);out.mkdir(exist_ok=True)
# Run with python ../tests/capture74.py OUTPUT after starting play.py --check.
flags=set(sys.argv[2:])
port=int(os.environ.get('VH_PORT','8765'))
url=f'http://127.0.0.1:{port}/?view=vh7tst'+('&tier=lite' if '--lite' in flags else '')
start=time.time()
def log(*args): print(round(time.time()-start,2),*args,flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',env={**os.environ,'LIBGL_ALWAYS_SOFTWARE':'1','EGL_PLATFORM':'surfaceless','LP_NUM_THREADS':'2','LP_NATIVE_VECTOR_WIDTH':'128','MALLOC_ARENA_MAX':'2','MESA_SHADER_CACHE_DIR':str((out/'cache').resolve())},args=['--use-gl=angle','--use-angle=gl-egl','--ignore-gpu-blocklist','--enable-webgl','--ozone-platform=headless','--disable-dev-shm-usage','--disable-gpu-watchdog','--js-flags=--max-old-space-size=3750'])
 t=b.new_page(viewport=dict(width=760,height=456))
 t.on('console',lambda msg:log(msg.type,msg.text[:2600]) if msg.type=='error' or 'fallback' in msg.text or 'preload' in msg.text else None)
 t.on('pageerror',lambda e:log('error',str(e)[:500]))
 t.on('crash',lambda *a:log('crash'))
 def instrument(route):
  r=route.fetch()
  s=r.text().replace('function tick(now) {','''window.lab={scene,camera,frames:p1Frames,hkGTA,renderer,playerState,globals:globalUniforms,
   localCover74,skySystem74,dirSunMoonLight,waterMat,updateHKWorldSystems,setHKWeather,WEATHER_PRESETS,shorePool74,npcList,k3FreePedestrian,resolveWorldCollisions,shore74,k3,i4,isHKWeatherSheltered,saveHKGameProgress,loadHKGameProgress,hkRainLayer,harbourRainMesh,updateHKWet,
   release(){p1Frame=null;check6?.close();check6=null},
   async aim(name,minutes,w="clear",steady=true){
    const frame=p1Frames[name]||name;
    if(!Array.isArray(frame))throw Error(name);
    const pos=new THREE.Vector3(...frame.slice(0,3));p1Frame=frame;hkGTA.clockMin=minutes;hkGTA.timeFlowMode='paused';
    if(steady){
     setHKWeather(w,false);let cfg=WEATHER_PRESETS[w];
     visualMinute74=minutes;
     hkGTA.lightningTimer=55;hkGTA.lightningFlash=w==='storm'?.65:0;
     hkGTA.rainBlend=cfg.rain;hkRainLayer.wet=hkRainLayer.pool=0;
     globalUniforms.uCloudCover.value=cfg.cloud;
     scene.fog.density=cfg.rain===0?Math.max(.000022,cfg.fog*(w==='fog'?1.5:.56)-.000014*.22):Math.max(.00005,cfg.fog-.000014);
     skySystem74.climate(minutes,10,w);
     harbourRainMesh.material.uniforms.uWind.value.set(w==='typhoon'?16:w==='storm'?7:3.4,w==='typhoon'?-8:1.6);
    }else{visualMinute74=minutes}
    if(this.last===name)return;
    this.last=name;
    camera.position.copy(pos);
    window.__notifyCameraTeleportCut?.();
    await Promise.all([p1Street?.preload(pos),p2Street?.preload(pos),districts6?.preload(pos),quarter6?.update(pos),tower6?.update(pos),streets6?.update(pos)]);
   }};
   renderer.domElement.addEventListener('webglcontextrestored',()=>console.warn('preload GL restored'));
   renderer.domElement.addEventListener('webglcontextlost',()=>console.error('context lost'));
   p1Frames.under=[-632,2.46,-713.8,-670,4.1,-714.3,62];
   p1Frames.summit=[-824,282,-1722,-200,55,-290,60];
   p1Frames.quay=[-15,2.6,24,-510,81,-860,61];
   function tick(now) {
   if(window.__hkReady && !window.lab.steps){requestAnimationFrame(tick);return;}
   ''').replace('if (!bootCleared) {','''if(window.__hkReady&&--window.lab.steps===0){
    window.lab.data=renderer.domElement.toDataURL('image/jpeg',.92);
   }
   if (!bootCleared) {''')
  if '--skip-warmup' in flags:
   s=s.replace("hkSkyMap.preload(window.__hkBootProgress).then(done,err=>{console.error('[HK preload]',err);done();});","done();")
  route.fulfill(response=r,body=s)
 t.route('**/light/game.js',instrument)
 log(t.evaluate("""()=>{const g=document.createElement('canvas').getContext('webgl2');return g?.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}"""))
 log(url,sorted(flags));t.goto(url,wait_until='domcontentloaded',timeout=360000)
 for i in range(370):
  t.wait_for_timeout(3000)
  a=t.evaluate('''()=>[window.__hkReady,window.__hkPreloading,document.getElementById('bootScreen')?.innerText.slice(0,40),window.__harbour7?.errors]''')
  log(a)
  if a[0]: break
 assert a[0]
 log(t.evaluate('''()=>[window.__hkQuality.current,lab.renderer.domElement.width,lab.renderer.domElement.height,lab.frames.peak,lab.frames.closejordan]'''))
 def snap(name,mins=600,w='clear',tag=None,steps=1,steady=True):
  v=tag or (name+'-'+str(mins)+'-'+w)
  if name:t.evaluate('a=>lab.aim(...a)',[name,mins,w,steady])
  t.evaluate('n=>{lab.data=null;lab.steps=n}',steps)
  t.wait_for_function('()=>lab.data',timeout=420000)
  data=t.evaluate("()=>lab.data")
  (out/(v+'.jpg')).write_bytes(base64.b64decode(data.split(',')[1]))
  report=t.evaluate('()=>[window.__harbour7?.errors,window.__harbour7?.loaded,lab.hkGTA.clockMin,lab.renderer.getContext().isContextLost(),lab.renderer.info.render.calls,lab.renderer.info.render.triangles,lab.camera.position.toArray(),lab.hkGTA.weather,lab.globals.uDaylight.value,lab.globals.uCloudCover.value,lab.globals.uLightning.value,lab.globals.uRainIntensity.value]')
  with (out/'frames.jsonl').open('a') as stream:stream.write(json.dumps([v,*report])+'\n')
  log(v,len(data),report[:6])
  if report[3] or len(data)<6000 or report[0]:
   raise RuntimeError('Invalid capture or zone load failure. Inspect and retake '+v)

 checks=t.evaluate(Path(__file__).with_name('save74.js').read_text())
 (out/'clockcheck.json').write_text(json.dumps(checks,indent=2))
 value=t.evaluate(Path(__file__).with_name('live74.js').read_text())
 (out/'probe.json').write_text(json.dumps(value,indent=2,ensure_ascii=False))
 log('probe',value['shore'],value['builtin'],value.get('save'),value.get('load'))
 snap('quay',tag='start')
 if "--matrix" in flags:
  for key in ['quay','under','bocGate','summit']:
   for mins in [360,600,975,1065,1200,1335]:snap(key,mins)
   for w in ['clear','cloudy','fog','rain','storm','typhoon']:snap(key,615,w)
 if "--districts" in flags:
  for area in 'peak sheung sai central admiralty wan causeway valley north wham hung yau jordan westk east tst'.split():
   for kind in ['street','close']:
    key=kind+area
    if t.evaluate('k=>!!lab.frames[k]',key):snap(key,600)
    elif kind=='street':snap('vh7'+area,600)
 if "--clock" in flags:
  snap('quay',0,tag='t000')
  for i in range(1,97):snap('quay',(i*15)%1440,tag=f't{i:03d}',steady=False)

 if '--cells' in flags:
  for k in t.evaluate("()=>Object.keys(lab.frames).filter(k=>/^(kcr|boc)[A-E][1-5]$/.test(k)).sort()"):
   snap(k)
  # The original views use named, not numbered, cameras for the two centre cells.
  for k in ['kcr','bocGate']:snap(k,tag=k+'-centre')
 if "--walk" in flags:
  snap('quay')
  t.evaluate('()=>lab.release()')
  snap(None,tag='beforeWalk',steps=2)
  state="""()=>({pos:lab.playerState.pos.toArray(),mode:lab.playerState.mode,paused:lab.hkGTA.paused,car:lab.hkGTA.cars.map(c=>c.mesh?.position?.toArray()||null),shore:lab.shorePool74.filter(n=>n.shorePath).map(n=>[n.pos.x,n.pos.z,n.state,n.rig.root.visible]),gl:lab.renderer.getContext().isContextLost()})"""
  v=t.evaluate(state)
  t.keyboard.down('w')
  try:snap(None,tag='afterWalk',steps=6)
  finally:t.keyboard.up('w')
  q=t.evaluate(state)
  log("movement",v['pos'],q['pos'],v['mode'],q['mode'])
  log("cars",len(q['car']),sum(a!=b for a,b in zip(v['car'],q['car'])))
  log("shore",len(v['shore']),len(q['shore']))
  (out/'walk.json').write_text(json.dumps({'start':v,'end':q},indent=1))
  assert not (q['gl'] or v['gl'] or q['paused'] or v['paused'])
  assert v['pos']!=q['pos'] and v['car']!=q['car']
 if "--simulation" in flags:
  for test in ['route74','weather74']:
   result=t.evaluate(Path(__file__).with_name(test+'.js').read_text())
   (out/(test+'.json')).write_text(json.dumps(result,indent=1))
   assert not result.get('bad') and not result.get('errors'),test
 b.close()
